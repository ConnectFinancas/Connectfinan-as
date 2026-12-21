"use client";

import { useRef, useState } from "react";
import { Loader2, Save, Upload } from "lucide-react";
import { importarCustos } from "@/lib/marketplaces/importar";
import { ConfigMarketplace } from "@/lib/marketplaces/tipos";
import { lerArquivo } from "./lerArquivo";

// Imposto, limites dos alertas e custos por SKU.
export function PainelAjustes({
  clientSlug,
  config,
  qtdCustos,
  onSalvo,
}: {
  clientSlug: string;
  config: ConfigMarketplace;
  qtdCustos: number;
  onSalvo: () => void;
}) {
  const [rascunho, setRascunho] = useState(config);
  const [salvando, setSalvando] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const [enviandoCustos, setEnviandoCustos] = useState(false);

  async function salvarConfig() {
    setSalvando(true);
    setMsg(null);
    const r = await fetch(`/api/marketplaces/${clientSlug}/config`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ config: rascunho }),
    });
    setSalvando(false);
    setMsg(r.ok ? "Ajustes salvos." : "Não consegui salvar os ajustes.");
    if (r.ok) onSalvo();
  }

  async function enviarCustos(file: File) {
    setEnviandoCustos(true);
    setMsg(null);
    try {
      const custos = importarCustos(await lerArquivo(file));
      if (custos.length === 0) throw new Error("Não achei SKUs com custo no arquivo (colunas SKU e Custo).");
      const r = await fetch(`/api/marketplaces/${clientSlug}/custos`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ custos }),
      });
      if (!r.ok) throw new Error("Não consegui gravar os custos.");
      setMsg(`${custos.length} custos de SKU gravados.`);
      onSalvo();
    } catch (e) {
      setMsg(e instanceof Error ? e.message : "Erro ao ler os custos.");
    } finally {
      setEnviandoCustos(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  }

  const campo = (label: string, chave: keyof ConfigMarketplace, dica: string) => (
    <label className="block">
      <span className="text-[10px] font-medium uppercase tracking-wide text-faint">{label}</span>
      <div className="mt-1 flex items-center gap-2 rounded-lg border border-border-subtle bg-surface-muted px-3 py-2">
        <input
          type="number"
          min={0}
          max={100}
          step={0.1}
          value={rascunho[chave]}
          onChange={(e) => setRascunho({ ...rascunho, [chave]: Number(e.target.value) })}
          className="w-full bg-transparent text-sm text-brand-900 outline-none"
        />
        <span className="text-xs text-faint">%</span>
      </div>
      <span className="mt-1 block text-[11px] text-faint">{dica}</span>
    </label>
  );

  return (
    <div className="card p-5">
      <p className="text-sm font-semibold text-brand-900">Ajustes</p>
      <div className="mt-3 grid gap-3 sm:grid-cols-3">
        {campo("Imposto", "impostoPct", "Usado quando a venda não traz o imposto.")}
        {campo("Alerta de desconto", "alertaDescontoPct", "Avisa quando o desconto da loja passa disso.")}
        {campo("Alerta de frete", "alertaFretePct", "Avisa quando o frete pago pela loja passa disso da venda.")}
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={salvarConfig}
          disabled={salvando}
          className="inline-flex items-center gap-2 rounded-lg border border-border-subtle px-3 py-2 text-sm text-brand-900 hover:bg-surface-muted disabled:opacity-50"
        >
          {salvando ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />} Salvar ajustes
        </button>
        <input ref={inputRef} type="file" accept=".csv,.xlsx" className="hidden" onChange={(e) => e.target.files?.[0] && enviarCustos(e.target.files[0])} />
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          disabled={enviandoCustos}
          title="Planilha com uma coluna SKU e uma coluna Custo (custo de compra por unidade)"
          className="inline-flex items-center gap-2 rounded-lg border border-border-subtle px-3 py-2 text-sm text-brand-900 hover:bg-surface-muted disabled:opacity-50"
        >
          {enviandoCustos ? <Loader2 size={14} className="animate-spin" /> : <Upload size={14} />} Importar custos por SKU
        </button>
        <span className="text-xs text-faint">{qtdCustos.toLocaleString("pt-BR")} SKUs com custo cadastrado</span>
      </div>
      {msg && <p className="mt-2 text-xs text-muted">{msg}</p>}
    </div>
  );
}
