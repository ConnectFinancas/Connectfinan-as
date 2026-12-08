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

  const summary = computeFinanceSummary(
    seed.seedPayables,
    seed.seedReceivables,
    seed.seedCategoriasPagar,
    seed.deducoesManuais,
    seed.cmvManual,
    dreConfig
  );

  const fluxoCaixa = computeFluxoCaixa(seed.seedPayables, seed.seedReceivables, seed.saldoBancarioMensal, summary.dreGrid);

  return { client, seed, summary, fluxoCaixa };
}
