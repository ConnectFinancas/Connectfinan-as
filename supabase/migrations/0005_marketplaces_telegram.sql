-- Ricavi Finanças — notificações do módulo Marketplaces pelo Telegram (gratuito).
-- O token do bot fica na variável de ambiente TELEGRAM_BOT_TOKEN (nunca aqui); por cliente o banco
-- guarda só pra qual conversa mandar e o que mandar. Rode depois da 0004, no SQL Editor do Supabase.

alter table public.mkt_config add column if not exists telegram_chat_id text;
alter table public.mkt_config add column if not exists telegram_codigo text; -- código temporário pra vincular a conversa
alter table public.mkt_config add column if not exists notificar_vendas boolean not null default true;
alter table public.mkt_config add column if not exists resumo_diario boolean not null default true;
