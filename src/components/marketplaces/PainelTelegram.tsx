"use client";

import { useCallback, useEffect, useState } from "react";
import { BellRing, Check, Copy, Loader2, Send } from "lucide-react";

type Estado = {
  configurado: boolean;
  bot?: string | null;
  vinculado?: boolean;
  codigo?: string | null;
  notificarVendas?: boolean;
  resumoDiario?: boolean;
};

// Liga o Telegram de um cliente: gera um código, a pessoa manda o código pro bot, e a tela
// confirma. Depois disso, cada venda nova chega no celular com o lucro, e todo dia de manhã chega
// o resumo do dia anterior.
export function PainelTelegram({ clientSlug }: { clientSlug: string }) {
  const [estado, setEstado] = useState<Estado | null>(null);
  const [ocupado, setOcupado] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [copiado, setCopiado] = useState(false);

  const carregar = useCallback(async () => {
    const r = await fetch(`/api/marketplaces/${clientSlug}/telegram`, { cache: "no-store" });
    setEstado(r.ok ? await r.json() : { configurado: false });
  }, [clientSlug]);

  useEffect(() => {
    carregar();
  }, [carregar]);

  async function acao(acao: string, extra: Record<string, unknown> = {}, sucesso?: string) {
    setOcupado(acao);
    setMsg(null);
    try {
      const r = await fetch(`/api/marketplaces/${clientSlug}/telegram`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ acao, ...extra }),
      });
      const j = await r.json().catch(() => null);
      if (!r.ok) throw new Error(j?.erro ?? "Não deu certo.");
      if (sucesso) setMsg(sucesso);
      await carregar();
    } catch (e) {
      setMsg(e instanceof Error ? e.message : "Não deu certo.");
    } finally {
      setOcupado(null);
    }
  }

  const botao = "inline-flex items-center gap-2 rounded-lg border border-border-subtle px-3 py-2 text-sm text-brand-900 hover:bg-surface-muted disabled:opacity-50";
  const girando = (a: string) => (ocupado === a ? <Loader2 size={14} className="animate-spin" /> : null);

  return (
    <div className="card p-5">
      <p className="flex items-center gap-2 text-sm font-semibold text-brand-900">
        <BellRing size={15} /> Notificações no celular (Telegram)
      </p>

      {!estado && <Loader2 size={16} className="mt-3 animate-spin text-faint" />}

      {estado && !estado.configurado && (
        <p className="mt-2 text-xs text-muted">
          O bot do Telegram ainda não foi configurado no servidor. Falta criar o bot no @BotFather e colocar o token na variável de
          ambiente <code>TELEGRAM_BOT_TOKEN</code> da Vercel.
        </p>
      )}

      {estado?.configurado && !estado.vinculado && (
        <div className="mt-2 space-y-3 text-xs text-muted">
          <p>Receba cada venda nova com o lucro e, toda manhã, o resumo do dia anterior.</p>
          {!estado.codigo ? (
            <button type="button" className={botao} disabled={!!ocupado} onClick={() => acao("gerar-codigo")}>
              {girando("gerar-codigo")} Conectar meu Telegram
            </button>
          ) : (
            <ol className="list-decimal space-y-2 pl-4">
              <li>
                Abra o bot{" "}
                {estado.bot ? (
                  <a href={`https://t.me/${estado.bot}`} target="_blank" rel="noreferrer" className="font-medium text-client-accent underline">
                    @{estado.bot}
                  </a>
                ) : (
                  "da empresa"
                )}{" "}
                no Telegram e toque em <b>Iniciar</b>.
              </li>
              <li>
                Mande para ele este código:{" "}
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard?.writeText(estado.codigo ?? "");
                    setCopiado(true);
                    setTimeout(() => setCopiado(false), 1500);
                  }}
                  className="inline-flex items-center gap-1 rounded bg-surface-muted px-2 py-0.5 font-mono text-sm text-brand-900"
                >
                  {estado.codigo} {copiado ? <Check size={12} /> : <Copy size={12} />}
                </button>
              </li>
              <li>
                Volte aqui e clique em{" "}
                <button type="button" className={botao} disabled={!!ocupado} onClick={() => acao("verificar", {}, "Telegram conectado! Mandei uma mensagem de confirmação.")}>
                  {girando("verificar")} Já mandei o código
                </button>
              </li>
            </ol>
          )}
        </div>
      )}

      {estado?.configurado && estado.vinculado && (
        <div className="mt-2 space-y-3 text-xs text-muted">
          <p className="flex items-center gap-1.5 text-emerald-700">
            <Check size={14} /> Telegram conectado.
          </p>
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={estado.notificarVendas ?? true}
              disabled={!!ocupado}
              onChange={(e) => acao("preferencias", { notificarVendas: e.target.checked })}
            />
            Avisar cada venda nova, com o lucro (acima de 10 vendas de uma vez, chega um resumo)
          </label>
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={estado.resumoDiario ?? true}
              disabled={!!ocupado}
              onChange={(e) => acao("preferencias", { resumoDiario: e.target.checked })}
            />
            Resumo do dia anterior, toda manhã
          </label>
          <div className="flex flex-wrap gap-2">
            <button type="button" className={botao} disabled={!!ocupado} onClick={() => acao("testar", {}, "Mensagem de teste enviada.")}>
              {girando("testar") ?? <Send size={14} />} Mandar teste
            </button>
            <button type="button" className={botao} disabled={!!ocupado} onClick={() => acao("resumo-ontem", {}, "Resumo de ontem enviado.")}>
              {girando("resumo-ontem")} Mandar resumo de ontem agora
            </button>
            <button type="button" className={botao} disabled={!!ocupado} onClick={() => acao("desvincular", {}, "Telegram desconectado.")}>
              {girando("desvincular")} Desconectar
            </button>
          </div>
        </div>
      )}

      {msg && <p className="mt-2 text-xs text-muted">{msg}</p>}
    </div>
  );
}
