import type { NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { erroInterno, naoAutorizado, podeAcessarCliente } from "@/lib/marketplaces/acesso";

// GET  /api/marketplaces/<slug>/custos            → { custos: [{ sku, custo }] }
// POST /api/marketplaces/<slug>/custos  { custos: [{ sku, custo }] } → grava/atualiza por SKU
export async function GET(_request: NextRequest, ctx: RouteContext<"/api/marketplaces/[slug]/custos">) {
  try {
    const { slug } = await ctx.params;
    if (!(await podeAcessarCliente(slug))) return naoAutorizado();
    const admin = createAdminClient();
    const custos: { sku: string; custo: number }[] = [];
    for (let desde = 0; ; desde += 1000) {
      const { data, error } = await admin
        .from("mkt_custos_sku")
        .select("sku, custo")
        .eq("client_slug", slug)
        .order("sku")
        .range(desde, desde + 999);
      if (error) throw new Error(error.message);
      custos.push(...(data ?? []).map((c) => ({ sku: c.sku as string, custo: Number(c.custo) })));
      if (!data || data.length < 1000) break;
    }
    return Response.json({ custos });
  } catch (e) {
    return erroInterno(e);
  }
}

export async function POST(request: NextRequest, ctx: RouteContext<"/api/marketplaces/[slug]/custos">) {
  try {
    const { slug } = await ctx.params;
    if (!(await podeAcessarCliente(slug))) return naoAutorizado();
    const corpo = (await request.json()) as { custos?: { sku: string; custo: number }[] };
    const custos = (corpo.custos ?? [])
      .map((c) => ({ sku: String(c.sku ?? "").trim().toUpperCase(), custo: Number(c.custo) }))
      .filter((c) => c.sku && Number.isFinite(c.custo) && c.custo >= 0);
    if (custos.length === 0) return Response.json({ gravados: 0 });
    const admin = createAdminClient();
    const agora = new Date().toISOString();
    for (let i = 0; i < custos.length; i += 500) {
      const lote = custos.slice(i, i + 500).map((c) => ({ ...c, client_slug: slug, atualizado_em: agora }));
      const { error } = await admin.from("mkt_custos_sku").upsert(lote, { onConflict: "client_slug,sku" });
      if (error) throw new Error(error.message);
    }
    return Response.json({ gravados: custos.length });
  } catch (e) {
    return erroInterno(e);
  }
}
