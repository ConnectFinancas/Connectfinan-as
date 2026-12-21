import { PlataformaVenda, SituacaoVenda, VendaMarketplace, idDaVenda } from "./tipos";

// Leitura das planilhas de vendas. Dois formatos por enquanto:
//
// 1. "financeiro-por-venda": a exportação do Resumo financeiro do sistema que a Store Pluss usa
//    (botão Exportar). Uma linha por item, com custo, imposto, tarifa e fretes já acertados —
//    colunas Data;Conta;Pedido;Anúncio;SKU;Título;Envio;Situação;Quantidade;Venda;Custo;Imposto;
//    Tarifa;Frete do comprador;Frete do vendedor;Margem;Margem %;Variação.
// 2. "tiktok-pedidos": a exportação de pedidos do Seller Center do TikTok (Pedidos → Exportar).
//    Traz preço e descontos, mas não as tarifas (essas só vêm no extrato, dias depois da entrega)
//    — então a tarifa fica pendente e a tela estima. Os nomes das colunas variam com o idioma da
//    conta, por isso cada campo aceita vários apelidos (inglês e português).

export type FormatoPlanilha = "financeiro-por-venda" | "tiktok-pedidos";

export type ResultadoImportacao = {
  formato: FormatoPlanilha;
  vendas: VendaMarketplace[];
  ignoradas: number;
  avisos: string[];
};

// ---------- leitura de texto (CSV) ----------

export function lerCsv(texto: string): string[][] {
  const limpo = texto.replace(/^\uFEFF/, "");
  const primeiraLinha = limpo.slice(0, limpo.indexOf("\n") === -1 ? undefined : limpo.indexOf("\n"));
  const sep = contar(primeiraLinha, ";") >= contar(primeiraLinha, ",") ? ";" : primeiraLinha.includes("\t") ? "\t" : ",";
  const linhas: string[][] = [];
  let campo = "";
  let linha: string[] = [];
  let aspas = false;
  for (let i = 0; i < limpo.length; i++) {
    const c = limpo[i];
    if (aspas) {
      if (c === '"') {
        if (limpo[i + 1] === '"') {
          campo += '"';
          i++;
        } else aspas = false;
      } else campo += c;
    } else if (c === '"') aspas = true;
    else if (c === sep) {
      linha.push(campo);
      campo = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && limpo[i + 1] === "\n") i++;
      linha.push(campo);
      if (linha.some((x) => x.trim() !== "")) linhas.push(linha);
      linha = [];
      campo = "";
    } else campo += c;
  }
  linha.push(campo);
  if (linha.some((x) => x.trim() !== "")) linhas.push(linha);
  return linhas;
}

function contar(s: string, ch: string) {
  return s.split(ch).length - 1;
}

// ---------- números e datas ----------

/** Lê "1.234,56", "1234.56", "R$ 12,90", "BRL 12.90", "-11,95". */
export function lerNumero(raw: unknown): number {
  if (typeof raw === "number") return Number.isFinite(raw) ? raw : 0;
  if (raw === null || raw === undefined) return 0;
  let s = String(raw).trim();
  if (!s) return 0;
  const negativo = /^\(.*\)$/.test(s) || s.includes("-");
  s = s.replace(/[^0-9.,]/g, "");
  if (!s) return 0;
  const ultVirgula = s.lastIndexOf(",");
  const ultPonto = s.lastIndexOf(".");
  if (ultVirgula !== -1 && ultPonto !== -1) {
    // os dois aparecem: o último é o decimal
    if (ultVirgula > ultPonto) s = s.replace(/\./g, "").replace(",", ".");
    else s = s.replace(/,/g, "");
  } else if (ultVirgula !== -1) {
    s = s.replace(/\./g, "").replace(",", ".");
  } else if (/^\d{1,3}(\.\d{3})+$/.test(s)) {
    s = s.replace(/\./g, ""); // "1.234" = mil duzentos e trinta e quatro
  }
  const n = Number(s);
  if (!Number.isFinite(n)) return 0;
  return negativo ? -Math.abs(n) : n;
}

type OrdemData = "dia-mes" | "mes-dia";

/** Descobre se as datas "a/b/aaaa" da coluna são dia/mês ou mês/dia olhando todas elas. */
export function ordemDasDatas(valores: unknown[]): OrdemData {
  for (const v of valores) {
    const m = String(v ?? "").match(/^\s*(\d{1,2})[/.-](\d{1,2})[/.-]\d{4}/);
    if (!m) continue;
    if (Number(m[1]) > 12) return "dia-mes";
    if (Number(m[2]) > 12) return "mes-dia";
  }
  return "dia-mes";
}

