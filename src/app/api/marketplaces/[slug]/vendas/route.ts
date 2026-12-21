import type { NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { erroInterno, naoAutorizado, podeAcessarCliente } from "@/lib/marketplaces/acesso";
import { VendaRow } from "@/lib/marketplaces/tipos";

export const maxDuration = 60;

const PAGINA = 1000; // limite de linhas por consulta do Supabase
const LOTE_GRAVACAO = 500;
const MAX_POR_ENVIO = 5000;
const DATA = /^\d{4}-\d{2}-\d{2}$/;

// GET /api/marketplaces/<slug>/vendas?de=AAAA-MM-DD&ate=AAAA-MM-DD
// Devolve todas as vendas do período (pagina por baixo dos panos, o Supabase entrega 1000 por vez).
export async function GET(request: NextRequest, ctx: RouteContext<"/api/marketplaces/[slug]/vendas">) {
  try {
    const { slug } = await ctx.params;
    if (!(await podeAcessarCliente(slug))) return naoAutorizado();
    const de = request.nextUrl.searchParams.get("de") ?? "";
    const ate = request.nextUrl.searchParams.get("ate") ?? "";
    if (!DATA.test(de) || !DATA.test(ate)) return Response.json({ erro: "Informe de= e ate= no formato AAAA-MM-DD." }, { status: 400 });

    const admin = createAdminClient();
    const vendas: VendaRow[] = [];
    for (let desde = 0; ; desde += PAGINA) {
      const { data, error } = await admin
        .from("mkt_vendas")
        .select("*")
        .eq("client_slug", slug)
        .gte("data", de)
        .lte("data", ate)
        .order("data", { ascending: false })
        .order("id")
        .range(desde, desde + PAGINA - 1);
      if (error) throw new Error(error.message);
      vendas.push(...(data as VendaRow[]));
      if (!data || data.length < PAGINA) break;
    }
    return Response.json({ vendas });
  } catch (e) {
    return erroInterno(e);
  }
}

// POST /api/marketplaces/<slug>/vendas  { vendas: VendaRow[] }
// Grava (ou atualiza, pelo id) as vendas lidas de uma planilha. A tela manda em lotes.
export async function POST(request: NextRequest, ctx: RouteContext<"/api/marketplaces/[slug]/vendas">) {
  try {
    const { slug } = await ctx.params;
    if (!(await podeAcessarCliente(slug))) return naoAutorizado();
    const corpo = (await request.json()) as { vendas?: VendaRow[] };
    const vendas = Array.isArray(corpo.vendas) ? corpo.vendas : [];
    if (vendas.length === 0) return Response.json({ gravadas: 0 });
    if (vendas.length > MAX_POR_ENVIO) return Response.json({ erro: `Mande no máximo ${MAX_POR_ENVIO} vendas por vez.` }, { status: 400 });

    const linhas = vendas.map((v) => ({ ...v, client_slug: slug, importado_em: new Date().toISOString() }));
    const invalida = linhas.find((v) => !v.id?.startsWith(`${slug}|`) || !DATA.test(v.data) || !v.pedido);
    if (invalida) return Response.json({ erro: `Venda inválida: ${invalida.id ?? "(sem id)"}` }, { status: 400 });

    const admin = createAdminClient();
    for (let i = 0; i < linhas.length; i += LOTE_GRAVACAO) {
      const { error } = await admin.from("mkt_vendas").upsert(linhas.slice(i, i + LOTE_GRAVACAO), { onConflict: "id" });
      if (error) throw new Error(error.message);
    }
    return Response.json({ gravadas: linhas.length });
  } catch (e) {
    return erroInterno(e);
  }
}
