// Tabelas de taxa por plataforma, usadas pro preenchimento automático de "Comissão Plataforma
// (%)" e "Taxa Fixa por Venda (R$)" na Calculadora de Precificação. Marketplace muda taxa sem
// aviso — trate como ponto de partida editável, não como fonte de verdade; confira sempre na
// Central do Vendedor antes de decisões importantes.
export const TAXAS_CONFERIDAS_EM = "21/12/2026";

export type Plataforma = "shopee" | "tiktok";

export type FaixaTaxa = { comissaoPct: number; taxaFixa: number };

// Shopee — desde mar/2026 todos os vendedores estão no Programa de Frete Grátis (obrigatório),
// com uma única tabela por faixa de preço do produto, sem teto de comissão. A comissão por faixa
// já soma a taxa de serviço de pagamento (~2% sobre produto + frete) que a Shopee cobra à parte.
const TAXA_SERVICO_PAGAMENTO_SHOPEE = 2;

function faixaShopee(preco: number): FaixaTaxa {
  if (preco < 8) return { comissaoPct: 50, taxaFixa: 0 };
  if (preco < 80) return { comissaoPct: 20, taxaFixa: 4 };
  if (preco < 100) return { comissaoPct: 14, taxaFixa: 16 };
  if (preco < 200) return { comissaoPct: 14, taxaFixa: 20 };
  return { comissaoPct: 14, taxaFixa: 26 };
}

export function taxasAutomaticas(plataforma: Plataforma, preco: number): FaixaTaxa {
  if (plataforma === "shopee") {
    const faixa = faixaShopee(preco);
    return { comissaoPct: faixa.comissaoPct + TAXA_SERVICO_PAGAMENTO_SHOPEE, taxaFixa: faixa.taxaFixa };
  }
  const faixa = faixaTiktok(preco);
  return { comissaoPct: faixa.comissaoPct + TAXA_SERVICO_FRETE_TIKTOK, taxaFixa: faixa.taxaFixa };
}

// TikTok Shop — regra que vale desde 15/07/2026 (Central do Vendedor, atualizada em 12/06/2026):
// comissão de 10% + R$ 4 por item abaixo de R$ 50, e 6% + R$ 6 por item a partir de R$ 50 (base
// = preço depois do desconto do vendedor). Por cima disso, todo vendedor entra automaticamente no
// Programa de Frete (SFP), que cobra mais 6% de taxa de serviço (teto de R$ 50 por item — só pesa
// acima de ~R$ 833, então fica de fora da conta simplificada aqui). Conferido com o extrato real
// da Store Pluss de nov/2026: comissão + serviço + taxa por item ficaram em ~27% do faturamento
// (sem contar afiliados), contra os 6% fixos que essa tabela usava antes.
export const TAXA_SERVICO_FRETE_TIKTOK = 6;
export const TETO_SERVICO_FRETE_TIKTOK = 50;

export function faixaTiktok(preco: number): FaixaTaxa {
  if (preco < 50) return { comissaoPct: 10, taxaFixa: 4 };
  return { comissaoPct: 6, taxaFixa: 6 };
}

export const PLATAFORMA_LABEL: Record<Plataforma, string> = {
  shopee: "Shopee",
  tiktok: "TikTok Shop",
};
