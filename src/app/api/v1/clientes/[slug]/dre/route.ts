import { NextRequest, NextResponse } from "next/server";
import { autorizadoExterno, respostaNaoAutorizado } from "@/lib/api/externalAuth";
import { obterResumoCliente } from "@/lib/api/clienteSummary";

// GET /api/v1/clientes/{slug}/dre — DRE já calculado, mês a mês.
// Cada linha vem com "values" = 12 posições (índice 0 = Janeiro ... 11 = Dezembro) e "acumulado"
// = total do ano. Linhas com "children" são seções que agrupam outras linhas de destaque.
export async function GET(request: NextRequest, { params }: { params: Promise<{ slug: string }> }) {
  if (!autorizadoExterno(request)) return respostaNaoAutorizado();

  const { slug } = await params;
  const resumo = obterResumoCliente(slug);
  if (!resumo) return NextResponse.json({ erro: `Cliente "${slug}" não encontrado.` }, { status: 404 });

  return NextResponse.json({
    cliente: slug,
    meses: ["Jan", "Fev", "Mar", "Abr", "Mai", "Jun", "Jul", "Ago", "Set", "Out", "Nov", "Dez"],
    dre: resumo.summary.dreGrid,
  });
}
