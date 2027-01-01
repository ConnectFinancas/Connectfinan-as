// Tipos do módulo Marketplaces (lucro venda a venda). Espelham as tabelas de
// supabase/migrations/0004_marketplaces.sql, só que em camelCase.

export type PlataformaVenda = "tiktok" | "mercado-livre" | "shopee";

export type SituacaoVenda = "aprovada" | "cancelada" | "reembolsada";

export type TarifaDetalhe = {
  comissao?: number;
  afiliado?: number;
  servico?: number;
  item?: number;
  outras?: number;
};

export type VendaMarketplace = {
  id: string;
  clientSlug: string;
  plataforma: PlataformaVenda;
  pedido: string;
  anuncio: string | null;
  sku: string | null;
  titulo: string | null;
  variacao: string | null;
  /** AAAA-MM-DD */
  data: string;
  situacao: SituacaoVenda;
  quantidade: number;
  /** O que o cliente pagou pelo produto, já sem o desconto do vendedor. */
  valorVenda: number;
  descontoVendedor: number;
  descontoPlataforma: number;
  /** null = usa o custo cadastrado do SKU. */
  custo: number | null;
  /** null = usa o % de imposto da configuração. */
  imposto: number | null;
  /** null = o marketplace ainda não acertou a venda (a tarifa é estimada). */
  tarifa: number | null;
  tarifaDetalhe: TarifaDetalhe | null;
  freteComprador: number;
  freteVendedor: number;
  origem: "planilha" | "api" | "webhook";
};

export type ConfigMarketplace = {
  impostoPct: number;
  alertaDescontoPct: number;
  alertaFretePct: number;
};

export const CONFIG_PADRAO: ConfigMarketplace = {
  impostoPct: 10,
  alertaDescontoPct: 30,
  alertaFretePct: 30,
};

export const PLATAFORMA_VENDA_LABEL: Record<PlataformaVenda, string> = {
  tiktok: "TikTok Shop",
  "mercado-livre": "Mercado Livre",
  shopee: "Shopee",
};

// Linha do banco (snake_case) <-> objeto da tela (camelCase).
export type VendaRow = {
  id: string;
  client_slug: string;
  plataforma: PlataformaVenda;
  pedido: string;
  anuncio: string | null;
  sku: string | null;
  titulo: string | null;
  variacao: string | null;
  data: string;
  situacao: SituacaoVenda;
  quantidade: number;
  valor_venda: number | string;
  desconto_vendedor: number | string;
  desconto_plataforma: number | string;
  custo: number | string | null;
  imposto: number | string | null;
  tarifa: number | string | null;
  tarifa_detalhe: TarifaDetalhe | null;
  frete_comprador: number | string;
  frete_vendedor: number | string;
  origem: VendaMarketplace["origem"];
};

const n = (v: number | string | null | undefined) => (v === null || v === undefined ? 0 : Number(v));
const nOuNull = (v: number | string | null | undefined) => (v === null || v === undefined ? null : Number(v));

export function vendaDaRow(r: VendaRow): VendaMarketplace {
  return {
    id: r.id,
    clientSlug: r.client_slug,
    plataforma: r.plataforma,
    pedido: r.pedido,
    anuncio: r.anuncio,
    sku: r.sku,
    titulo: r.titulo,
    variacao: r.variacao,
    data: r.data,
    situacao: r.situacao,
    quantidade: r.quantidade,
    valorVenda: n(r.valor_venda),
    descontoVendedor: n(r.desconto_vendedor),
    descontoPlataforma: n(r.desconto_plataforma),
    custo: nOuNull(r.custo),
    imposto: nOuNull(r.imposto),
    tarifa: nOuNull(r.tarifa),
    tarifaDetalhe: r.tarifa_detalhe,
    freteComprador: n(r.frete_comprador),
    freteVendedor: n(r.frete_vendedor),
    origem: r.origem,
  };
}

export function rowDaVenda(v: VendaMarketplace): VendaRow {
  return {
    id: v.id,
    client_slug: v.clientSlug,
    plataforma: v.plataforma,
    pedido: v.pedido,
    anuncio: v.anuncio,
    sku: v.sku,
    titulo: v.titulo,
    variacao: v.variacao,
    data: v.data,
    situacao: v.situacao,
    quantidade: v.quantidade,
    valor_venda: v.valorVenda,
    desconto_vendedor: v.descontoVendedor,
    desconto_plataforma: v.descontoPlataforma,
    custo: v.custo,
    imposto: v.imposto,
    tarifa: v.tarifa,
    tarifa_detalhe: v.tarifaDetalhe,
    frete_comprador: v.freteComprador,
    frete_vendedor: v.freteVendedor,
    origem: v.origem,
  };
}

export function idDaVenda(v: Pick<VendaMarketplace, "clientSlug" | "plataforma" | "pedido" | "sku" | "variacao">): string {
  return [v.clientSlug, v.plataforma, v.pedido, v.sku ?? "", v.variacao ?? ""].join("|");
}
