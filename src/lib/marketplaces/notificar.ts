import { createAdminClient } from "@/lib/supabase/admin";
import { getClient } from "@/lib/data/clients";
import { CustosPorSku, LucroVenda, alertasDaVenda, lucroDaVenda, resumir } from "./calculo";
import { mensagemResumo, mensagemVenda } from "./mensagens";
import { enviarMensagem, telegramConfigurado } from "./telegram";
import { CONFIG_PADRAO, ConfigMarketplace, VendaMarketplace, VendaRow, vendaDaRow } from "./tipos";

// Notificações de venda pelo Telegram. Usado:
//  - na importação de vendas (POST /api/marketplaces/<slug>/vendas): só as vendas NOVAS avisam —
//    até LIMITE_INDIVIDUAL vira uma mensagem por venda; acima disso, um resumo só (pra não lotar
//    o celular quando se importa um mês inteiro);
//  - no resumo diário (GET /api/marketplaces/resumo-diario, pelo Vercel Cron);
//  - futuramente no webhook do TikTok, venda a venda, com a mesma notificarVendasNovas.

export const LIMITE_INDIVIDUAL = 10;

export type ConfigNotificacao = ConfigMarketplace & {
  telegramChatId: string | null;
  telegramCodigo: string | null;
  notificarVendas: boolean;
  resumoDiario: boolean;
};

export async function carregarConfig(slug: string): Promise<ConfigNotificacao> {
  const { data } = await createAdminClient().from("mkt_config").select("*").eq("client_slug", slug).maybeSingle();
  return {
    impostoPct: data ? Number(data.imposto_pct) : CONFIG_PADRAO.impostoPct,
    alertaDescontoPct: data ? Number(data.alerta_desconto_pct) : CONFIG_PADRAO.alertaDescontoPct,
    alertaFretePct: data ? Number(data.alerta_frete_pct) : CONFIG_PADRAO.alertaFretePct,
    telegramChatId: data?.telegram_chat_id ?? null,
    telegramCodigo: data?.telegram_codigo ?? null,
    notificarVendas: data?.notificar_vendas ?? true,
    resumoDiario: data?.resumo_diario ?? true,
  };
}

export async function carregarCustos(slug: string): Promise<CustosPorSku> {
  const admin = createAdminClient();
  const custos: CustosPorSku = new Map();
  for (let desde = 0; ; desde += 1000) {
    const { data, error } = await admin.from("mkt_custos_sku").select("sku, custo").eq("client_slug", slug).range(desde, desde + 999);
    if (error) throw new Error(error.message);
    for (const c of data ?? []) custos.set(String(c.sku).toUpperCase(), Number(c.custo));
    if (!data || data.length < 1000) break;
  }
  return custos;
}

/** Tarifa média (% da venda) das vendas acertadas nos últimos 60 dias — igual a tela usa. */
export async function tarifaMedia60Dias(slug: string): Promise<number | null> {
  const desde = new Date(Date.now() - 60 * 86400000).toISOString().slice(0, 10);
  const admin = createAdminClient();
  let soma = 0;
  let base = 0;
  let qtd = 0;
  for (let i = 0; ; i += 1000) {
    const { data, error } = await admin
      .from("mkt_vendas")
      .select("valor_venda, tarifa")
      .eq("client_slug", slug)
      .eq("situacao", "aprovada")
      .gte("data", desde)
      .not("tarifa", "is", null)
      .gt("valor_venda", 0)
      .range(i, i + 999);
    if (error) throw new Error(error.message);
    for (const r of data ?? []) {
      soma += Number(r.tarifa);
      base += Number(r.valor_venda);
      qtd++;
    }
    if (!data || data.length < 1000) break;
  }
  return qtd >= 20 && base > 0 ? (soma / base) * 100 : null;
}

function calcular(vendas: VendaMarketplace[], custos: CustosPorSku, config: ConfigMarketplace, media: number | null) {
  const op = { somarFreteComprador: false, incluirCustoReembolsados: false, tarifaMediaPct: media };
  const lucros = new Map<string, LucroVenda>();
  for (const v of vendas) lucros.set(v.id, lucroDaVenda(v, custos, config, op));
  return lucros;
}

