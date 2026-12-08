import { NextRequest, NextResponse } from "next/server";
import { autorizadoExterno, respostaNaoAutorizado } from "@/lib/api/externalAuth";
import { getFinanceData } from "@/lib/data/financeRegistry";

// GET /api/v1/clientes/{slug}/contas-a-receber?mes=YYYY-MM&status=recebido|pendente|atrasado
export async function GET(request: NextRequest, { params }: { params: Promise<{ slug: string }> }) {
  if (!autorizadoExterno(request)) return respostaNaoAutorizado();

  const { slug } = await params;
  const seed = getFinanceData(slug);
  if (!seed) return NextResponse.json({ erro: `Cliente "${slug}" não encontrado.` }, { status: 404 });

  const { searchParams } = new URL(request.url);
  const mes = searchParams.get("mes");
  const status = searchParams.get("status");

  let lancamentos = seed.seedReceivables;
  if (mes) lancamentos = lancamentos.filter((r) => r.vencimento.slice(0, 7) === mes);
  if (status) lancamentos = lancamentos.filter((r) => r.status === status);

  return NextResponse.json({ cliente: slug, total: lancamentos.length, contasAReceber: lancamentos });
}
