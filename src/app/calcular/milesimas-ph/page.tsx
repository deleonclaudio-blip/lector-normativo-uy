"use client";
import { useState, useMemo } from "react";
import Link from "next/link";
import { fmtN } from "@/lib/calc";

const inp = "w-full rounded border border-line bg-paper px-3 py-2 font-mono text-sm text-ink focus:outline-none focus:border-accent focus:shadow-[0_0_0_1px_rgba(var(--accent-c),0.2)] transition-all";
const lbl = "block font-mono text-xs uppercase tracking-wide text-ink-muted mb-1";

const MAX_UNIDADES = 10;

export default function MilesimasPHPage() {
  const [unidades, setUnidades] = useState<string[]>(["", ""]);

  const r = useMemo(() => {
    const vals = unidades.map(u => parseFloat(u) || 0);
    const total = vals.reduce((a, b) => a + b, 0);
    if (total <= 0) return null;
    const milesimas = vals.map(v => (v / total) * 1000);
    const checksum = milesimas.reduce((a, b) => a + b, 0);
    return { vals, milesimas, total, checksum };
  }, [unidades]);

  function setUnidad(i: number, v: string) {
    setUnidades(prev => prev.map((u, idx) => idx === i ? v : u));
  }

  function addUnidad() {
    if (unidades.length < MAX_UNIDADES) setUnidades(prev => [...prev, ""]);
  }

  function removeUnidad(i: number) {
    if (unidades.length > 2) setUnidades(prev => prev.filter((_, idx) => idx !== i));
  }

  return (
    <div className="mx-auto max-w-reading space-y-6">
      <div className="relative pl-4 border-l-2 border-accent">
        <Link href="/calcular" className="font-mono text-xs text-ink-muted hover:text-accent transition-colors">← calculadoras</Link>
        <h1 className="font-mono text-2xl font-bold mt-1" style={{ color: "var(--color-accent)", textShadow: "0 0 12px rgba(var(--accent-c),0.4)" }}>
          Milésimas Propiedad Horizontal
        </h1>
        <p className="font-mono text-xs text-ink-muted mt-0.5">Ley 10.751 y 13.728 — proporción por superficie</p>
      </div>

      <div className="rounded border border-line bg-surface p-4 space-y-4">
        <p className="font-mono text-xs uppercase tracking-widest" style={{ color: "var(--color-cyan)" }}>// superficie por unidad (m²)</p>
        <div className="space-y-3">
          {unidades.map((u, i) => (
            <div key={i} className="flex items-end gap-2">
              <div className="flex-1">
                <label htmlFor="milesimas-ph-1" className={lbl}>Unidad {i + 1}</label>
                <input id="milesimas-ph-1" className={inp} type="number" min="0" step="0.01" placeholder="0.00" value={u} onChange={e => setUnidad(i, e.target.value)} />
              </div>
              {unidades.length > 2 && (
                <button onClick={() => removeUnidad(i)}
                  className="mb-0.5 px-3 py-2 rounded border border-line font-mono text-xs text-ink-muted hover:border-red-500 hover:text-red-500 transition-all">
                  ✕
                </button>
              )}
            </div>
          ))}
        </div>
        {unidades.length < MAX_UNIDADES && (
          <button onClick={addUnidad}
            className="w-full py-2 rounded border border-dashed border-line font-mono text-xs text-ink-muted hover:border-accent hover:text-accent transition-all">
            + agregar unidad
          </button>
        )}
      </div>

      <div className="rounded border border-line bg-surface p-4 space-y-1">
        <p className="font-mono text-xs uppercase tracking-widest mb-3" style={{ color: "var(--color-cyan)" }}>// milésimas por unidad</p>
        {!r ? (
          <p className="font-mono text-xs text-ink-muted">Ingresá superficies para calcular.</p>
        ) : (
          <>
            {r.milesimas.map((m, i) => r.vals[i] > 0 && (
              <div key={i} className="flex justify-between items-baseline py-1.5 border-b border-line">
                <span className="font-mono text-xs text-ink-muted">
                  Unidad {i + 1} — {fmtN(r.vals[i], 2)} m²
                </span>
                <span className="font-mono text-sm font-semibold" style={{ color: "var(--color-accent)" }}>
                  {fmtN(m, 3)} ‰
                </span>
              </div>
            ))}
            <div className="mt-3 flex justify-between items-baseline py-2 rounded px-3" style={{ background: "rgba(var(--cyan-c),0.05)", border: "1px solid rgba(var(--cyan-c),0.2)" }}>
              <span className="font-mono text-xs" style={{ color: "var(--color-cyan)" }}>Total (debe ser ≈ 1.000)</span>
              <span className="font-mono text-lg font-bold" style={{ color: "var(--color-cyan)" }}>{fmtN(r.checksum, 3)} ‰</span>
            </div>
            <div className="flex justify-between items-baseline py-1.5 border-b border-line">
              <span className="font-mono text-xs text-ink-muted">Superficie total registrada</span>
              <span className="font-mono text-sm text-ink">{fmtN(r.total, 2)} m²</span>
            </div>
          </>
        )}
      </div>

      <p className="font-mono text-xs text-ink-muted border-l border-line pl-3">
        Cálculo proporcional por superficie. No incluye áreas comunes diferenciadas. Verificar con el reglamento de copropiedad y el escribano actuante.
      </p>
    </div>
  );
}
