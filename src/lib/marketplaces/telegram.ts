// Envio de mensagens pelo Telegram (API de bots, gratuita). Só roda no servidor: o token do bot
// vem de TELEGRAM_BOT_TOKEN e nunca vai pro navegador. Criar o bot: falar com @BotFather no
// Telegram, /newbot, e copiar o token pra variável de ambiente da Vercel.

const API = "https://api.telegram.org";

export function telegramConfigurado() {
  return Boolean(process.env.TELEGRAM_BOT_TOKEN);
}

async function chamar<T>(metodo: string, corpo?: Record<string, unknown>): Promise<T> {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  if (!token) throw new Error("TELEGRAM_BOT_TOKEN não configurado nas variáveis de ambiente do servidor.");
  const r = await fetch(`${API}/bot${token}/${metodo}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(corpo ?? {}),
    cache: "no-store",
  });
  const j = (await r.json().catch(() => null)) as { ok: boolean; result?: T; description?: string } | null;
  if (!j?.ok) throw new Error(`Telegram recusou ${metodo}: ${j?.description ?? `HTTP ${r.status}`}`);
  return j.result as T;
}

export async function nomeDoBot(): Promise<string> {
  const eu = await chamar<{ username: string }>("getMe");
  return eu.username;
}

/** Manda texto em HTML simples (<b>, <i>) pra uma conversa. */
export async function enviarMensagem(chatId: string, html: string) {
  await chamar("sendMessage", { chat_id: chatId, text: html, parse_mode: "HTML", disable_web_page_preview: true });
}

/** Procura, nas mensagens recentes que o bot recebeu, quem mandou o código de vínculo. */
export async function acharConversaPeloCodigo(codigo: string): Promise<string | null> {
  const updates = await chamar<{ message?: { text?: string; chat: { id: number } } }[]>("getUpdates", {
    allowed_updates: ["message"],
    limit: 100,
  });
  const alvo = codigo.trim().toUpperCase();
  for (let i = updates.length - 1; i >= 0; i--) {
    const m = updates[i].message;
    if (m?.text && m.text.toUpperCase().includes(alvo)) return String(m.chat.id);
  }
  return null;
}

export function escaparHtml(s: string) {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}
