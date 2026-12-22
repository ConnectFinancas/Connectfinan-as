# Ricavi Finanças

Painel de gestão financeira para BPO financeiro, no estilo Conta Azul: um portfólio de clientes onde cada logo abre o painel financeiro dedicado daquele cliente (DRE, fluxo de caixa, contas a pagar/receber, conciliação bancária e obrigações fiscais).

Protótipo com dados de exemplo — o primeiro cliente ativo é a **M4 Logística** (prep center / logística para e-commerce).

## Rodando localmente

```bash
npm install
npm run dev
```

Abra [http://localhost:3000](http://localhost:3000).

## Estrutura

- `src/app/page.tsx` — portfólio de clientes (hub)
- `src/app/clientes/m4-logistica/` — painel financeiro da M4 Logística (visão geral, DRE, fluxo de caixa, contas a pagar/receber, conciliação, obrigações fiscais, relatórios)
- `src/lib/data/` — dados de exemplo por cliente
- `src/components/` — componentes de UI e gráficos (recharts)

Para adicionar um novo cliente: cadastre-o em `src/lib/data/clients.ts`, crie um arquivo de dados em `src/lib/data/<cliente>.ts` e replique a estrutura de pastas de `src/app/clientes/m4-logistica/` para `src/app/clientes/<slug>/`.

## Marketplaces (lucro venda a venda)

Aba "Marketplaces" (clientes com `tipo: "marketplaces"` em `src/lib/data/clients.ts` — painel só de vendas, sem financeiro; ou `temMarketplaces: true` num cliente do financeiro completo): resumo do mês, alertas e lucro de cada venda do TikTok Shop, a partir de planilhas importadas na própria tela.

Para colocar no ar:

1. No SQL Editor do Supabase, rode `supabase/migrations/0004_marketplaces.sql` e depois `0005_marketplaces_telegram.sql`.
2. Notificações no celular (Telegram, gratuito):
   - no Telegram, fale com o **@BotFather**, mande `/newbot` e siga os passos; ele devolve um token;
   - na Vercel (Settings → Environment Variables), crie `TELEGRAM_BOT_TOKEN` com esse token e faça um novo deploy;
   - na aba Marketplaces de cada cliente, clique em **Conectar meu Telegram** e siga os 3 passos da tela.
3. Resumo diário: o `vercel.json` agenda `/api/marketplaces/resumo-diario` todo dia às 08h07 (Brasília). Defina `CRON_SECRET` na Vercel para o cron se autenticar.

Venda nova importada gera notificação (uma por venda até 10; acima disso, um resumo). O mesmo `notificarVendasNovas` (`src/lib/marketplaces/notificar.ts`) é o ponto de entrada para o futuro webhook do TikTok.