/** Devolve AAAA-MM-DD, ou null se não der pra ler. */
export function lerData(raw: unknown, ordem: OrdemData): string | null {
  if (raw instanceof Date && !Number.isNaN(raw.getTime())) return raw.toISOString().slice(0, 10);
  const s = String(raw ?? "").trim();
  if (!s) return null;
  const iso = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (iso) return `${iso[1]}-${iso[2]}-${iso[3]}`;
  const m = s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})/);
  if (!m) return null;
  const [a, b, ano] = [Number(m[1]), Number(m[2]), m[3]];
  const [dia, mes] = ordem === "dia-mes" ? [a, b] : [b, a];
  if (mes < 1 || mes > 12 || dia < 1 || dia > 31) return null;
  return `${ano}-${String(mes).padStart(2, "0")}-${String(dia).padStart(2, "0")}`;
}

// ---------- cabeçalhos ----------

export function normalizar(s: unknown): string {
  return String(s ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9%]+/g, " ")
    .trim();
}

function indice(cab: string[], apelidos: string[]): number {
  const norm = cab.map(normalizar);
  for (const a of apelidos) {
    const i = norm.indexOf(normalizar(a));
    if (i !== -1) return i;
  }
  return -1;
}

const COLUNAS_FINANCEIRO = {
  data: ["Data"],
  conta: ["Conta"],
  pedido: ["Pedido"],
  anuncio: ["Anúncio"],
  sku: ["SKU"],
  titulo: ["Título"],
  situacao: ["Situação"],
  quantidade: ["Quantidade"],
  venda: ["Venda"],
  custo: ["Custo"],
  imposto: ["Imposto"],
  tarifa: ["Tarifa"],
  freteComprador: ["Frete do comprador"],
  freteVendedor: ["Frete do vendedor"],
  variacao: ["Variação"],
};

const COLUNAS_TIKTOK = {
  pedido: ["Order ID", "ID do pedido", "Número do pedido", "Pedido"],
  status: ["Order Status", "Status do pedido", "Status"],
  substatus: ["Order Substatus", "Substatus do pedido"],
  cancelamento: ["Cancelation/Return Type", "Cancellation/Return Type", "Tipo de cancelamento/devolução", "Tipo de cancelamento ou devolução"],
  sku: ["Seller SKU", "SKU do vendedor", "SKU"],
  anuncio: ["Product ID", "ID do produto"],
  titulo: ["Product Name", "Nome do produto", "Produto"],
  variacao: ["Variation", "Variação"],
  quantidade: ["Quantity", "Quantidade"],
  subtotalAntes: ["SKU Subtotal Before Discount", "Subtotal do SKU antes do desconto"],
  descontoPlataforma: ["SKU Platform Discount", "Desconto da plataforma no SKU", "Desconto da plataforma"],
  descontoVendedor: ["SKU Seller Discount", "Desconto do vendedor no SKU", "Desconto do vendedor"],
  subtotalDepois: ["SKU Subtotal After Discount", "Subtotal do SKU após desconto", "Subtotal do SKU depois do desconto"],
  frete: ["Shipping Fee After Discount", "Frete após desconto", "Taxa de envio após desconto"],
  reembolso: ["Order Refund Amount", "Valor do reembolso do pedido", "Valor reembolsado"],
  data: ["Created Time", "Horário de criação", "Data de criação", "Hora de criação", "Data do pedido"],
};

export function detectarFormato(cab: string[]): FormatoPlanilha | null {
  if (indice(cab, COLUNAS_FINANCEIRO.conta) !== -1 && indice(cab, COLUNAS_FINANCEIRO.tarifa) !== -1 && indice(cab, COLUNAS_FINANCEIRO.venda) !== -1) {
    return "financeiro-por-venda";
  }
  if (indice(cab, COLUNAS_TIKTOK.pedido) !== -1 && indice(cab, COLUNAS_TIKTOK.subtotalDepois) !== -1) return "tiktok-pedidos";
  return null;
}

function plataformaDaConta(conta: string): PlataformaVenda | null {
  const c = normalizar(conta);
  if (c.includes("tiktok")) return "tiktok";
  if (c.includes("mercado")) return "mercado-livre";
  if (c.includes("shopee")) return "shopee";
  return null;
}

/** Deixa o id único dentro do arquivo (mesmo pedido + SKU + variação repetido ganha #2, #3...). */
function comIdUnico(vendas: VendaMarketplace[]): VendaMarketplace[] {
  const vistos = new Map<string, number>();
  return vendas.map((v) => {
    const base = idDaVenda(v);
    const n = (vistos.get(base) ?? 0) + 1;
    vistos.set(base, n);
    return { ...v, id: n === 1 ? base : `${base}#${n}` };
  });
}

