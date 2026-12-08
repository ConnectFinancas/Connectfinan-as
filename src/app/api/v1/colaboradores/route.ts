import { NextRequest, NextResponse } from "next/server";
import { autorizadoExterno, respostaNaoAutorizado } from "@/lib/api/externalAuth";
import { createAdminClient } from "@/lib/supabase/admin";

// GET /api/v1/colaboradores — quem tem login no sistema, o papel de cada um (admin/colaborador/
// cliente) e quais clientes cada colaborador enxerga. Nunca inclui senha (o Supabase não expõe
// isso nem pra Admin API).
export async function GET(request: NextRequest) {
  if (!autorizadoExterno(request)) return respostaNaoAutorizado();

  let admin;
  try {
    admin = createAdminClient();
  } catch {
    return NextResponse.json({ erro: "SUPABASE_SERVICE_ROLE_KEY não configurada no servidor." }, { status: 500 });
  }

  const [{ data: profiles, error: erroProfiles }, { data: permissoes, error: erroPermissoes }] = await Promise.all([
    admin.from("profiles").select("id, nome, email, role, client_slug, created_at").order("created_at", { ascending: true }),
    admin.from("colaborador_clientes").select("colaborador_id, client_slug"),
  ]);

  if (erroProfiles || erroPermissoes) {
    return NextResponse.json({ erro: (erroProfiles ?? erroPermissoes)?.message }, { status: 500 });
  }

  const clientesPorColaborador: Record<string, string[]> = {};
  for (const p of permissoes ?? []) {
    (clientesPorColaborador[p.colaborador_id] ??= []).push(p.client_slug);
  }

  const dados = (profiles ?? []).map((p) => ({
    id: p.id,
    nome: p.nome,
    email: p.email,
    papel: p.role,
    clienteVinculado: p.client_slug,
    clientesVisiveis: clientesPorColaborador[p.id] ?? [],
    criadoEm: p.created_at,
  }));

  return NextResponse.json({ colaboradores: dados });
}
