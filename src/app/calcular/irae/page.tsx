"use client";
import { useState, useMemo } from "react";
import Link from "next/link";
import { fmt, fmtN } from "@/lib/calc";

const inp = "w-full rounded border border-line bg-paper px-3 py-2 font-mono text-sm text-ink focus:outline-none focus:border-accent focus:shadow-[0_0_0_1px_rgba(var(--accent-c),0.2)] transition-all";
const lbl = "block font-mono text-xs uppercase tracking-wide text-ink-muted mb-1";

export default function IraePage() {
  const [ingresos, setIngresos] = useState("");
  const [gastos, setGastos] = useState("");

  const r = useMemo(() => {
    const I = parseFloat(ingresos) || 0;
    const G = parseFloat(gastos) || 0;

    if (!I) return null;

    const rentaNeta = Math.max(0, I - G);
    const iraeSobre25 = rentaNeta * 0.25;


    return { I, G, rentaNeta, iraeSobre25 };
  }, [ingresos, gastos]);

  return (
    <div className="mx-auto max-w-reading space-y-6">
      <div className="relative pl-4 border-l-2 border-accent">
        <Link href="/calcular" className="font-mono text-xs text-ink-muted hover:text-accent transition-colors">← calculadoras</Link>
        <h1 className="font-mono text-2xl font-bold mt-1" style={{ color: "var(--color-accent)", textShadow: "0 0 12px rgba(var(--accent-c),0.4)" }}>
          IRAE
        </h1>
        <p className="font-mono text-xs text-ink-muted mt-0.5">Impuesto a las Rentas de las Actividades Económicas — Título 4 TUFDGI</p>
      </div>

      <div className="rounded border border-line bg-surface p-4 space-y-4">
        <p className="font-mono text-xs uppercase tracking-widest" style={{ color: "var(--color-cyan)" }}>// datos del ejercicio</p>
        <div>
          <label htmlFor="irae-1" className={lbl}>Ingresos gravados del ejercicio ($)</label>
          <input id="irae-1" className={inp} type="number" min="0" placeholder="0" value={ingresos} onChange={e => setIngresos(e.target.value)} />
        </div>
        <div>
          <label htmlFor="irae-2" className={lbl}>Gastos y costos deducibles ($)</label>
          <input id="irae-2" className={inp} type="number" min="0" placeholder="0" value={gastos} onChange={e => setGastos(e.target.value)} />
        </div>
      </div>

      <div className="rounded border border-line bg-surface p-4 space-y-1">
        <p className="font-mono text-xs uppercase tracking-widest mb-3" style={{ color: "var(--color-cyan)" }}>// resultado</p>
        {!r ? (
          <p className="font-mono text-xs text-ink-muted">Ingresá los ingresos gravados.</p>
        ) : (
          <>
            {[
              ["Ingresos gravados", fmt(r.I)],
              ["Gastos deducibles", r.G ? `(${fmt(r.G)})` : "$0"],
              ["Renta neta fiscal", fmt(r.rentaNeta)],
              ["IRAE sobre renta neta (25%)", fmt(r.iraeSobre25)],
            ].filter((x): x is [string, string] => !!x).map(([l, v]) => (
              <div key={l} className="flex justify-between items-baseline py-1.5 border-b border-line last:border-0">
                <span className="font-mono text-xs text-ink-muted">{l}</span>
                <span className="font-mono text-sm text-ink">{v}</span>
              </div>
            ))}


            <div className="flex justify-between items-baseline py-2 mt-1 border-t-2 border-accent">
              <span className="font-mono text-xs uppercase tracking-widest font-bold" style={{ color: "var(--color-accent)" }}>IRAE del ejercicio</span>
              <span className="font-mono text-xl font-bold" style={{ color: "var(--color-accent)", textShadow: "0 0 10px rgba(var(--accent-c),0.3)" }}>{fmt(r.iraeSobre25)}</span>
            </div>
          </>
        )}
      </div>
      <p className="font-mono text-xs text-ink-muted border-l border-line pl-3">
        Título 4 T.O. 2023, art. 23: tasa 25% sobre la renta neta fiscal. Cálculo simplificado: no incluye ajuste por inflación, pérdidas fiscales de ejercicios anteriores ni exoneraciones (Ley de Inversiones, zonas francas, etc.). Pagos mínimos mensuales: art. 116 del Título 4, con franjas según los ingresos del ejercicio anterior expresados en UI; los montos vigentes están en la planilla “Pagos mensuales del IRAE” que publica la DGI cada año.
      </p>
    </div>
  );
}
