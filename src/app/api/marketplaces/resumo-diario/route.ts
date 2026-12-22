import type { NextRequest } from "next/server";
import { clients, temAbaMarketplaces } from "@/lib/data/clients";
import { createClient as createServerClient } from "@/lib/supabase/server";
import { enviarResumoDoDia, ontemEmBrasilia } from "@/lib/marketplaces/notificar";
import { telegramConfigurado } from "@/lib/marketplaces/telegram";

export const maxDuration = 60;

// Resumo de ontem no Telegram, pra cada cliente com Marketplaces e Telegram vinculado.
// Chamado pelo Vercel Cron 1x por dia (ver vercel.json — o plano Hobby só permite diário), com o
// header "Authorization: Bearer <CRON_SECRET>" que o próprio Vercel envia; ou por um admin logado
// abrindo a URL no navegador.
async function autorizado(request: NextRequest) {
  const cronSecret = process.env.CRON_SECRET;
  if (cronSecret && request.headers.get("authorization") === `Bearer ${cronSecret}`) return true;
  const supabase = await createServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return false;
  const { data: perfil } = await supabase.from("profiles").select("role").eq("id", user.id).single();
  return perfil?.role === "admin";
}

export async function GET(request: NextRequest) {
  if (!(await autorizado(request))) return Response.json({ erro: "Não autorizado." }, { status: 401 });
  if (!telegramConfigurado()) return Response.json({ erro: "TELEGRAM_BOT_TOKEN não configurado." }, { status: 400 });
  const dia = ontemEmBrasilia();
  const resultado: Record<string, string> = {};
  for (const c of clients.filter((c) => temAbaMarketplaces(c) && c.status === "ativo")) {
    try {
      resultado[c.slug] = (await enviarResumoDoDia(c.slug, dia)) ? "enviado" : "sem Telegram ou sem vendas";
    } catch (e) {
      resultado[c.slug] = `erro: ${e instanceof Error ? e.message : "desconhecido"}`;
    }
  }
  return Response.json({ dia, resultado });
}
