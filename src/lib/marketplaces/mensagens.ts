import { Alerta, LucroVenda, ResumoMarketplace } from "./calculo";
import { escaparHtml } from "./telegram";
import { PLATAFORMA_VENDA_LABEL, VendaMarketplace } from "./tipos";

// Textos das notificações do Telegram (HTML simples). Funções puras: recebem a conta já feita.

const brl = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const pct = (v: number) => `${v.toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%`;
const dataBR = (d: string) => d.split("-").reverse().join("/");

function cortar(s: string, max = 60) {
  return s.length > max ? `${s.slice(0, max - 1)}…` : s;
}

/** Uma venda nova: "🛒 Nova venda · TikTok Shop / produto / venda / lucro". */
export function mensagemVenda(cliente: string, v: VendaMarketplace, l: LucroVenda, alertas: Alerta[]): string {
  const sinal = l.margem < 0 ? "🔴" : "🟢";
  const linhas = [
    `🛒 <b>Nova venda · ${PLATAFORMA_VENDA_LABEL[v.plataforma]}</b> · ${escaparHtml(cliente)}`,
    escaparHtml(cortar(v.titulo ?? v.sku ?? "Produto")) + (v.variacao ? ` <i>(${escaparHtml(cortar(v.variacao, 30))})</i>` : ""),
    `Venda: <b>${brl(l.venda)}</b>${v.quantidade > 1 ? ` · ${v.quantidade} un.` : ""}`,
    `${sinal} Lucro: <b>${brl(l.margem)}</b> (${pct(l.margemPct)})`,
    `<i>custo ${brl(l.custo)} · imposto ${brl(l.imposto)} · tarifa ${brl(l.tarifa)}${l.tarifaEstimada ? " (est.)" : ""} · frete ${brl(l.freteVendedor)}</i>`,
  ];
  for (const a of alertas) linhas.push(`⚠️ ${escaparHtml(a.detalhe)}`);
  linhas.push(`Pedido ${escaparHtml(v.pedido)} · ${dataBR(v.data)}`);
  return linhas.join("\n");
}

type VendaComLucro = { v: VendaMarketplace; l: LucroVenda };

/** Resumo de um lote (importação grande ou o resumo do dia). */
export function mensagemResumo(titulo: string, cliente: string, r: ResumoMarketplace, piores: VendaComLucro[]): string {
  const base = r.vendasAprovadas;
  const linhas = [
    `📊 <b>${escaparHtml(titulo)}</b> · ${escaparHtml(cliente)}`,
    `Vendas: <b>${brl(r.vendasAprovadas)}</b> · ${r.itensAprovados.toLocaleString("pt-BR")} itens`,
    `${r.margem < 0 ? "🔴" : "🟢"} Lucro: <b>${brl(r.margem)}</b> (${pct(base > 0 ? (r.margem / base) * 100 : 0)})`,
    `<i>custo ${brl(r.custo)} · imposto ${brl(r.imposto)} · tarifas ${brl(r.tarifa)} · frete ${brl(r.freteVendedor)}</i>`,
  ];
  if (r.pedidosCancelados) linhas.push(`Canceladas: ${r.pedidosCancelados} (${brl(r.canceladas)})`);
  if (r.tarifaEstimada > 0) linhas.push(`<i>${brl(r.tarifaEstimada)} de tarifa ainda é estimativa.</i>`);
  if (r.vendasComPrejuizo > 0) {
    linhas.push("", `⚠️ <b>${r.vendasComPrejuizo} venda(s) com prejuízo</b>`);
    for (const { v, l } of piores) {
      linhas.push(`• ${brl(l.margem)} — ${escaparHtml(cortar(v.titulo ?? v.sku ?? v.pedido, 40))} (pedido ${escaparHtml(v.pedido)})`);
    }
  }
  return linhas.join("\n");
}
