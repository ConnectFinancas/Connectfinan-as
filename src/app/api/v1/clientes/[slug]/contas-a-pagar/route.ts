import { NextRequest, NextResponse } from "next/server";
import { autorizadoExterno, respostaNaoAutorizado } from "@/lib/api/externalAuth";
import { getFinanceData } from "@/lib/data/financeRegistry";

// GET /api/v1/clientes/{slug}/contas-a-pagar?mes=YYYY-MM&status=pago|pendente|atrasado|agendado
// Retorna os lançamentos de Contas a Pagar commitados neste repositório (não inclui lançamentos
// feitos só pela tela e ainda não enviados pra cá — ver aviso no README da API).
export async function GET(request: NextRequest, { params }: { params: Promise<{ slug: string }> }) {
  if (!autorizadoExterno(request)) return respostaNaoAutorizado();

  const { slug } = await params;
  const seed = getFinanceData(slug);
  if (!seed) return NextResponse.json({ erro: `Cliente "${slug}" não encontrado.` }, { status: 404 });

  const { searchParams } = new URL(request.url);
  const mes = searchParams.get("mes");
  const status = searchParams.get("status");

  let lancamentos = seed.seedPayables;
  if (mes) lancamentos = lancamentos.filter((p) => p.vencimento.slice(0, 7) === mes);
  if (status) lancamentos = lancamentos.filter((p) => p.status === status);

  return NextResponse.json({ cliente: slug, total: lancamentos.length, contasAPagar: lancamentos });
}
