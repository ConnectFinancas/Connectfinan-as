-- Ricavi Finanças — módulo Marketplaces: lucro venda a venda (TikTok Shop primeiro; Mercado Livre e
-- Shopee usam as mesmas tabelas depois). Fase 1: as vendas chegam por planilha importada na tela
-- (exportação do Seller Center do TikTok ou a exportação financeira por venda do sistema do
-- cliente). Fase 2 em diante: a mesma tabela passa a ser preenchida pela API/webhook do TikTok.
-- Rode este arquivo inteiro no SQL Editor do painel do Supabase.

-- 1. Uma linha por item de pedido (um pedido com 2 SKUs vira 2 linhas).
create table if not exists public.mkt_vendas (
  id text primary key, -- client_slug|plataforma|pedido|sku|variacao (ver idDaVenda em src/lib/marketplaces)
  client_slug text not null,
  plataforma text not null check (plataforma in ('tiktok', 'mercado-livre', 'shopee')),
  pedido text not null,
  anuncio text,
  sku text,
  titulo text,
  variacao text,
  data date not null,
  situacao text not null check (situacao in ('aprovada', 'cancelada', 'reembolsada')),
  quantidade integer not null default 1,
  valor_venda numeric(14, 2) not null default 0, -- o que o cliente pagou pelo produto, já sem o desconto do vendedor
  desconto_vendedor numeric(14, 2) not null default 0, -- desconto que saiu do bolso da loja
  desconto_plataforma numeric(14, 2) not null default 0, -- desconto bancado pelo marketplace (volta pra loja)
  custo numeric(14, 2), -- null = usa o custo cadastrado do SKU (mkt_custos_sku)
  imposto numeric(14, 2), -- null = usa o % de imposto de mkt_config
  tarifa numeric(14, 2), -- null = marketplace ainda não acertou a venda: a tela estima
  tarifa_detalhe jsonb, -- {comissao, afiliado, servico, item, outras} quando o extrato detalha
  frete_comprador numeric(14, 2) not null default 0,
  frete_vendedor numeric(14, 2) not null default 0,
  origem text not null default 'planilha', -- planilha | api | webhook
  importado_em timestamptz not null default now()
);

create index if not exists mkt_vendas_cliente_data_idx on public.mkt_vendas (client_slug, data);
create index if not exists mkt_vendas_pedido_idx on public.mkt_vendas (client_slug, pedido);

-- 2. Custo de compra por SKU (o que a loja pagou pelo produto), usado quando a venda não traz o custo.
create table if not exists public.mkt_custos_sku (
  client_slug text not null,
  sku text not null,
  custo numeric(14, 2) not null,
  atualizado_em timestamptz not null default now(),
  primary key (client_slug, sku)
);

-- 3. Parâmetros por cliente: imposto e limites dos alertas.
create table if not exists public.mkt_config (
  client_slug text primary key,
  imposto_pct numeric(6, 2) not null default 10,
  alerta_desconto_pct numeric(6, 2) not null default 30, -- avisa quando o desconto do vendedor passa disso
  alerta_frete_pct numeric(6, 2) not null default 30, -- avisa quando o frete pago pela loja passa disso da venda
  atualizado_em timestamptz not null default now()
);

alter table public.mkt_vendas enable row level security;
alter table public.mkt_custos_sku enable row level security;
alter table public.mkt_config enable row level security;

-- Leitura: mesmo critério de ixc_contas_a_receber (admin vê tudo; colaborador só os clientes
-- liberados; cliente só o próprio). A escrita passa pelas rotas /api/marketplaces, que conferem a
-- permissão e gravam com a service role key — por isso não há policy de insert/update.
create or replace function public.pode_ver_cliente(slug text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select
    public.current_user_role() = 'admin'
    or exists (select 1 from public.colaborador_clientes cc where cc.colaborador_id = auth.uid() and cc.client_slug = slug)
    or exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'cliente' and p.client_slug = slug);
$$;

create policy "mkt_vendas_select" on public.mkt_vendas for select using (public.pode_ver_cliente(client_slug));
create policy "mkt_custos_sku_select" on public.mkt_custos_sku for select using (public.pode_ver_cliente(client_slug));
create policy "mkt_config_select" on public.mkt_config for select using (public.pode_ver_cliente(client_slug));
