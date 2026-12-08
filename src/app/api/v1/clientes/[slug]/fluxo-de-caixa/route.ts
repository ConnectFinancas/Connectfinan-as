import { NextRequest, NextResponse } from "next/server";
import { autorizadoExterno, respostaNaoAutorizado } from "@/lib/api/externalAuth";
import { obterResumoCliente } from "@/lib/api/clienteSummary";

// GET /api/v1/clientes/{slug}/fluxo-de-caixa — KPIs de caixa (saldo inicial/final, recebimentos,
// pagamentos, geração de caixa) do mês mais recente com movimento, mesmo cálculo da tela.
export async function GET(request: NextRequest, { params }: { params: Promise<{ slug: string }> }) {
  if (!autorizadoExterno(request)) return respostaNaoAutorizado();

  const { slug } = await params;
  const resumo = obterResumoCliente(slug);
  if (!resumo) return NextResponse.json({ erro: `Cliente "${slug}" não encontrado.` }, { status: 404 });

  return NextResponse.json({ cliente: slug, fluxoDeCaixa: resumo.fluxoCaixa });
}
