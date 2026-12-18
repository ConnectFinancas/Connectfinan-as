import { clients } from "@/lib/data/clients";
import { getFinanceData } from "@/lib/data/financeRegistry";
import { computeFinanceSummary, computeFluxoCaixa, emptyMarketplaceManual, DreConfig } from "@/lib/derive";

// Reconstrói, no servidor, exatamente o mesmo DRE e Fluxo de Caixa que a tela mostra — a partir
// dos dados "seed" (os lançamentos commitados neste repositório). Não reflete edições feitas só
// no navegador de alguém (localStorage), que nunca chegam ao servidor — ver FinanceContext.tsx.
export function obterResumoCliente(slug: string) {
  const client = clients.find((c) => c.slug === slug);
  const seed = getFinanceData(slug);
  if (!client || !seed) return null;

  const dreConfig: DreConfig = {
    classificacoesForaDoDre: seed.classificacoesForaDoDre,
    categoriasForaDoDre: seed.categoriasForaDoDre,
    classificacoesNoCmv: seed.classificacoesNoCmv,
    ocultarCmv: seed.ocultarCmv,
    marketplaceManual: client.temInformacoesDre ? seed.marketplaceManual ?? emptyMarketplaceManual() : undefined,
    linhasDestaqueDre: seed.linhasDestaqueDre,
    canaisComissaoDestacada: seed.canaisComissaoDestacada,
  };

  // Ver ClientFinanceData.anoDre — mesma restrição de ano aplicada na tela (FinanceContext.tsx),
  // pra essa API continuar espelhando exatamente o que o cliente vê.
  const payablesDre = seed.anoDre ? seed.seedPayables.filter((p) => p.vencimento.startsWith(seed.anoDre!)) : seed.seedPayables;
  const receivablesDre = seed.anoDre ? seed.seedReceivables.filter((r) => r.vencimento.startsWith(seed.anoDre!)) : seed.seedReceivables;

  const summary = computeFinanceSummary(
    payablesDre,
    receivablesDre,
    seed.seedCategoriasPagar,
    seed.deducoesManuais,
    seed.cmvManual,
    dreConfig
  );

  const fluxoCaixa = computeFluxoCaixa(payablesDre, receivablesDre, seed.saldoBancarioMensal, summary.dreGrid);

  return { client, seed, summary, fluxoCaixa };
}
