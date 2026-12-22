"use client";

import { useRef, useState } from "react";
import { CheckCircle2, FileUp, Loader2, AlertTriangle } from "lucide-react";
import { importarTabela } from "@/lib/marketplaces/importar";
import { rowDaVenda } from "@/lib/marketplaces/tipos";
import { lerArquivo } from "./lerArquivo";

const LOTE = 2000;

type Estado =
  | { fase: "parado" }
  | { fase: "lendo" }
  | { fase: "enviando"; enviadas: number; total: number }
  | { fase: "ok"; total: number; novas: number; ignoradas: number; avisos: string[]; periodo: string; notificacao: string | null }
  | { fase: "erro"; mensagem: string };

export function ImportarVendas({ clientSlug, onImportado }: { clientSlug: string; onImportado: () => void }) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [estado, setEstado] = useState<Estado>({ fase: "parado" });

  async function importar(file: File) {
    try {
      setEstado({ fase: "lendo" });
      const linhas = await lerArquivo(file);
      const r = importarTabela(linhas, clientSlug);
      if (r.vendas.length === 0) throw new Error("Nenhuma venda encontrada no arquivo.");
      const rows = r.vendas.map(rowDaVenda);
      const novasIds: string[] = [];
      for (let i = 0; i < rows.length; i += LOTE) {
        setEstado({ fase: "enviando", enviadas: i, total: rows.length });
        const resp = await fetch(`/api/marketplaces/${clientSlug}/vendas`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ vendas: rows.slice(i, i + LOTE) }),
        });
        if (!resp.ok) {
          const j = await resp.json().catch(() => null);
          throw new Error(j?.erro ?? `Falha ao gravar (HTTP ${resp.status}).`);
        }
        const j = (await resp.json()) as { novasIds?: string[] };
        novasIds.push(...(j.novasIds ?? []));
      }
      // Avisa no Telegram só das vendas que ainda não existiam (se o Telegram estiver ligado).
      let notificacao: string | null = null;
      if (novasIds.length > 0) {
        const rn = await fetch(`/api/marketplaces/${clientSlug}/notificar`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ ids: novasIds }),
        }).catch(() => null);
        notificacao = rn?.ok ? ((await rn.json()) as { resultado: string }).resultado : null;
      }
      const datas = r.vendas.map((v) => v.data).sort();
      const fmt = (d: string) => d.split("-").reverse().join("/");
      setEstado({
        fase: "ok",
        total: r.vendas.length,
        novas: novasIds.length,
        notificacao,
        ignoradas: r.ignoradas,
        avisos: r.avisos,
        periodo: `${fmt(datas[0])} a ${fmt(datas[datas.length - 1])}`,
      });
      onImportado();
    } catch (e) {
      setEstado({ fase: "erro", mensagem: e instanceof Error ? e.message : "Erro ao importar." });
    } finally {
      if (inputRef.current) inputRef.current.value = "";
    }
  }

  const ocupado = estado.fase === "lendo" || estado.fase === "enviando";

  return (
    <div className="card p-5">
      <p className="text-sm font-semibold text-brand-900">Importar vendas</p>
      <p className="mt-1 text-xs text-faint">
        Exportação de pedidos do Seller Center do TikTok, ou a exportação do Resumo financeiro por venda (.csv ou .xlsx). Importar de
        novo o mesmo período atualiza as vendas, sem duplicar.
      </p>
      <input
        ref={inputRef}
        type="file"
        accept=".csv,.xlsx,.txt"
        className="hidden"
        onChange={(e) => e.target.files?.[0] && importar(e.target.files[0])}
      />
      <button
        type="button"
        disabled={ocupado}
        onClick={() => inputRef.current?.click()}
        className="mt-3 inline-flex items-center gap-2 rounded-lg bg-client-accent px-3.5 py-2 text-sm font-medium text-white hover:opacity-90 disabled:opacity-50"
      >
        {ocupado ? <Loader2 size={15} className="animate-spin" /> : <FileUp size={15} />}
        {estado.fase === "lendo" ? "Lendo arquivo…" : estado.fase === "enviando" ? `Gravando ${estado.enviadas} de ${estado.total}…` : "Escolher arquivo"}
      </button>

      {estado.fase === "ok" && (
        <div className="mt-3 rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs text-emerald-800 dark:text-emerald-300">
          <p className="flex items-center gap-1.5 font-medium">
            <CheckCircle2 size={14} /> {estado.total.toLocaleString("pt-BR")} vendas importadas ({estado.periodo}) ·{" "}
            {estado.novas.toLocaleString("pt-BR")} novas
            {estado.ignoradas > 0 && ` · ${estado.ignoradas} linha(s) ignoradas`}
          </p>
          {estado.notificacao && <p className="mt-1">Telegram: {estado.notificacao}</p>}
          {estado.avisos.map((a) => (
            <p key={a} className="mt-1">
              {a}
            </p>
          ))}
        </div>
      )}
      {estado.fase === "erro" && (
        <p className="mt-3 flex items-start gap-1.5 rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-xs text-red-700 dark:text-red-300">
          <AlertTriangle size={14} className="mt-px shrink-0" /> {estado.mensagem}
        </p>
      )}
    </div>
  );
}
