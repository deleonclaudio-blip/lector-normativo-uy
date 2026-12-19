"use client";
import { useState, useMemo } from "react";
import Link from "next/link";
import { fmt, fmtN } from "@/lib/calc";

const inp = "w-full rounded border border-line bg-paper px-3 py-2 font-mono text-sm text-ink focus:outline-none focus:border-accent focus:shadow-[0_0_0_1px_rgba(var(--accent-c),0.2)] transition-all";
const lbl = "block font-mono text-xs uppercase tracking-wide text-ink-muted mb-1";

export default function IraePage() {
  const [ingresos, setIngresos] = useState("");
  const [gastos, setGastos] = useState("");
  const [patrimonio, setPatrimonio] = useState("");
  const [bpc, setBpc] = useState("6864");

  const r = useMemo(() => {
    const I = parseFloat(ingresos) || 0;
    const G = parseFloat(gastos) || 0;
    const P = parseFloat(patrimonio) || 0;
    const bpcN = parseFloat(bpc) || 6864;

    if (!I && !P) return null;

    const rentaNeta = Math.max(0, I - G);
    const iraeSobre25 = rentaNeta * 0.25;

    // IRAE mínimo: ficto patrimonial 0.1% del patrimonio fiscal anual
    const iraeMinimo = P * 0.001;

    // IRAE mínimo alternativo: 100 BPC anuales (referencia)
    const iraeMinBpc = 100 * bpcN;

    const iraeFinal = Math.max(iraeSobre25, iraeMinimo);

    return { I, G, rentaNeta, iraeSobre25, iraeMinimo, iraeMinBpc, iraeFinal, P };
  }, [ingresos, gastos, patrimonio, bpc]);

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
        <div>
          <label htmlFor="irae-3" className={lbl}>Patrimonio fiscal al cierre ($)</label>
          <input id="irae-3" className={inp} type="number" min="0" placeholder="0" value={patrimonio} onChange={e => setPatrimonio(e.target.value)} />
          <p className="font-mono text-xs text-ink-muted mt-1">Para cálculo del IRAE mínimo (0.1% del patrimonio fiscal).</p>
        </div>
        <div>
          <label htmlFor="irae-4" className={lbl}>BPC vigente ($)</label>
          <input id="irae-4" className={inp} type="number" min="0" value={bpc} onChange={e => setBpc(e.target.value)} />
        </div>
      </div>

      <div className="rounded border border-line bg-surface p-4 space-y-1">
        <p className="font-mono text-xs uppercase tracking-widest mb-3" style={{ color: "var(--color-cyan)" }}>// resultado</p>
        {!r ? (
          <p className="font-mono text-xs text-ink-muted">Ingresá ingresos o patrimonio.</p>
        ) : (
          <>
            {[
              ["Ingresos gravados", fmt(r.I)],
              ["Gastos deducibles", r.G ? `(${fmt(r.G)})` : "$0"],
              ["Renta neta fiscal", fmt(r.rentaNeta)],
              ["IRAE sobre renta neta (25%)", fmt(r.iraeSobre25)],
              r.P > 0 ? ["IRAE mínimo (0.1% patrimonio)", fmt(r.iraeMinimo)] as [string,string] : null,
            ].filter((x): x is [string, string] => !!x).map(([l, v]) => (
              <div key={l} className="flex justify-between items-baseline py-1.5 border-b border-line last:border-0">
                <span className="font-mono text-xs text-ink-muted">{l}</span>
                <span className="font-mono text-sm text-ink">{v}</span>
              </div>
            ))}

            {r.P > 0 && (
              <p className="font-mono text-xs text-ink-muted mt-2">
                Se aplica el <span style={{ color: "var(--color-accent)" }}>mayor</span> entre el IRAE sobre renta neta y el IRAE mínimo patrimonial.
              </p>
            )}

            <div className="flex justify-between items-baseline py-2 mt-1 border-t-2 border-accent">
              <span className="font-mono text-xs uppercase tracking-widest font-bold" style={{ color: "var(--color-accent)" }}>IRAE a pagar</span>
              <span className="font-mono text-xl font-bold" style={{ color: "var(--color-accent)", textShadow: "0 0 10px rgba(var(--accent-c),0.3)" }}>{fmt(r.iraeFinal)}</span>
            </div>
          </>
        )}
      </div>
      <p className="font-mono text-xs text-ink-muted border-l border-line pl-3">
        Título 4 TUFDGI. Tasa general: 25%. IRAE mínimo: 0.1% del patrimonio fiscal anual. Verificar exoneraciones y regímenes especiales (Ley de Inversiones, ZFU, etc.).
      </p>
    </div>
  );
}