function piores(vendas: VendaMarketplace[], lucros: Map<string, LucroVenda>, n = 5) {
  return vendas
    .filter((v) => v.situacao !== "cancelada" && (lucros.get(v.id)?.margem ?? 0) < 0)
    .map((v) => ({ v, l: lucros.get(v.id)! }))
    .sort((a, b) => a.l.margem - b.l.margem)
    .slice(0, n);
}

/** Avisa no Telegram das vendas novas (as canceladas não avisam). Nunca lança erro: devolve o que fez. */
export async function notificarVendasNovas(slug: string, vendas: VendaMarketplace[]): Promise<string> {
  try {
    if (!telegramConfigurado()) return "Telegram não configurado no servidor.";
    const config = await carregarConfig(slug);
    if (!config.telegramChatId || !config.notificarVendas) return "Notificações de venda desligadas.";
    const validas = vendas.filter((v) => v.situacao !== "cancelada");
    if (validas.length === 0) return "Nenhuma venda nova pra avisar.";

    const [custos, media] = await Promise.all([carregarCustos(slug), tarifaMedia60Dias(slug)]);
    const lucros = calcular(validas, custos, config, media);
    const nome = getClient(slug)?.name ?? slug;

    if (validas.length <= LIMITE_INDIVIDUAL) {
      for (const v of validas) {
        const l = lucros.get(v.id)!;
        await enviarMensagem(config.telegramChatId, mensagemVenda(nome, v, l, alertasDaVenda(v, l, config).filter((a) => a.tipo !== "sem-custo")));
      }
      return `${validas.length} notificação(ões) de venda enviada(s).`;
    }
    const datas = validas.map((v) => v.data).sort();
    const periodo = datas[0] === datas[datas.length - 1] ? dataBR(datas[0]) : `${dataBR(datas[0])} a ${dataBR(datas[datas.length - 1])}`;
    const resumo = resumir(validas, lucros, custos);
    await enviarMensagem(config.telegramChatId, mensagemResumo(`${validas.length} vendas novas (${periodo})`, nome, resumo, piores(validas, lucros)));
    return "Resumo das vendas novas enviado.";
  } catch (e) {
    return `Falha ao notificar: ${e instanceof Error ? e.message : "erro desconhecido"}`;
  }
}

/** Resumo de um dia (AAAA-MM-DD) para um cliente. Devolve false se não havia o que mandar. */
export async function enviarResumoDoDia(slug: string, dia: string, forcar = false): Promise<boolean> {
  const config = await carregarConfig(slug);
  if (!config.telegramChatId || (!config.resumoDiario && !forcar)) return false;
  const admin = createAdminClient();
  const rows: VendaRow[] = [];
  for (let i = 0; ; i += 1000) {
    const { data, error } = await admin.from("mkt_vendas").select("*").eq("client_slug", slug).eq("data", dia).range(i, i + 999);
    if (error) throw new Error(error.message);
    rows.push(...((data ?? []) as VendaRow[]));
    if (!data || data.length < 1000) break;
  }
  const nome = getClient(slug)?.name ?? slug;
  if (rows.length === 0) {
    if (forcar) await enviarMensagem(config.telegramChatId, `📊 <b>Resumo de ${dataBR(dia)}</b> · ${nome}\nNenhuma venda registrada nesse dia.`);
    return forcar;
  }
  const vendas = rows.map(vendaDaRow);
  const [custos, media] = await Promise.all([carregarCustos(slug), tarifaMedia60Dias(slug)]);
  const lucros = calcular(vendas, custos, config, media);
  await enviarMensagem(config.telegramChatId, mensagemResumo(`Resumo de ${dataBR(dia)}`, nome, resumir(vendas, lucros, custos), piores(vendas, lucros)));
  return true;
}

function dataBR(d: string) {
  return d.split("-").reverse().join("/");
}

/** "Ontem" no fuso de Brasília, em AAAA-MM-DD. */
export function ontemEmBrasilia(agora = new Date()): string {
  const hoje = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(agora);
  const d = new Date(`${hoje}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() - 1);
  return d.toISOString().slice(0, 10);
}
