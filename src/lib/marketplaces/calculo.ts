import { TAXA_SERVICO_FRETE_TIKTOK, TETO_SERVICO_FRETE_TIKTOK, faixaTiktok } from "@/lib/precificacaoTaxas";
import { ConfigMarketplace, VendaMarketplace } from "./tipos";

// Lucro venda a venda. A conta é a mesma do "Resumo financeiro" que a Store Pluss usa hoje:
//   margem = valor da venda − custo − imposto − tarifas − frete pago pela loja
// (+ frete pago pelo comprador só quando a opção "somar frete do comprador" está ligada).
// Venda cancelada fica fora de tudo. Venda reembolsada entra com venda R$ 0 — o que sobra é a
// tarifa que o marketplace cobrou mesmo assim (e, se o produto não voltou, o custo dele).

export type OpcoesCalculo = {
  somarFreteComprador: boolean;
  incluirCustoReembolsados: boolean;
  /** Tarifa média (em % da venda) das vendas já acertadas, usada nas que ainda não foram.
   * null = usa a tabela de taxas da plataforma. */
  tarifaMediaPct: number | null;
};

export type LucroVenda = {
  venda: number;
  custo: number;
  custoCadastrado: boolean;
  imposto: number;
  tarifa: number;
  tarifaEstimada: boolean;
  freteVendedor: number;
  freteComprador: number;
  margem: number;
  margemPct: number;
};

export type CustosPorSku = Map<string, number>;

export function chaveSku(sku: string | null | undefined) {
  return (sku ?? "").trim().toUpperCase();
}

/** Tarifa pela tabela da plataforma, por item — usada quando não há histórico acertado. */
export function tarifaPelaTabela(v: Pick<VendaMarketplace, "plataforma" | "valorVenda" | "quantidade">): number {
  if (v.valorVenda <= 0) return 0;
  const qtd = Math.max(1, v.quantidade);
  const precoUnit = v.valorVenda / qtd;
  if (v.plataforma === "tiktok") {
    const faixa = faixaTiktok(precoUnit);
    const servico = Math.min((precoUnit * TAXA_SERVICO_FRETE_TIKTOK) / 100, TETO_SERVICO_FRETE_TIKTOK);
    return qtd * ((precoUnit * faixa.comissaoPct) / 100 + faixa.taxaFixa + servico);
  }
  // Mercado Livre e Shopee ainda não têm tabela aqui — sem histórico, a tarifa fica zerada e a
  // venda aparece como "tarifa pendente".
  return 0;
}

export function custoDaVenda(v: VendaMarketplace, custos: CustosPorSku): { custo: number; cadastrado: boolean } {
  if (v.custo !== null) return { custo: v.custo, cadastrado: true };
  const unit = custos.get(chaveSku(v.sku));
  if (unit === undefined) return { custo: 0, cadastrado: false };
  return { custo: unit * Math.max(1, v.quantidade), cadastrado: true };
}

export function lucroDaVenda(v: VendaMarketplace, custos: CustosPorSku, config: ConfigMarketplace, op: OpcoesCalculo): LucroVenda {
  const reembolsada = v.situacao === "reembolsada";
  const venda = reembolsada ? 0 : v.valorVenda;
  const { custo: custoBruto, cadastrado } = custoDaVenda(v, custos);
  const custo = reembolsada && !op.incluirCustoReembolsados ? 0 : custoBruto;
  const imposto = v.imposto !== null ? v.imposto : (venda * config.impostoPct) / 100;

  let tarifa: number;
  let tarifaEstimada = false;
  if (v.tarifa !== null) {
    tarifa = v.tarifa;
  } else {
    tarifaEstimada = true;
    tarifa = op.tarifaMediaPct !== null ? (venda * op.tarifaMediaPct) / 100 : tarifaPelaTabela(v);
  }

  const freteComprador = op.somarFreteComprador ? v.freteComprador : 0;
  const margem = venda + freteComprador - custo - imposto - tarifa - v.freteVendedor;
  const base = venda + freteComprador;
  return {
    venda,
    custo,
    custoCadastrado: cadastrado,
    imposto,
    tarifa,
    tarifaEstimada,
    freteVendedor: v.freteVendedor,
    freteComprador,
    margem,
    margemPct: base > 0 ? (margem / base) * 100 : 0,
  };
}

/** Tarifa média, em % da venda, das vendas aprovadas já acertadas (mínimo de 20 pra valer). */
export function tarifaMediaAcertada(vendas: VendaMarketplace[]): number | null {
  let soma = 0;
  let base = 0;
  let qtd = 0;
  for (const v of vendas) {
    if (v.situacao !== "aprovada" || v.tarifa === null || v.valorVenda <= 0) continue;
    soma += v.tarifa;
    base += v.valorVenda;
    qtd++;
  }
  if (qtd < 20 || base <= 0) return null;
  return (soma / base) * 100;
}

export type Alerta = {
  tipo: "prejuizo" | "frete-alto" | "desconto-alto" | "reembolso-com-tarifa" | "sem-custo";
  titulo: string;
  detalhe: string;
};

