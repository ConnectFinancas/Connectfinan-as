"use client";

import { useMemo, useRef, useState } from "react";
import { Download, X } from "lucide-react";
import { useFinance } from "@/lib/store/FinanceContext";
import { formatCurrencyPrecise } from "@/lib/format";
import { parseISO, toISO, HOJE } from "@/lib/today";
import { Payable } from "@/lib/types";

export function ListagemPagamentosModal({ ids, onClose }: { ids: string[]; onClose: () => void }) {
  const finance = useFinance();
  const [destacados, setDestacados] = useState<string[]>([]);
  const [imagem, setImagem] = useState<string | null>(null);
  const [gerando, setGerando] = useState(false);
  const previewRef = useRef<HTMLDivElement>(null);

  const itens = useMemo(() => {
    const porId = new Map(finance.payables.map((p) => [p.id, p] as const));
    return ids
      .map((id) => porId.get(id))
      .filter((p): p is Payable => !!p)
      .sort((a, b) => a.vencimento.localeCompare(b.vencimento));
  }, [finance.payables, ids]);

  const total = itens.reduce((acc, p) => acc + p.valor, 0);

  function toggleDestaque(id: string) {
    setDestacados((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));
  }

  async function handleGerar() {
    if (!previewRef.current) return;
    setGerando(true);
    try {
      const { default: html2canvas } = await import("html2canvas");
      const canvas = await html2canvas(previewRef.current, { scale: 2, backgroundColor: "#ffffff" });
      setImagem(canvas.toDataURL("image/png"));
    } finally {
      setGerando(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
      <div className="card flex max-h-[90vh] w-full max-w-2xl flex-col p-6" onClick={(e) => e.stopPropagation()}>
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-base font-semibold text-brand-900">Listagem para pagamentos</h2>
          <button onClick={onClose} className="text-faint hover:text-brand-900 transition-colors">
            <X size={18} />
          </button>
        </div>

        {!imagem ? (
          <>
            <p className="mb-3 text-xs text-faint">
              {itens.length} lançamento{itens.length > 1 ? "s" : ""} selecionado{itens.length > 1 ? "s" : ""} — clique em uma linha
              pra destacar em amarelo, se quiser. Depois gere a imagem pra compartilhar.
            </p>
            <div className="overflow-y-auto">
              <div ref={previewRef} style={{ fontFamily: "Arial, Helvetica, sans-serif" }}>
                <table style={{ width: "100%", borderCollapse: "collapse" }}>
                  <thead>
                    <tr>
                      <th
                        colSpan={3}
                        style={{
                          background: "#000",
                          color: "#d4af37",
                          fontWeight: 700,
                          fontSize: 14,
                          padding: "8px 10px",
                          textAlign: "center",
                          border: "1px solid #000",
                        }}
                      >
                        CONTAS A PAGAR {finance.client.name.toUpperCase()} TOTAL
                      </th>
                    </tr>
                    <tr>
                      <th style={{ background: "#000", color: "#d4af37", fontWeight: 700, fontSize: 12, padding: "6px 10px", textAlign: "left", border: "1px solid #000" }}>
                        DESCRIÇÃO
                      </th>
                      <th style={{ background: "#000", color: "#d4af37", fontWeight: 700, fontSize: 12, padding: "6px 10px", textAlign: "right", border: "1px solid #000", width: 120 }}>
                        VALOR
                      </th>
                      <th style={{ background: "#000", color: "#d4af37", fontWeight: 700, fontSize: 12, padding: "6px 10px", textAlign: "center", border: "1px solid #000", width: 60 }}>
                        VENCI
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {itens.map((p) => {
                      const destacado = destacados.includes(p.id);
                      return (
                        <tr
                          key={p.id}
                          onClick={() => toggleDestaque(p.id)}
                          style={{ background: destacado ? "#ffff00" : "#fff", cursor: "pointer" }}
                        >
                          <td style={{ padding: "6px 10px", fontSize: 12, border: "1px solid #999", color: "#000" }}>{p.favorecido !== p.descricao ? `${p.favorecido} - ${p.descricao}` : p.descricao}</td>
                          <td style={{ padding: "6px 10px", fontSize: 12, textAlign: "right", border: "1px solid #999", color: "#000", whiteSpace: "nowrap" }}>
                            {formatCurrencyPrecise(p.valor)}
                          </td>
                          <td style={{ padding: "6px 10px", fontSize: 12, textAlign: "center", border: "1px solid #999", color: "#000" }}>
                            {parseISO(p.vencimento).getDate()}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                  <tfoot>
                    <tr>
                      <td style={{ padding: "8px 10px", fontSize: 14, fontWeight: 700, textAlign: "right", border: "1px solid #999", color: "#000" }}>TOTAL</td>
                      <td style={{ padding: "8px 10px", fontSize: 14, fontWeight: 700, textAlign: "right", border: "1px solid #999", color: "#000", whiteSpace: "nowrap" }}>
                        {formatCurrencyPrecise(total)}
                      </td>
                      <td style={{ border: "1px solid #999" }} />
                    </tr>
                  </tfoot>
                </table>
              </div>
            </div>
            <button
              onClick={handleGerar}
              disabled={gerando || itens.length === 0}
              className="mt-4 rounded-lg bg-client-accent px-4 py-2.5 text-sm font-semibold text-white hover:bg-client-accent-dark transition-colors disabled:opacity-50"
            >
              {gerando ? "Gerando..." : "Gerar imagem"}
            </button>
          </>
        ) : (
          <>
            <div className="overflow-y-auto rounded-lg border border-border-subtle">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={imagem} alt="Listagem para pagamentos" className="w-full" />
            </div>
            <div className="mt-4 flex gap-2">
              <a
                href={imagem}
                download={`listagem-pagamentos-${finance.client.slug}-${toISO(HOJE)}.png`}
                className="flex items-center gap-1.5 rounded-lg bg-client-accent px-4 py-2.5 text-sm font-semibold text-white hover:bg-client-accent-dark transition-colors"
              >
                <Download size={14} />
                Baixar imagem
              </a>
              <button
                onClick={() => setImagem(null)}
                className="rounded-lg border border-border-subtle px-4 py-2.5 text-sm font-medium text-muted hover:bg-surface-muted transition-colors"
              >
                Voltar e ajustar
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
