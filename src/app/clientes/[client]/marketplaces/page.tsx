"use client";

import { Fragment, useCallback, useEffect, useMemo, useState } from "react";
import { AlertTriangle, ChevronDown, ChevronRight, Info, Loader2, Search } from "lucide-react";
import { useParams } from "next/navigation";
import { getClient, temAbaMarketplaces } from "@/lib/data/clients";
import { formatCurrencyPrecise } from "@/lib/format";
import {
  Alerta,
  CustosPorSku,
  LucroVenda,
  alertasDaVenda,
  lucroDaVenda,
  resumir,
  tarifaMediaAcertada,
} from "@/lib/marketplaces/calculo";
import {
  CONFIG_PADRAO,
  ConfigMarketplace,
  PLATAFORMA_VENDA_LABEL,
  PlataformaVenda,
  VendaMarketplace,
  VendaRow,
  vendaDaRow,
} from "@/lib/marketplaces/tipos";
import { ImportarVendas } from "@/components/marketplaces/ImportarVendas";
import { PainelAjustes } from "@/components/marketplaces/PainelAjustes";
import { PainelTelegram } from "@/components/marketplaces/PainelTelegram";

const brl = formatCurrencyPrecise;
const pct = (v: number) => `${v.toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%`;
const POR_PAGINA = 50;

function mesAtual() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

function limitesDoMes(mes: string) {
  const [a, m] = mes.split("-").map(Number);
  const ultimo = new Date(a, m, 0).getDate();
  return { de: `${mes}-01`, ate: `${mes}-${String(ultimo).padStart(2, "0")}` };
}

const CORES = {
  custo: "#e8743b",
  imposto: "#b4386b",
  tarifas: "#d9a21b",
  frete: "#3b82f6",
  sobra: "#16a34a",
};

type FiltroSituacao = "todas" | "aprovada" | "cancelada" | "reembolsada" | "prejuizo" | "alertas";