export function alertasDaVenda(v: VendaMarketplace, l: LucroVenda, config: ConfigMarketplace): Alerta[] {
  if (v.situacao === "cancelada") return [];
  const out: Alerta[] = [];
  const pct = (x: number, base: number) => (base > 0 ? (x / base) * 100 : 0);

  if (v.situacao === "reembolsada" && l.tarifa > 0) {
    out.push({
      tipo: "reembolso-com-tarifa",
      titulo: "Reembolso que ainda pagou tarifa",
      detalhe: `A venda foi reembolsada, mas o marketplace cobrou ${brl(l.tarifa)} de tarifa.`,
    });
  } else if (l.margem < 0) {
    out.push({
      tipo: "prejuizo",
      titulo: "Venda com prejuízo",
      detalhe: `Margem de ${brl(l.margem)} (${l.margemPct.toFixed(1).replace(".", ",")}%).`,
    });
  }
  if (v.situacao === "aprovada" && l.freteVendedor > 0 && pct(l.freteVendedor, l.venda) > config.alertaFretePct) {
    out.push({
      tipo: "frete-alto",
      titulo: "Frete alto",
      detalhe: `A loja pagou ${brl(l.freteVendedor)} de frete, ${pct(l.freteVendedor, l.venda).toFixed(0)}% do valor da venda.`,
    });
  }
  const precoCheio = v.valorVenda + v.descontoVendedor;
  if (v.descontoVendedor > 0 && pct(v.descontoVendedor, precoCheio) > config.alertaDescontoPct) {
    out.push({
      tipo: "desconto-alto",
      titulo: "Desconto alto",
      detalhe: `Desconto da loja de ${brl(v.descontoVendedor)}, ${pct(v.descontoVendedor, precoCheio).toFixed(0)}% do preço.`,
    });
  }
  if (!l.custoCadastrado && v.situacao === "aprovada") {
    out.push({
      tipo: "sem-custo",
      titulo: "Sem custo cadastrado",
      detalhe: `O SKU ${v.sku ?? "(sem SKU)"} não tem custo — a margem aparece maior do que é.`,
    });
  }
  return out;
}

export type ResumoMarketplace = {
  faturamento: number;
  canceladas: number;
  vendasAprovadas: number;
  custo: number;
  custoReembolsadosFora: number;
  imposto: number;
  tarifa: number;
  tarifaEstimada: number;
  freteVendedor: number;
  freteComprador: number;
  margem: number;
  descontoVendedor: number;
  descontoPlataforma: number;
  itensAprovados: number;
  unidades: number;
  pedidosCancelados: number;
  totalItens: number;
  reembolsos: number;
  qtdReembolsos: number;
  itensSemCusto: number;
  vendasComPrejuizo: number;
};

export function resumir(vendas: VendaMarketplace[], lucros: Map<string, LucroVenda>, custos: CustosPorSku): ResumoMarketplace {
  const r: ResumoMarketplace = {
    faturamento: 0,
    canceladas: 0,
    vendasAprovadas: 0,
    custo: 0,
    custoReembolsadosFora: 0,
    imposto: 0,
    tarifa: 0,
    tarifaEstimada: 0,
    freteVendedor: 0,
    freteComprador: 0,
    margem: 0,
    descontoVendedor: 0,
    descontoPlataforma: 0,
    itensAprovados: 0,
    unidades: 0,
    pedidosCancelados: 0,
    totalItens: vendas.length,
    reembolsos: 0,
    qtdReembolsos: 0,
    itensSemCusto: 0,
    vendasComPrejuizo: 0,
  };
  for (const v of vendas) {
    if (v.situacao === "cancelada") {
      r.canceladas += v.valorVenda;
      r.pedidosCancelados++;
      continue;
    }
    const l = lucros.get(v.id);
    if (!l) continue;
    if (v.situacao === "reembolsada") {
      r.reembolsos += v.valorVenda;
      r.qtdReembolsos++;
      if (l.custo === 0) r.custoReembolsadosFora += custoDaVenda(v, custos).custo;
    } else {
      r.itensAprovados++;
      r.unidades += v.quantidade;
      if (!l.custoCadastrado) r.itensSemCusto++;
    }
    r.vendasAprovadas += l.venda;
    r.custo += l.custo;
    r.imposto += l.imposto;
    r.tarifa += l.tarifa;
    if (l.tarifaEstimada) r.tarifaEstimada += l.tarifa;
    r.freteVendedor += l.freteVendedor;
    r.freteComprador += v.freteComprador;
    r.margem += l.margem;
    r.descontoVendedor += v.descontoVendedor;
    r.descontoPlataforma += v.descontoPlataforma;
    if (l.margem < 0) r.vendasComPrejuizo++;
  }
  // Faturamento = vendas aprovadas + canceladas (mostradas à parte). Reembolsada entra com venda
  // R$ 0 em vendasAprovadas, então já fica de fora.
  r.faturamento = r.vendasAprovadas + r.canceladas;
  return r;
}

function brl(v: number) {
  return v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}
