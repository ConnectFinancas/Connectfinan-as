import type { NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { erroInterno, naoAutorizado, podeAcessarCliente } from "@/lib/marketplaces/acesso";
import { CONFIG_PADRAO, ConfigMarketplace } from "@/lib/marketplaces/tipos";

// GET /api/marketplaces/<slug>/config → { config }   (padrão se o cliente ainda não salvou nada)
// PUT /api/marketplaces/<slug>/config  { config }    → salva imposto e limites dos alertas
export async function GET(_request: NextRequest, ctx: RouteContext<"/api/marketplaces/[slug]/config">) {
  try {
    const { slug } = await ctx.params;
    if (!(await podeAcessarCliente(slug))) return naoAutorizado();
    const { data, error } = await createAdminClient().from("mkt_config").select("*").eq("client_slug", slug).maybeSingle();
    if (error) throw new Error(error.message);
    const config: ConfigMarketplace = data
      ? {
          impostoPct: Number(data.imposto_pct),
          alertaDescontoPct: Number(data.alerta_desconto_pct),
          alertaFretePct: Number(data.alerta_frete_pct),
        }
      : CONFIG_PADRAO;
    return Response.json({ config });
  } catch (e) {
    return erroInterno(e);
  }
}

export async function PUT(request: NextRequest, ctx: RouteContext<"/api/marketplaces/[slug]/config">) {
  try {
    const { slug } = await ctx.params;
    if (!(await podeAcessarCliente(slug))) return naoAutorizado();
    const { config } = (await request.json()) as { config?: Partial<ConfigMarketplace> };
    const pct = (v: unknown, padrao: number) => {
      const n = Number(v);
      return Number.isFinite(n) && n >= 0 && n <= 100 ? n : padrao;
    };
    const linha = {
      client_slug: slug,
      imposto_pct: pct(config?.impostoPct, CONFIG_PADRAO.impostoPct),
      alerta_desconto_pct: pct(config?.alertaDescontoPct, CONFIG_PADRAO.alertaDescontoPct),
      alerta_frete_pct: pct(config?.alertaFretePct, CONFIG_PADRAO.alertaFretePct),
      atualizado_em: new Date().toISOString(),
    };
    const { error } = await createAdminClient().from("mkt_config").upsert(linha, { onConflict: "client_slug" });
    if (error) throw new Error(error.message);
    return Response.json({ ok: true });
  } catch (e) {
    return erroInterno(e);
  }
}
