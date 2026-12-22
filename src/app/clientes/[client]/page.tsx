"use client";

import { useEffect } from "react";
import dynamic from "next/dynamic";
import { useParams, useRouter } from "next/navigation";
import { ChartSkeleton } from "@/components/charts/ChartSkeleton";
import { useFinance } from "@/lib/store/FinanceContext";
import { formatCurrencyPrecise } from "@/lib/format";
import { getClient } from "@/lib/data/clients";

const RevenueExpenseChart = dynamic(() => import("@/components/charts/RevenueExpenseChart").then((m) => m.RevenueExpenseChart), {
  ssr: false,
  loading: () => <ChartSkeleton />,
});
const AccumulatedRevenueAreaChart = dynamic(
  () => import("@/components/charts/AccumulatedRevenueAreaChart").then((m) => m.AccumulatedRevenueAreaChart),
  { ssr: false, loading: () => <ChartSkeleton /> }
);
const ExpensePieChart = dynamic(() => import("@/components/charts/ExpensePieChart").then((m) => m.ExpensePieChart), {
  ssr: false,
  loading: () => <ChartSkeleton />,
});

function ResumoCard({
  label,
  value,
  hint,
  tone,
}: {
  label: string;
  value: number;
  hint: string;
  tone?: "positive" | "negative";
}) {
  return (
    <div className="card p-5">
      <p className="text-[11px] font-semibold uppercase tracking-wide text-faint">{label}</p>
      <p
        className={`mt-2 text-2xl font-semibold tracking-tight ${
          tone === "positive" ? "text-accent-500" : tone === "negative" ? "text-danger-500" : "text-brand-900"
        }`}
      >
        {formatCurrencyPrecise(value)}
      </p>
      <p className="mt-1.5 text-xs text-faint">{hint}</p>
    </div>
  );
}

// Clientes do tipo "tarefas" (ex.: Ewerton) não têm painel financeiro — o Resumo normal chama
// useFinance(), que exige um FinanceProvider que esses clientes não têm. Por isso a rota raiz
// só redireciona pro quadro de tarefas nesse caso, sem tocar no corpo do Resumo financeiro.
export default function ClientDashboardPage() {
  const params = useParams<{ client: string }>();
  const router = useRouter();
  const client = getClient(params.client);

  useEffect(() => {
    if (client?.tipo === "tarefas") router.replace(`/clientes/${params.client}/tarefas`);
    if (client?.tipo === "marketplaces") router.replace(`/clientes/${params.client}/marketplaces`);
  }, [client, params.client, router]);

  if (client?.tipo === "tarefas" || client?.tipo === "marketplaces") return null;
  return <ResumoFinanceiro />;
}

function ResumoFinanceiro() {
  const { client, summary } = useFinance();
  const { anoCorrente, resumoKpis, resumoDoAno, indicadores, monthlyFinancials, evolucaoReceitaAcumulada, saidasPorClassificacao } = summary;

  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <ResumoCard label="Receita do Mês" value={resumoKpis.receitaMes.value} hint={resumoKpis.receitaMes.mesLabel} />
        <ResumoCard label="Saídas do Mês" value={resumoKpis.saidasMes.value} hint={`contas a pagar · ${resumoKpis.saidasMes.mesLabel}`} />
        <ResumoCard
          label="Resultado do Mês"
          value={resumoKpis.resultadoMes.value}
          hint="receita − saídas"
          tone={resumoKpis.resultadoMes.value >= 0 ? "positive" : "negative"}
        />
        <ResumoCard label="Receita Acumulada" value={resumoKpis.receitaAcumulada.value} hint={`ano ${anoCorrente}`} />
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        <div className="card p-5">
          <h2 className="text-sm font-semibold text-brand-900">Receita x Saídas por mês</h2>
          <p className="mb-2 text-xs text-faint">Meses com lançamentos</p>
          <RevenueExpenseChart data={monthlyFinancials} />
        </div>
        <div className="card p-5">
          <h2 className="text-sm font-semibold text-brand-900">Evolução da receita</h2>
          <p className="mb-2 text-xs text-faint">Acumulada no ano</p>
          <AccumulatedRevenueAreaChart data={evolucaoReceitaAcumulada} />
        </div>
        <div className="card p-5">
          <h2 className="text-sm font-semibold text-brand-900">Saídas por classificação</h2>
          <p className="mb-3 text-xs text-faint">Acumulado do ano</p>
          <ExpensePieChart data={saidasPorClassificacao} centerLabel={`${formatCurrencyPrecise(resumoDoAno.saidasTotais)}`} centerSub="saídas 2026" />
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="card p-5">
          <h2 className="mb-1 text-sm font-semibold text-brand-900">Resumo do ano</h2>
          <p className="mb-4 text-xs text-faint">Receita, saídas e resultado</p>
          <dl className="flex flex-col gap-3 text-sm">
            <div className="flex items-center justify-between border-b border-border-subtle pb-3">
              <dt className="text-muted">Receita</dt>
              <dd className="font-medium text-brand-900 tabular-nums">{formatCurrencyPrecise(resumoDoAno.receita)}</dd>
            </div>
            <div className="flex items-center justify-between border-b border-border-subtle pb-3">
              <dt className="text-muted">(−) Saídas totais</dt>
              <dd className="font-medium text-brand-900 tabular-nums">{formatCurrencyPrecise(resumoDoAno.saidasTotais)}</dd>
            </div>
            <div className="flex items-center justify-between">
              <dt className="font-medium text-brand-900">(=) Resultado</dt>
              <dd className={`text-base font-semibold tabular-nums ${resumoDoAno.resultado >= 0 ? "text-accent-500" : "text-danger-500"}`}>
                {formatCurrencyPrecise(resumoDoAno.resultado)}
              </dd>
            </div>
          </dl>
        </div>

        <div className="card p-5">
          <h2 className="mb-1 text-sm font-semibold text-brand-900">Indicadores</h2>
          <p className="mb-4 text-xs text-faint">{client.monogram} · {anoCorrente}</p>
          <dl className="flex flex-col gap-3 text-sm">
            <div className="flex items-center justify-between border-b border-border-subtle pb-3">
              <dt className="text-muted">Margem do resultado</dt>
              <dd className={`font-medium tabular-nums ${indicadores.margemResultado >= 0 ? "text-accent-500" : "text-danger-500"}`}>
                {indicadores.margemResultado.toFixed(1)}%
              </dd>
            </div>
            <div className="flex items-center justify-between border-b border-border-subtle pb-3">
              <dt className="text-muted">Receita já recebida (caixa)</dt>
              <dd className="font-medium text-brand-900 tabular-nums">{indicadores.receitaRecebidaCaixa.toFixed(1)}%</dd>
            </div>
            <div className="flex items-center justify-between border-b border-border-subtle pb-3">
              <dt className="text-muted">Maior grupo de saída</dt>
              <dd className="font-medium text-brand-900 text-right">
                {indicadores.maiorGrupoSaida.label} · {formatCurrencyPrecise(indicadores.maiorGrupoSaida.valor)}
              </dd>
            </div>
            <div className="flex items-center justify-between">
              <dt className="text-muted">Meses com movimento</dt>
              <dd className="font-medium text-brand-900 tabular-nums">{indicadores.mesesComMovimento}</dd>
            </div>
          </dl>
        </div>
      </div>
    </div>
  );
}