// ---------- conversão ----------

export function importarTabela(linhas: unknown[][], clientSlug: string): ResultadoImportacao {
  // O cabeçalho pode não estar na primeira linha (o TikTok às vezes põe um título antes).
  let iCab = -1;
  let formato: FormatoPlanilha | null = null;
  for (let i = 0; i < Math.min(10, linhas.length); i++) {
    const f = detectarFormato(linhas[i].map((x) => String(x ?? "")));
    if (f) {
      iCab = i;
      formato = f;
      break;
    }
  }
  if (iCab === -1 || !formato) {
    throw new Error(
      "Não reconheci essa planilha. Use a exportação de pedidos do Seller Center do TikTok ou a exportação do Resumo financeiro por venda."
    );
  }
  const cab = linhas[iCab].map((x) => String(x ?? ""));
  const corpo = linhas.slice(iCab + 1);
  return formato === "financeiro-por-venda" ? importarFinanceiro(cab, corpo, clientSlug) : importarTiktok(cab, corpo, clientSlug);
}

function importarFinanceiro(cab: string[], corpo: unknown[][], clientSlug: string): ResultadoImportacao {
  const col = Object.fromEntries(Object.entries(COLUNAS_FINANCEIRO).map(([k, ap]) => [k, indice(cab, ap)])) as Record<
    keyof typeof COLUNAS_FINANCEIRO,
    number
  >;
  const pegar = (l: unknown[], k: keyof typeof COLUNAS_FINANCEIRO) => (col[k] === -1 ? undefined : l[col[k]]);
  const ordem = ordemDasDatas(corpo.map((l) => pegar(l, "data")));
  const vendas: VendaMarketplace[] = [];
  let ignoradas = 0;
  let contasDesconhecidas = 0;

  for (const l of corpo) {
    const pedido = String(pegar(l, "pedido") ?? "").trim();
    const data = lerData(pegar(l, "data"), ordem);
    const plataforma = plataformaDaConta(String(pegar(l, "conta") ?? ""));
    if (!pedido || !data) {
      ignoradas++;
      continue;
    }
    if (!plataforma) {
      contasDesconhecidas++;
      ignoradas++;
      continue;
    }
    const venda = lerNumero(pegar(l, "venda"));
    const tarifa = lerNumero(pegar(l, "tarifa"));
    const custo = lerNumero(pegar(l, "custo"));
    const cancelada = normalizar(pegar(l, "situacao")).startsWith("cancel");
    // Nessa exportação, venda reembolsada aparece como "Aprovada" com venda R$ 0,00.
    const situacao: SituacaoVenda = cancelada ? "cancelada" : venda === 0 ? "reembolsada" : "aprovada";
    vendas.push({
      id: "",
      clientSlug,
      plataforma,
      pedido,
      anuncio: texto(pegar(l, "anuncio")),
      sku: texto(pegar(l, "sku")),
      titulo: texto(pegar(l, "titulo")),
      variacao: texto(pegar(l, "variacao")),
      data,
      situacao,
      quantidade: Math.max(1, Math.round(lerNumero(pegar(l, "quantidade")) || 1)),
      valorVenda: venda,
      descontoVendedor: 0,
      descontoPlataforma: 0,
      // custo 0 numa venda aprovada = SKU sem custo no sistema de origem: usa o custo cadastrado aqui
      custo: custo === 0 && situacao === "aprovada" ? null : custo,
      imposto: lerNumero(pegar(l, "imposto")),
      // tarifa 0 numa venda aprovada = o marketplace ainda não acertou (a tela estima)
      tarifa: tarifa === 0 && situacao === "aprovada" ? null : tarifa,
      tarifaDetalhe: null,
      freteComprador: lerNumero(pegar(l, "freteComprador")),
      freteVendedor: lerNumero(pegar(l, "freteVendedor")),
      origem: "planilha",
    });
  }
  const avisos: string[] = [];
  if (contasDesconhecidas) avisos.push(`${contasDesconhecidas} linha(s) com conta que não é TikTok, Mercado Livre nem Shopee ficaram de fora.`);
  return { formato: "financeiro-por-venda", vendas: comIdUnico(vendas), ignoradas, avisos };
}

