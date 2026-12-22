import type { NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getClient } from "@/lib/data/clients";
import { erroInterno, naoAutorizado, podeAcessarCliente } from "@/lib/marketplaces/acesso";
import { carregarConfig, enviarResumoDoDia, ontemEmBrasilia } from "@/lib/marketplaces/notificar";
import { acharConversaPeloCodigo, enviarMensagem, nomeDoBot, telegramConfigurado } from "@/lib/marketplaces/telegram";

// Vínculo do Telegram de um cliente, em 3 passos na tela:
//   1. POST {acao:"gerar-codigo"} → devolve um código e o @ do bot;
//   2. a pessoa abre o bot no Telegram e manda o código;
//   3. POST {acao:"verificar"} → acha a conversa que mandou o código, salva e manda um "teste ok".
// GET devolve o estado atual. Outras ações: "testar", "resumo-ontem", "preferencias", "desvincular".

async function salvar(slug: string, campos: Record<string, unknown>) {
  const { error } = await createAdminClient()
    .from("mkt_config")
    .upsert({ client_slug: slug, ...campos, atualizado_em: new Date().toISOString() }, { onConflict: "client_slug" });
  if (error) throw new Error(error.message);
}

export async function GET(_request: NextRequest, ctx: RouteContext<"/api/marketplaces/[slug]/telegram">) {
  try {
    const { slug } = await ctx.params;
    if (!(await podeAcessarCliente(slug))) return naoAutorizado();
    if (!telegramConfigurado()) return Response.json({ configurado: false });
    const [config, bot] = await Promise.all([carregarConfig(slug), nomeDoBot().catch(() => null)]);
    return Response.json({
      configurado: true,
      bot,
      vinculado: Boolean(config.telegramChatId),
      codigo: config.telegramCodigo,
      notificarVendas: config.notificarVendas,
      resumoDiario: config.resumoDiario,
    });
  } catch (e) {
    return erroInterno(e);
  }
}

export async function POST(request: NextRequest, ctx: RouteContext<"/api/marketplaces/[slug]/telegram">) {
  try {
    const { slug } = await ctx.params;
    if (!(await podeAcessarCliente(slug))) return naoAutorizado();
    if (!telegramConfigurado()) return Response.json({ erro: "O bot do Telegram ainda não foi configurado no servidor." }, { status: 400 });
    const corpo = (await request.json()) as { acao?: string; notificarVendas?: boolean; resumoDiario?: boolean };
    const nome = getClient(slug)?.name ?? slug;

    switch (corpo.acao) {
      case "gerar-codigo": {
        const codigo = `RICAVI-${Math.random().toString(36).slice(2, 8).toUpperCase()}`;
        await salvar(slug, { telegram_codigo: codigo });
        return Response.json({ codigo, bot: await nomeDoBot() });
      }
      case "verificar": {
        const config = await carregarConfig(slug);
        if (!config.telegramCodigo) return Response.json({ erro: "Gere um código primeiro." }, { status: 400 });
        const chatId = await acharConversaPeloCodigo(config.telegramCodigo);
        if (!chatId) return Response.json({ erro: "Ainda não recebi o código no Telegram. Mande o código para o bot e tente de novo." }, { status: 404 });
        await salvar(slug, { telegram_chat_id: chatId, telegram_codigo: null });
        await enviarMensagem(chatId, `✅ Pronto! As vendas de <b>${nome}</b> vão chegar aqui, já com o lucro de cada uma.`);
        return Response.json({ ok: true });
      }
      case "testar": {
        const config = await carregarConfig(slug);
        if (!config.telegramChatId) return Response.json({ erro: "Telegram não vinculado." }, { status: 400 });
        await enviarMensagem(config.telegramChatId, `🔔 Teste de notificação de <b>${nome}</b>. Está funcionando!`);
        return Response.json({ ok: true });
      }
      case "resumo-ontem": {
        await enviarResumoDoDia(slug, ontemEmBrasilia(), true);
        return Response.json({ ok: true });
      }
      case "preferencias": {
        const campos: Record<string, boolean> = {};
        if (typeof corpo.notificarVendas === "boolean") campos.notificar_vendas = corpo.notificarVendas;
        if (typeof corpo.resumoDiario === "boolean") campos.resumo_diario = corpo.resumoDiario;
        await salvar(slug, campos);
        return Response.json({ ok: true });
      }
      case "desvincular": {
        await salvar(slug, { telegram_chat_id: null, telegram_codigo: null });
        return Response.json({ ok: true });
      }
      default:
        return Response.json({ erro: "Ação desconhecida." }, { status: 400 });
    }
  } catch (e) {
    return erroInterno(e);
  }
}
