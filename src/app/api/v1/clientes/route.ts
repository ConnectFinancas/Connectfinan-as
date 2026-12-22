import { NextRequest, NextResponse } from "next/server";
import { autorizadoExterno, respostaNaoAutorizado } from "@/lib/api/externalAuth";
import { clients } from "@/lib/data/clients";

// GET /api/v1/clientes — lista os clientes cadastrados no painel (cadastro, não lançamentos).
export async function GET(request: NextRequest) {
  if (!autorizadoExterno(request)) return respostaNaoAutorizado();

  const dados = clients
    .filter((c) => c.tipo !== "tarefas" && c.tipo !== "marketplaces")
    .map((c) => ({
      slug: c.slug,
      nome: c.name,
      razaoSocial: c.legalName,
      cnpj: c.cnpj,
      segmento: c.segment,
      status: c.status,
      responsavel: c.responsible,
      regimeTributario: c.regime,
    }));

  return NextResponse.json({ clientes: dados });
}
