"use client";
import { useState, useMemo } from "react";
import Link from "next/link";
import { fmt, fmtN } from "@/lib/calc";

const inp = "w-full rounded border border-line bg-paper px-3 py-2 font-mono text-sm text-ink focus:outline-none focus:border-accent focus:shadow-[0_0_0_1px_rgba(var(--accent-c),0.2)] transition-all";
const lbl = "block font-mono text-xs uppercase tracking-wide text-ink-muted mb-1";

export default function HonorariosAutomotorPage() {
  const [valor, setValor] = useState("");
  const [pctH, setPctH] = useState("");
  const [conIVA, setConIVA] = useState(true);

  const r = useMemo(() => {
    const v = parseFloat(valor);
    const pct = (parseFloat(pctH) || 0) / 100;
    if (!v || v <= 0 || !pct) return null;
    const honorario = v * pct;
    const iva = conIVA ? honorario * 0.22 : 0;
    return { honorario, pct, iva, total: honorario + iva };
  }, [valor, pctH, conIVA]);

  return (
    <div className="mx-auto max-w-reading space-y-6">
      <div className="relative pl-4 border-l-2 border-accent">
        <Link href="/calcular" className="font-mono text-xs text-ink-muted hover:text-accent transition-colors">← calculadoras</Link>
        <h1 className="font-mono text-2xl font-bold mt-1" style={{ color: "var(--color-accent)", textShadow: "0 0 12px rgba(var(--accent-c),0.4)" }}>
          Honorarios compraventa automotor
        </h1>
        <p className="font-mono text-xs text-ink-muted mt-0.5">Honorario notarial pactado más IVA</p>
      </div>

      <div className="rounded border border-line bg-surface p-4 space-y-4">
        <p className="font-mono text-xs uppercase tracking-widest" style={{ color: "var(--color-cyan)" }}>// datos</p>
        <div>
          <label htmlFor="honorarios-automotor-1" className={lbl}>Valor del vehículo ($)</label>
          <input id="honorarios-automotor-1" className={inp} type="number" min="0" placeholder="0" value={valor} onChange={e => setValor(e.target.value)} />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="honorarios-automotor-2" className={lbl}>Honorario (% del valor)</label>
            <input id="honorarios-automotor-2" className={inp} type="number" min="0" step="0.1" placeholder="—" value={pctH} onChange={e => setPctH(e.target.value)} />
          </div>
          <div className="flex items-end pb-0.5">
            <label className="flex items-center gap-2 cursor-pointer">
              <input type="checkbox" checked={conIVA} onChange={e => setConIVA(e.target.checked)}
                className="w-4 h-4" style={{ accentColor: "var(--color-accent)" }} />
              <span className="font-mono text-xs text-ink-muted uppercase tracking-wide">Incluir IVA 22%</span>
            </label>
          </div>
        </div>
      </div>

      <div className="rounded border border-line bg-surface p-4 space-y-1">
        <p className="font-mono text-xs uppercase tracking-widest mb-3" style={{ color: "var(--color-cyan)" }}>// honorarios</p>
        {!r ? (
          <p className="font-mono text-xs text-ink-muted">Ingresá el valor del vehículo y el porcentaje de honorario.</p>
        ) : (
          <>
            {[
              ["Tasa aplicada", `${fmtN(r.pct * 100, 2)}% del valor`],
              ["Honorario", fmt(r.honorario)],
              ...(r.iva > 0 ? [["IVA 22%", fmt(r.iva)]] : []),
            ].map(([l, v]) => (
              <div key={l as string} className="flex justify-between items-baseline py-1.5 border-b border-line">
                <span className="font-mono text-xs text-ink-muted">{l as string}</span>
                <span className="font-mono text-sm text-ink">{v as string}</span>
              </div>
            ))}
            <div className="mt-3 flex justify-between items-baseline py-2 rounded px-3" style={{ background: "rgba(var(--accent-c),0.05)", border: "1px solid rgba(var(--accent-c),0.2)" }}>
              <span className="font-mono text-xs" style={{ color: "var(--color-accent)" }}>Total a abonar</span>
              <span className="font-mono text-lg font-bold" style={{ color: "var(--color-accent)" }}>{fmt(r.total)}</span>
            </div>
          </>
        )}
      </div>

      <p className="font-mono text-xs text-ink-muted border-l border-line pl-3">
        No hay en esta app una fuente oficial verificada del arancel notarial para automotores, por eso no se propone un porcentaje: ingresá el que fije el arancel vigente de la Asociación de Escribanos del Uruguay o el pactado. No incluye tributos de la transferencia (impuesto municipal, tasas registrales).
      </p>
    </div>
  );
}
