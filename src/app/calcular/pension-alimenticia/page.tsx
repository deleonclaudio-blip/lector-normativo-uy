"use client";
import { useState, useMemo } from "react";
import Link from "next/link";
import { fmt, fmtN } from "@/lib/calc";

const inp = "w-full rounded border border-line bg-paper px-3 py-2 font-mono text-sm text-ink focus:outline-none focus:border-accent focus:shadow-[0_0_0_1px_rgba(var(--accent-c),0.2)] transition-all";
const lbl = "block font-mono text-xs uppercase tracking-wide text-ink-muted mb-1";

// Rangos orientativos según práctica judicial uruguaya
// (no existe fórmula legal fija — el juez tiene amplia discrecionalidad)
const RANGOS: Record<number, [number, number]> = {
  1: [0.25, 0.30],
  2: [0.30, 0.38],
  3: [0.35, 0.45],
  4: [0.40, 0.50],
};

export default function PensionAlimenticiaPage() {
  const [ingresos, setIngresos] = useState("");
  const [hijos, setHijos] = useState("1");
  const [incluirConyuge, setIncluirConyuge] = useState(false);

  const r = useMemo(() => {
    const I = parseFloat(ingresos) || 0;
    if (!I) return null;
    const n = Math.min(parseInt(hijos) || 1, 4);
    const [pctMin, pctMax] = RANGOS[n] ?? [0.40, 0.50];
    const extra = incluirConyuge ? 0.08 : 0; // ~8% adicional orientativo para cónyuge

    const min = I * (pctMin + extra);
    const max = I * (pctMax + extra);
    const medio = (min + max) / 2;

    return { min, max, medio, pctMin: (pctMin + extra) * 100, pctMax: (pctMax + extra) * 100 };
  }, [ingresos, hijos, incluirConyuge]);

  return (
    <div className="mx-auto max-w-reading space-y-6">
      <div className="relative pl-4 border-l-2 border-accent">
        <Link href="/calcular" className="font-mono text-xs text-ink-muted hover:text-accent transition-colors">← calculadoras</Link>
        <h1 className="font-mono text-2xl font-bold mt-1" style={{ color: "var(--color-accent)", textShadow: "0 0 12px rgba(var(--accent-c),0.4)" }}>
          Pensión alimenticia
        </h1>
        <p className="font-mono text-xs text-ink-muted mt-0.5">Estimación orientativa — el juez tiene amplia discrecionalidad</p>
      </div>

      <div
        className="rounded p-3"
        style={{ background: "rgba(239,68,68,0.06)", border: "1px solid rgba(239,68,68,0.2)" }}
      >
        <p className="font-mono text-xs text-ink-muted leading-relaxed">
          <span style={{ color: "#ef4444" }}>⚠ Orientativo.</span> No existe fórmula legal fija en Uruguay. Los porcentajes surgen de práctica judicial
          predominante (Código de la Niñez y Adolescencia art. 48 y ss.). El resultado puede variar significativamente
          según las circunstancias de cada caso.
        </p>
      </div>

      <div className="rounded border border-line bg-surface p-4 space-y-4">
        <p className="font-mono text-xs uppercase tracking-widest" style={{ color: "var(--color-cyan)" }}>// datos del obligado</p>
        <div>
          <label htmlFor="pension-alimenticia-1" className={lbl}>Ingresos netos mensuales del obligado ($)</label>
          <input id="pension-alimenticia-1" className={inp} type="number" min="0" placeholder="0" value={ingresos} onChange={e => setIngresos(e.target.value)} />
        </div>
        <div>
          <label htmlFor="pension-alimenticia-2" className={lbl}>Número de hijos alimentarios</label>
          <select id="pension-alimenticia-2" className={inp} value={hijos} onChange={e => setHijos(e.target.value)}>
            {[1, 2, 3].map(n => <option key={n} value={n}>{n} hijo{n > 1 ? "s" : ""}</option>)}
            <option value="4">4 o más hijos</option>
          </select>
        </div>
        <div>
          <label className="flex items-center gap-3 cursor-pointer">
            <input
              type="checkbox"
              checked={incluirConyuge}
              onChange={e => setIncluirConyuge(e.target.checked)}
              className="accent-accent"
            />
            <span className="font-mono text-xs uppercase tracking-wide text-ink-muted">Incluir pensión al cónyuge (+~8% orientativo)</span>
          </label>
        </div>
      </div>

      <div className="rounded border border-line bg-surface p-4 space-y-1">
        <p className="font-mono text-xs uppercase tracking-widest mb-3" style={{ color: "var(--color-cyan)" }}>// rango estimado</p>
        {!r ? (
          <p className="font-mono text-xs text-ink-muted">Ingresá los ingresos del obligado.</p>
        ) : (
          <>
            <div className="grid grid-cols-3 gap-3 mb-4">
              {[
                { label: "Mínimo", val: r.min, pct: r.pctMin, color: "#94a3b8" },
                { label: "Punto medio", val: r.medio, pct: (r.pctMin + r.pctMax) / 2, color: "var(--color-accent)" },
                { label: "Máximo", val: r.max, pct: r.pctMax, color: "#f97316" },
              ].map(({ label, val, pct, color }) => (
                <div key={label} className="rounded p-3 text-center" style={{ background: `${color}10`, border: `1px solid ${color}30` }}>
                  <p className="font-mono text-xs mb-1" style={{ color }}>{label}</p>
                  <p className="font-mono text-sm font-bold" style={{ color }}>{fmt(val)}</p>
                  <p className="font-mono text-xs opacity-60" style={{ color }}>{fmtN(pct, 0)}%</p>
                </div>
              ))}
            </div>
            <p className="font-mono text-xs text-ink-muted">
              Rango {fmtN(r.pctMin, 0)}%–{fmtN(r.pctMax, 0)}% de {fmt(parseFloat(ingresos) || 0)} (ingresos netos)
            </p>
          </>
        )}
      </div>
      <p className="font-mono text-xs text-ink-muted border-l border-line pl-3">
        Código de la Niñez y la Adolescencia, arts. 45-64. La ley no fija porcentajes: las prestaciones deben ser proporcionales a las posibilidades del obligado y a las necesidades de los beneficiarios (art. 46). Si no hay información sobre los ingresos del obligado, el tribunal debe fijar como mínimo 1 BPC por núcleo familiar (art. 46, redacción de la Ley 20.212). Los rangos que muestra esta calculadora son una referencia práctica, no una regla legal ni jurisprudencial verificada.
      </p>
    </div>
  );
}