function importarTiktok(cab: string[], corpo: unknown[][], clientSlug: string): ResultadoImportacao {
  const col = Object.fromEntries(Object.entries(COLUNAS_TIKTOK).map(([k, ap]) => [k, indice(cab, ap)])) as Record<
    keyof typeof COLUNAS_TIKTOK,
    number
  >;
  const pegar = (l: unknown[], k: keyof typeof COLUNAS_TIKTOK) => (col[k] === -1 ? undefined : l[col[k]]);
  const ordem = ordemDasDatas(corpo.map((l) => pegar(l, "data")));
  const vendas: VendaMarketplace[] = [];
  let ignoradas = 0;
  const avisos: string[] = [];
  if (col.data === -1) avisos.push("Não achei a coluna de data do pedido — confira a planilha.");

  // O frete do pedido vem repetido em cada item: só conta uma vez por pedido.
  const freteJaContado = new Set<string>();

  for (const l of corpo) {
    const pedido = String(pegar(l, "pedido") ?? "").trim();
    // A exportação do TikTok tem uma 2ª linha com a descrição de cada coluna: pula o que não for número de pedido.
    if (!/^\d{6,}$/.test(pedido)) {
      ignoradas++;
      continue;
    }
    const data = lerData(pegar(l, "data"), ordem);
    if (!data) {
      ignoradas++;
      continue;
    }
    const status = normalizar(`${pegar(l, "status") ?? ""} ${pegar(l, "substatus") ?? ""} ${pegar(l, "cancelamento") ?? ""}`);
    const reembolso = lerNumero(pegar(l, "reembolso"));
    const situacao: SituacaoVenda = /cancel/.test(status)
      ? "cancelada"
      : /return|refund|devol|reembols/.test(status) || reembolso > 0
        ? "reembolsada"
        : "aprovada";
    const depois = lerNumero(pegar(l, "subtotalDepois"));
    const descVendedor = lerNumero(pegar(l, "descontoVendedor"));
    const descPlataforma = lerNumero(pegar(l, "descontoPlataforma"));
    // "Subtotal após desconto" desconta os dois descontos; o que entra pra loja é o preço menos o
    // desconto dela (o da plataforma o TikTok repassa depois).
    const valorVenda = col.descontoPlataforma !== -1 ? depois + descPlataforma : depois;
    let freteComprador = 0;
    if (!freteJaContado.has(pedido)) {
      freteJaContado.add(pedido);
      freteComprador = lerNumero(pegar(l, "frete"));
    }
    vendas.push({
      id: "",
      clientSlug,
      plataforma: "tiktok",
      pedido,
      anuncio: texto(pegar(l, "anuncio")),
      sku: texto(pegar(l, "sku")),
      titulo: texto(pegar(l, "titulo")),
      variacao: texto(pegar(l, "variacao")),
      data,
      situacao,
      quantidade: Math.max(1, Math.round(lerNumero(pegar(l, "quantidade")) || 1)),
      valorVenda,
      descontoVendedor: descVendedor,
      descontoPlataforma: descPlataforma,
      custo: null,
      imposto: null,
      tarifa: null,
      tarifaDetalhe: null,
      freteComprador,
      freteVendedor: 0,
      origem: "planilha",
    });
  }
  avisos.push("A exportação de pedidos do TikTok não traz as tarifas nem o frete pago pela loja: eles ficam estimados até o extrato do TikTok ser importado.");
  return { formato: "tiktok-pedidos", vendas: comIdUnico(vendas), ignoradas, avisos };
}

function texto(v: unknown): string | null {
  const s = String(v ?? "").trim();
  return s ? s : null;
}

// ---------- custos por SKU ----------

/** Planilha simples de custos: uma coluna de SKU e uma de custo (qualquer nome parecido). */
export function importarCustos(linhas: unknown[][]): { sku: string; custo: number }[] {
  if (linhas.length === 0) return [];
  const cab = linhas[0].map((x) => normalizar(x));
  let iSku = cab.findIndex((c) => c.includes("sku") || c === "codigo" || c.includes("cod"));
  let iCusto = cab.findIndex((c) => c.includes("custo") || c.includes("cost"));
  let corpo = linhas.slice(1);
  if (iSku === -1 || iCusto === -1) {
    // sem cabeçalho: assume SKU na 1ª coluna e custo na 2ª
    iSku = 0;
    iCusto = 1;
    corpo = linhas;
  }
  const out = new Map<string, number>();
  for (const l of corpo) {
    const sku = String(l[iSku] ?? "").trim();
    const custo = lerNumero(l[iCusto]);
    if (sku && custo > 0) out.set(sku.toUpperCase(), custo);
  }
  return [...out].map(([sku, custo]) => ({ sku, custo }));
}