export default function MarketplacesPage() {
  // Sem useFinance(): clientes do tipo "marketplaces" não têm FinanceProvider.
  const slug = useParams<{ client: string }>().client;
  const client = getClient(slug);

  const [mes, setMes] = useState(mesAtual);
  const [plataforma, setPlataforma] = useState<"todas" | PlataformaVenda>("todas");
  const [situacao, setSituacao] = useState<FiltroSituacao>("todas");
  const [busca, setBusca] = useState("");
  const [somarFreteComprador, setSomarFreteComprador] = useState(false);
  const [incluirCustoReembolsados, setIncluirCustoReembolsados] = useState(false);

  const [vendas, setVendas] = useState<VendaMarketplace[]>([]);
  const [custos, setCustos] = useState<CustosPorSku>(new Map());
  const [config, setConfig] = useState<ConfigMarketplace>(CONFIG_PADRAO);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState<string | null>(null);
  const [versao, setVersao] = useState(0);
  const recarregar = useCallback(() => setVersao((v) => v + 1), []);

  useEffect(() => {
    let vivo = true;
    async function carregar() {
      setCarregando(true);
      setErro(null);
      try {
        const { de, ate } = limitesDoMes(mes);
        const [rv, rc, rcfg] = await Promise.all([
          fetch(`/api/marketplaces/${slug}/vendas?de=${de}&ate=${ate}`, { cache: "no-store" }),
          fetch(`/api/marketplaces/${slug}/custos`, { cache: "no-store" }),
          fetch(`/api/marketplaces/${slug}/config`, { cache: "no-store" }),
        ]);
        if (!rv.ok) throw new Error((await rv.json().catch(() => null))?.erro ?? "Não consegui carregar as vendas.");
        const jv = (await rv.json()) as { vendas: VendaRow[] };
        const jc = rc.ok ? ((await rc.json()) as { custos: { sku: string; custo: number }[] }) : { custos: [] };
        const jcfg = rcfg.ok ? ((await rcfg.json()) as { config: ConfigMarketplace }) : { config: CONFIG_PADRAO };
        if (!vivo) return;
        setVendas(jv.vendas.map(vendaDaRow));
        setCustos(new Map(jc.custos.map((c) => [c.sku.toUpperCase(), c.custo])));
        setConfig(jcfg.config);
      } catch (e) {
        if (vivo) setErro(e instanceof Error ? e.message : "Erro ao carregar.");
      } finally {
        if (vivo) setCarregando(false);
      }
    }
    carregar();
    return () => {
      vivo = false;
    };
  }, [slug, mes, versao]);

  const daPlataforma = useMemo(
    () => (plataforma === "todas" ? vendas : vendas.filter((v) => v.plataforma === plataforma)),
    [vendas, plataforma]
  );

  const tarifaMedia = useMemo(() => tarifaMediaAcertada(daPlataforma), [daPlataforma]);

  const { lucros, alertas } = useMemo(() => {
    const op = { somarFreteComprador, incluirCustoReembolsados, tarifaMediaPct: tarifaMedia };
    const lucros = new Map<string, LucroVenda>();
    const alertas = new Map<string, Alerta[]>();
    for (const v of daPlataforma) {
      const l = lucroDaVenda(v, custos, config, op);
      lucros.set(v.id, l);
      const a = alertasDaVenda(v, l, config);
      if (a.length) alertas.set(v.id, a);
    }
    return { lucros, alertas };
  }, [daPlataforma, custos, config, somarFreteComprador, incluirCustoReembolsados, tarifaMedia]);

  const resumo = useMemo(() => resumir(daPlataforma, lucros, custos), [daPlataforma, lucros, custos]);

  const contagemAlertas = useMemo(() => {
    const c = new Map<Alerta["tipo"], { titulo: string; qtd: number; valor: number }>();
    for (const [id, lista] of alertas) {
      const l = lucros.get(id)!;
      for (const a of lista) {
        const atual = c.get(a.tipo) ?? { titulo: a.titulo, qtd: 0, valor: 0 };
        atual.qtd++;
        if (a.tipo === "prejuizo") atual.valor += l.margem;
        if (a.tipo === "reembolso-com-tarifa") atual.valor -= l.tarifa;
        if (a.tipo === "frete-alto") atual.valor -= l.freteVendedor;
        c.set(a.tipo, atual);
      }
    }
    return [...c.entries()];
  }, [alertas, lucros]);

  const filtradas = useMemo(() => {
    const termo = busca.trim().toLowerCase();
    return daPlataforma.filter((v) => {
      if (situacao === "prejuizo" && !((lucros.get(v.id)?.margem ?? 0) < 0 && v.situacao !== "cancelada")) return false;
      if (situacao === "alertas" && !alertas.has(v.id)) return false;
      if (["aprovada", "cancelada", "reembolsada"].includes(situacao) && v.situacao !== situacao) return false;
      if (termo && ![v.pedido, v.sku, v.titulo, v.anuncio].some((x) => x?.toLowerCase().includes(termo))) return false;
      return true;
    });
  }, [daPlataforma, situacao, busca, lucros, alertas]);

  const [pagina, setPagina] = useState(0);
  const [aberta, setAberta] = useState<string | null>(null);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setPagina(0);
  }, [mes, plataforma, situacao, busca]);
  const totalPaginas = Math.max(1, Math.ceil(filtradas.length / POR_PAGINA));
  const visiveis = filtradas.slice(pagina * POR_PAGINA, (pagina + 1) * POR_PAGINA);

  const base = resumo.vendasAprovadas + (somarFreteComprador ? resumo.freteComprador : 0);
  const fatias = [
    { nome: "Custo", valor: resumo.custo, cor: CORES.custo },
    { nome: "Imposto", valor: resumo.imposto, cor: CORES.imposto },
    { nome: "Tarifas", valor: resumo.tarifa, cor: CORES.tarifas },
    { nome: "Frete", valor: resumo.freteVendedor, cor: CORES.frete },
    { nome: "Sobra", valor: resumo.margem, cor: CORES.sobra },
  ];
  const plataformasComVenda = [...new Set(vendas.map((v) => v.plataforma))];

  if (!temAbaMarketplaces(client)) {
    return <div className="card card-dashed p-8 text-center text-sm text-muted">A aba Marketplaces não está habilitada para este cliente.</div>;
  }

  return (
    <div className="space-y-5">
      {/* Filtros */}
      <div className="card flex flex-wrap items-end gap-3 p-4">
        <label className="block">
          <span className="text-[10px] font-medium uppercase tracking-wide text-faint">Mês</span>
          <input
            type="month"
            value={mes}
            onChange={(e) => e.target.value && setMes(e.target.value)}
            className="mt-1 block rounded-lg border border-border-subtle bg-surface-muted px-3 py-2 text-sm text-brand-900 outline-none"
          />
        </label>
        <div>
          <span className="text-[10px] font-medium uppercase tracking-wide text-faint">Conta</span>
          <div className="mt-1 flex rounded-lg border border-border-subtle bg-surface-muted p-0.5 text-sm">
            {(["todas", ...plataformasComVenda] as const).map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => setPlataforma(p)}
                className={`rounded-md px-3 py-1.5 ${plataforma === p ? "bg-client-accent text-white" : "text-muted hover:text-brand-900"}`}
              >
                {p === "todas" ? "Todas" : PLATAFORMA_VENDA_LABEL[p]}
              </button>
            ))}
          </div>
        </div>
        <label className="flex items-center gap-2 pb-2 text-xs text-muted">
          <input type="checkbox" checked={somarFreteComprador} onChange={(e) => setSomarFreteComprador(e.target.checked)} />
          Somar frete do comprador
        </label>
        <label
          className="flex items-center gap-2 pb-2 text-xs text-muted"
          title="Venda reembolsada fica sem faturamento. Ligado, o custo do produto entra como perda; desligado, fica de fora (o produto volta)."
        >
          <input type="checkbox" checked={incluirCustoReembolsados} onChange={(e) => setIncluirCustoReembolsados(e.target.checked)} />
          Incluir custo de reembolsados
        </label>
        {carregando && <Loader2 size={16} className="mb-2.5 animate-spin text-faint" />}
      </div>

      {erro && (
        <p className="card flex items-start gap-2 border-red-500/30 p-4 text-sm text-red-600">
          <AlertTriangle size={16} className="mt-0.5 shrink-0" /> {erro}
        </p>
      )}

      {!carregando && !erro && vendas.length === 0 && (
        <div className="card card-dashed p-8 text-center text-sm text-muted">
          Nenhuma venda importada neste mês. Use <b>Importar vendas</b> abaixo para trazer a planilha do TikTok.
        </div>
      )}

      {vendas.length > 0 && (
        <>
          {/* A conta do mês */}
          <div className="grid gap-3 lg:grid-cols-[repeat(5,minmax(0,1fr))]">
            <Bloco titulo="Vendas aprovadas" valor={brl(resumo.vendasAprovadas)} linhas={[["Faturamento", brl(resumo.faturamento)], ["Canceladas", brl(resumo.canceladas)]]} />
            <Bloco
              titulo="− Custo e imposto"
              cor={CORES.custo}
              valor={brl(resumo.custo + resumo.imposto)}
              linhas={[
                ["Custo dos produtos", brl(resumo.custo)],
                [`Imposto ${pct(base > 0 ? (resumo.imposto / base) * 100 : 0)}`, brl(resumo.imposto)],
              ]}
            />
            <Bloco
              titulo="− Tarifas de venda"
              cor={CORES.tarifas}
              valor={brl(resumo.tarifa)}
              linhas={[
                ["Sobre as vendas", pct(base > 0 ? (resumo.tarifa / base) * 100 : 0)],
                ["Estimada", brl(resumo.tarifaEstimada)],
              ]}
            />
            <Bloco
              titulo="− Frete do vendedor"
              cor={CORES.frete}
              valor={brl(resumo.freteVendedor)}
              linhas={[
                ["Sobre as vendas", pct(base > 0 ? (resumo.freteVendedor / base) * 100 : 0)],
                ["Pago pelo comprador", brl(resumo.freteComprador)],
              ]}
            />
            <Bloco
              titulo="= Margem de contribuição"
              cor={CORES.sobra}
              destaque
              valor={brl(resumo.margem)}
              linhas={[
                ["Margem", pct(base > 0 ? (resumo.margem / base) * 100 : 0)],
                ["Vendas com prejuízo", resumo.vendasComPrejuizo.toLocaleString("pt-BR")],
              ]}
            />
          </div>

          {/* Para onde vai cada R$ 100 */}
          {base > 0 && (
            <div className="card p-5">
              <p className="text-sm font-semibold text-brand-900">Para onde vai cada R$ 100 vendidos</p>
              <div className="mt-3 flex h-3 overflow-hidden rounded-full bg-surface-muted">
                {fatias
                  .filter((f) => f.valor > 0)
                  .map((f) => (
                    <div key={f.nome} style={{ width: `${(f.valor / base) * 100}%`, background: f.cor }} title={`${f.nome}: ${brl((f.valor / base) * 100)}`} />
                  ))}
              </div>
              <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-xs text-muted">
                {fatias.map((f) => (
                  <span key={f.nome} className="flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-sm" style={{ background: f.cor }} />
                    {f.nome} <b className="text-brand-900">{brl((f.valor / base) * 100)}</b>
                  </span>
                ))}
              </div>
            </div>
          )}

          {/* Indicadores */}
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <Indicador titulo="Itens aprovados" valor={resumo.itensAprovados.toLocaleString("pt-BR")} dica={`${resumo.unidades.toLocaleString("pt-BR")} unidades`} />
            <Indicador
              titulo="Cancelamento"
              valor={pct(resumo.totalItens > 0 ? (resumo.pedidosCancelados / resumo.totalItens) * 100 : 0)}
              dica={`${resumo.pedidosCancelados.toLocaleString("pt-BR")} itens cancelados`}
            />
            <Indicador titulo="Ticket médio" valor={brl(resumo.itensAprovados ? resumo.vendasAprovadas / resumo.itensAprovados : 0)} dica="Por item aprovado" />
            <Indicador titulo="Sobra por item" valor={brl(resumo.itensAprovados ? resumo.margem / resumo.itensAprovados : 0)} dica="Margem média por item" />
            <Indicador
              titulo="Descontos"
              valor={brl(resumo.descontoVendedor)}
              dica={`da loja · ${brl(resumo.descontoPlataforma)} bancados pelo marketplace`}
            />
          </div>

          {/* Avisos e alertas */}
          {(resumo.tarifaEstimada > 0 || resumo.itensSemCusto > 0 || contagemAlertas.length > 0) && (
            <div className="card p-5">
              <p className="text-sm font-semibold text-brand-900">Antes de usar estes números</p>
              <div className="mt-2 space-y-1.5 text-xs text-muted">
                {resumo.tarifaEstimada > 0 && (
                  <p className="flex gap-1.5">
                    <Info size={13} className="mt-px shrink-0" />
                    Tarifa estimada de {brl(resumo.tarifaEstimada)} (vendas que o marketplace ainda não acertou:{" "}
                    {tarifaMedia !== null ? `vale a média de ${pct(tarifaMedia)} das vendas já acertadas` : "vale a tabela de taxas da plataforma"}).
                  </p>
                )}
                {resumo.itensSemCusto > 0 && (
                  <p className="flex gap-1.5">
                    <Info size={13} className="mt-px shrink-0" />
                    {resumo.itensSemCusto} itens vendidos estão sem custo cadastrado — a margem deles aparece maior do que é.
                  </p>
                )}
              </div>
              {contagemAlertas.length > 0 && (
                <div className="mt-3 flex flex-wrap gap-2">
                  {contagemAlertas.map(([tipo, a]) => (
                    <button
                      key={tipo}
                      type="button"
                      onClick={() => setSituacao(tipo === "prejuizo" ? "prejuizo" : "alertas")}
                      className="flex items-center gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-800 hover:bg-amber-500/20"
                    >
                      <AlertTriangle size={13} />
                      <b>{a.qtd.toLocaleString("pt-BR")}</b> {a.titulo.toLowerCase()}
                      {a.valor !== 0 && <span className="text-amber-700">({brl(a.valor)})</span>}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Lista de vendas */}
          <div className="card overflow-hidden">
            <div className="flex flex-wrap items-center gap-3 border-b border-border-subtle p-4">
              <p className="text-sm font-semibold text-brand-900">Lucro venda a venda</p>
              <div className="flex flex-1 items-center gap-2 rounded-lg border border-border-subtle bg-surface-muted px-3 py-1.5">
                <Search size={14} className="text-faint" />
                <input
                  value={busca}
                  onChange={(e) => setBusca(e.target.value)}
                  placeholder="Buscar pedido, SKU ou anúncio"
                  className="w-full bg-transparent text-sm text-brand-900 outline-none"
                />
              </div>
              <select
                value={situacao}
                onChange={(e) => setSituacao(e.target.value as FiltroSituacao)}
                className="rounded-lg border border-border-subtle bg-surface-muted px-3 py-1.5 text-sm text-brand-900"
              >
                <option value="todas">Todas as vendas</option>
                <option value="aprovada">Aprovadas</option>
                <option value="cancelada">Canceladas</option>
                <option value="reembolsada">Reembolsadas</option>
                <option value="prejuizo">Só com prejuízo</option>
                <option value="alertas">Só com alerta</option>
              </select>
              <span className="text-xs text-faint">{filtradas.length.toLocaleString("pt-BR")} vendas</span>
            </div>
            <div className="overflow-x-auto scrollbar-thin">
              <table className="w-full text-sm">
                <thead className="bg-surface-muted text-[11px] uppercase tracking-wide text-faint">
                  <tr>
                    <th className="w-8" />
                    <th className="px-3 py-2 text-left">Data</th>
                    <th className="px-3 py-2 text-left">Produto</th>
                    <th className="px-3 py-2 text-right">Venda</th>
                    <th className="px-3 py-2 text-right">Custo + imp.</th>
                    <th className="px-3 py-2 text-right">Tarifa</th>
                    <th className="px-3 py-2 text-right">Frete</th>
                    <th className="px-3 py-2 text-right">Lucro</th>
                  </tr>
                </thead>
                <tbody>
                  {visiveis.map((v) => {
                    const l = lucros.get(v.id)!;
                    const al = alertas.get(v.id);
                    const abertaAqui = aberta === v.id;
                    const cancelada = v.situacao === "cancelada";
                    return (
                      <Fragment key={v.id}>
                        <tr
                          onClick={() => setAberta(abertaAqui ? null : v.id)}
                          className={`cursor-pointer border-t border-border-subtle hover:bg-surface-muted ${cancelada ? "opacity-50" : ""}`}
                        >
                          <td className="pl-3 text-faint">{abertaAqui ? <ChevronDown size={14} /> : <ChevronRight size={14} />}</td>
                          <td className="whitespace-nowrap px-3 py-2 text-muted">{v.data.split("-").reverse().join("/")}</td>
                          <td className="max-w-[340px] px-3 py-2">
                            <p className="truncate text-brand-900" title={v.titulo ?? ""}>
                              {al && <AlertTriangle size={12} className="mr-1 inline text-amber-500" />}
                              {v.titulo ?? v.sku ?? "—"}
                            </p>
                            <p className="truncate text-[11px] text-faint">
                              {PLATAFORMA_VENDA_LABEL[v.plataforma]} · pedido {v.pedido} · SKU {v.sku ?? "—"}
                              {v.variacao ? ` · ${v.variacao}` : ""}
                              {v.situacao !== "aprovada" ? ` · ${v.situacao}` : ""}
                            </p>
                          </td>
                          <td className="whitespace-nowrap px-3 py-2 text-right text-brand-900">{brl(cancelada ? v.valorVenda : l.venda)}</td>
                          <td className="whitespace-nowrap px-3 py-2 text-right text-muted">{cancelada ? "—" : brl(l.custo + l.imposto)}</td>
                          <td className="whitespace-nowrap px-3 py-2 text-right text-muted">
                            {cancelada ? "—" : brl(l.tarifa)}
                            {!cancelada && l.tarifaEstimada && <span className="ml-1 text-[10px] text-amber-600">est.</span>}
                          </td>
                          <td className="whitespace-nowrap px-3 py-2 text-right text-muted">{cancelada ? "—" : brl(l.freteVendedor)}</td>
                          <td className={`whitespace-nowrap px-3 py-2 text-right font-semibold ${cancelada ? "text-faint" : l.margem < 0 ? "text-red-600" : "text-emerald-600"}`}>
                            {cancelada ? "cancelada" : `${brl(l.margem)}`}
                            {!cancelada && <span className="block text-[10px] font-normal text-faint">{pct(l.margemPct)}</span>}
                          </td>
                        </tr>
                        {abertaAqui && !cancelada && (
                          <tr className="bg-surface-muted/60">
                            <td />
                            <td colSpan={7} className="px-3 pb-4 pt-1">
                              <DetalheVenda v={v} l={l} alertas={al ?? []} />
                            </td>
                          </tr>
                        )}
                      </Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>
            {totalPaginas > 1 && (
              <div className="flex items-center justify-end gap-2 border-t border-border-subtle p-3 text-xs text-muted">
                <button type="button" disabled={pagina === 0} onClick={() => setPagina(pagina - 1)} className="rounded border border-border-subtle px-2 py-1 disabled:opacity-40">
                  Anterior
                </button>
                Página {pagina + 1} de {totalPaginas}
                <button
                  type="button"
                  disabled={pagina >= totalPaginas - 1}
                  onClick={() => setPagina(pagina + 1)}
                  className="rounded border border-border-subtle px-2 py-1 disabled:opacity-40"
                >
                  Próxima
                </button>
              </div>
            )}
          </div>
        </>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        <ImportarVendas clientSlug={slug} onImportado={recarregar} />
        <PainelAjustes key={JSON.stringify(config)} clientSlug={slug} config={config} qtdCustos={custos.size} onSalvo={recarregar} />
      </div>
      <PainelTelegram clientSlug={slug} />
    </div>
  );
}

function Bloco({
  titulo,
  valor,
  linhas,
  cor,
  destaque,
}: {
  titulo: string;
  valor: string;
  linhas: [string, string][];
  cor?: string;
  destaque?: boolean;
}) {
  return (
    <div className={`card p-4 ${destaque ? "border-emerald-500/40 bg-emerald-500/5" : ""}`}>
      <p className="flex items-center gap-1.5 text-xs font-semibold text-brand-900">
        {cor && <span className="h-2.5 w-2.5 rounded-sm" style={{ background: cor }} />}
        {titulo}
      </p>
      <p className={`mt-2 text-xl font-semibold tracking-tight ${destaque ? "text-emerald-600" : "text-brand-900"}`}>{valor}</p>
      <div className="mt-2 space-y-0.5">
        {linhas.map(([k, v]) => (
          <p key={k} className="flex justify-between gap-2 text-[11px] text-faint">
            <span>{k}</span>
            <span className="font-medium text-muted">{v}</span>
          </p>
        ))}
      </div>
    </div>
  );
}

function Indicador({ titulo, valor, dica }: { titulo: string; valor: string; dica: string }) {
  return (
    <div className="card p-4">
      <p className="text-xs font-semibold text-brand-900">{titulo}</p>
      <p className="mt-1.5 text-lg font-semibold text-brand-900">{valor}</p>
      <p className="mt-0.5 text-[11px] text-faint">{dica}</p>
    </div>
  );
}

function DetalheVenda({ v, l, alertas }: { v: VendaMarketplace; l: LucroVenda; alertas: Alerta[] }) {
  const linhas: [string, number, string?][] = [
    ["Valor da venda", l.venda],
    ...(l.freteComprador ? ([["+ Frete pago pelo comprador", l.freteComprador]] as [string, number][]) : []),
    ["− Custo do produto", -l.custo, l.custoCadastrado ? undefined : "sem custo cadastrado"],
    ["− Imposto", -l.imposto],
    ["− Tarifas do marketplace", -l.tarifa, l.tarifaEstimada ? "estimada — o marketplace ainda não acertou" : undefined],
    ["− Frete pago pela loja", -l.freteVendedor],
  ];
  return (
    <div className="grid gap-4 md:grid-cols-2">
      <div className="space-y-1 text-xs">
        {linhas.map(([k, val, obs]) => (
          <p key={k} className="flex justify-between gap-3">
            <span className="text-muted">
              {k}
              {obs && <span className="ml-1 text-amber-600">({obs})</span>}
            </span>
            <span className="text-brand-900">{brl(val)}</span>
          </p>
        ))}
        <p className="flex justify-between gap-3 border-t border-border-subtle pt-1 font-semibold">
          <span className="text-brand-900">= Lucro da venda</span>
          <span className={l.margem < 0 ? "text-red-600" : "text-emerald-600"}>
            {brl(l.margem)} ({pct(l.margemPct)})
          </span>
        </p>
        {(v.descontoVendedor > 0 || v.descontoPlataforma > 0) && (
          <p className="pt-1 text-faint">
            Descontos: {brl(v.descontoVendedor)} da loja · {brl(v.descontoPlataforma)} bancados pelo marketplace
          </p>
        )}
      </div>
      <div className="space-y-1.5 text-xs">
        {v.tarifaDetalhe && (
          <div className="text-muted">
            {Object.entries(v.tarifaDetalhe).map(([k, val]) => (
              <p key={k} className="flex justify-between">
                <span className="capitalize">{k}</span>
                <span>{brl(Number(val))}</span>
              </p>
            ))}
          </div>
        )}
        {alertas.map((a) => (
          <p key={a.tipo} className="flex gap-1.5 rounded-md bg-amber-500/10 p-2 text-amber-800">
            <AlertTriangle size={13} className="mt-px shrink-0" />
            <span>
              <b>{a.titulo}.</b> {a.detalhe}
            </span>
          </p>
        ))}
        {alertas.length === 0 && <p className="text-faint">Nenhum alerta nesta venda.</p>}
      </div>
    </div>
  );
}
