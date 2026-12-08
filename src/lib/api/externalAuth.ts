import { NextRequest, NextResponse } from "next/server";

// Autenticação da API externa (somente leitura) — um sistema de fora manda
// "Authorization: Bearer <EXTERNAL_API_KEY>" em cada chamada. Chave única e fixa (igual ao
// CRON_SECRET já usado na integração com o IXC), guardada só nas variáveis de ambiente do
// servidor (Vercel) — nunca commitada neste repositório.
export function autorizadoExterno(request: NextRequest): boolean {
  const chaveEsperada = process.env.EXTERNAL_API_KEY;
  if (!chaveEsperada) return false;
  const auth = request.headers.get("authorization");
  return auth === `Bearer ${chaveEsperada}`;
}

export function respostaNaoAutorizado() {
  return NextResponse.json({ erro: "Não autorizado. Envie o header Authorization: Bearer <chave>." }, { status: 401 });
}
