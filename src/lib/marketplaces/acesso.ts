import { createClient as createServerClient } from "@/lib/supabase/server";
import { getClient, temAbaMarketplaces } from "@/lib/data/clients";

// Quem pode ler/gravar os dados de Marketplaces de um cliente — mesmo critério do proxy.ts:
// admin vê tudo; colaborador só os clientes liberados em colaborador_clientes; login de cliente só
// o próprio painel. As rotas gravam com a service role key, então essa checagem é a porta.
export async function podeAcessarCliente(slug: string): Promise<boolean> {
  if (!temAbaMarketplaces(getClient(slug))) return false;
  const supabase = await createServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return false;
  const { data: perfil } = await supabase.from("profiles").select("role, client_slug").eq("id", user.id).single();
  if (!perfil) return false;
  if (perfil.role === "admin") return true;
  if (perfil.role === "cliente") return perfil.client_slug === slug;
  const { data: permissao } = await supabase
    .from("colaborador_clientes")
    .select("client_slug")
    .eq("colaborador_id", user.id)
    .eq("client_slug", slug)
    .maybeSingle();
  return Boolean(permissao);
}

export function naoAutorizado() {
  return Response.json({ erro: "Não autorizado." }, { status: 401 });
}

export function erroInterno(e: unknown) {
  return Response.json({ erro: e instanceof Error ? e.message : "Erro desconhecido." }, { status: 500 });
}
