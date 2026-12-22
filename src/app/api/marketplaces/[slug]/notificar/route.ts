import type { NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { erroInterno, naoAutorizado, podeAcessarCliente } from "@/lib/marketplaces/acesso";
import { notificarVendasNovas } from "@/lib/marketplaces/notificar";
import { VendaRow, vendaDaRow } from "@/lib/marketplaces/tipos";

export const maxDuration = 60;

// POST /api/marketplaces/<slug>/notificar  { ids: string[] }
// Chamado pela tela no fim de uma importação, com os ids das vendas que eram novas: avisa no
// Telegram (uma mensagem por venda até 10; acima disso, um resumo).
export async function POST(request: NextRequest, ctx: RouteContext<"/api/marketplaces/[slug]/notificar">) {
  try {
    const { slug } = await ctx.params;
    if (!(await podeAcessarCliente(slug))) return naoAutorizado();
    const { ids } = (await request.json()) as { ids?: string[] };
    const lista = (Array.isArray(ids) ? ids : []).filter((id) => typeof id === "string" && id.startsWith(`${slug}|`)).slice(0, 20000);
    if (lista.length === 0) return Response.json({ resultado: "Nenhuma venda nova." });

    const admin = createAdminClient();
    const rows: VendaRow[] = [];
    for (let i = 0; i < lista.length; i += 200) {
      const { data, error } = await admin.from("mkt_vendas").select("*").eq("client_slug", slug).in("id", lista.slice(i, i + 200));
      if (error) throw new Error(error.message);
      rows.push(...((data ?? []) as VendaRow[]));
    }
    const resultado = await notificarVendasNovas(slug, rows.map(vendaDaRow));
    return Response.json({ resultado });
  } catch (e) {
    return erroInterno(e);
  }
}
