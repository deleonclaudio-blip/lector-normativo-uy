"use client";
import { useState, useMemo } from "react";
import Link from "next/link";
import { fmt, fmtN } from "@/lib/calc";

const inp = "w-full rounded border border-line bg-paper px-3 py-2 font-mono text-sm text-ink focus:outline-none focus:border-accent focus:shadow-[0_0_0_1px_rgba(var(--accent-c),0.2)] transition-all";
const lbl = "block font-mono text-xs uppercase tracking-wide text-ink-muted mb-1";

export default function ActualizacionDL14500Page() {
  const [capital, setCapital] = useState("");
  const [unidadOrigen, setUnidadOrigen] = useState("");
  const [unidadActual, setUnidadActual] = useState("");

  const r = useMemo(() => {
    const c = parseFloat(capital);
    const uo = parseFloat(unidadOrigen.replace(",", "."));
    const ua = parseFloat(unidadActual.replace(",", "."));
    if (!c || c <= 0 || !uo || uo <= 0 || !ua || ua <= 0) return null;

    const factor = ua / uo;
    const actualizado = c * factor;
    const incremento = actualizado - c;
    const pctIncremento = (factor - 1) * 100;

    return { factor, actualizado, incremento, pctIncremento };
  }, [capital, unidadOrigen, unidadActual]);

  return (
    <div className="mx-auto max-w-reading space-y-6">
      <div className="relative pl-4 border-l-2 border-accent">
        <Link href="/calcular" className="font-mono text-xs text-ink-muted hover:text-accent transition-colors">← calculadoras</Link>
        <h1 className="font-mono text-2xl font-bold mt-1" style={{ color: "var(--color-accent)", textShadow: "0 0 12px rgba(var(--accent-c),0.4)" }}>
          Actualización D.L. 14.500 (IPC)
        </h1>
        <p className="font-mono text-xs text-ink-muted mt-0.5">Decreto-Ley 14.500 de 1976 — reajuste de obligaciones por IPC</p>
      </div>

      <div className="rounded border border-line bg-surface p-4 space-y-4">
        <p className="font-mono text-xs uppercase tracking-widest" style={{ color: "var(--color-cyan)" }}>// datos de la obligación</p>
        <div>
          <label htmlFor="actualizacion-dl14500-1" className={lbl}>Capital original ($)</label>
          <input id="actualizacion-dl14500-1" className={inp} type="number" min="0" placeholder="0" value={capital} onChange={e => setCapital(e.target.value)} />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="actualizacion-dl14500-2" className={lbl}>IPC del mes de nacimiento o exigibilidad</label>
            <input id="actualizacion-dl14500-2" className={inp} type="text" placeholder="número índice" value={unidadOrigen} onChange={e => setUnidadOrigen(e.target.value)} />
          </div>
          <div>
            <label htmlFor="actualizacion-dl14500-3" className={lbl}>IPC del mes anterior al pago</label>
            <input id="actualizacion-dl14500-3" className={inp} type="text" placeholder="número índice" value={unidadActual} onChange={e => setUnidadActual(e.target.value)} />
          </div>
        </div>
        <p className="font-mono text-xs text-ink-muted">
          Índice de los Precios del Consumo que publica el INE. Usar ambos índices en la misma base.
        </p>
      </div>

      <div className="rounded border border-line bg-surface p-4 space-y-1">
        <p className="font-mono text-xs uppercase tracking-widest mb-3" style={{ color: "var(--color-cyan)" }}>// resultado</p>
        {!r ? (
          <p className="font-mono text-xs text-ink-muted">Completá el capital y los dos índices.</p>
        ) : (
          <>
            <div className="flex justify-between items-baseline py-1.5 border-b border-line">
              <span className="font-mono text-xs text-ink-muted">Factor de actualización</span>
              <span className="font-mono text-sm text-ink">{fmtN(r.factor, 4)} × ({fmtN(r.pctIncremento, 2)}% de variación)</span>
            </div>
            <div className="flex justify-between items-baseline py-1.5 border-b border-line">
              <span className="font-mono text-xs text-ink-muted">Incremento</span>
              <span className="font-mono text-sm text-ink">{fmt(r.incremento)}</span>
            </div>
            <div className="mt-3 flex justify-between items-baseline py-2 rounded px-3" style={{ background: "rgba(var(--accent-c),0.05)", border: "1px solid rgba(var(--accent-c),0.2)" }}>
              <span className="font-mono text-xs" style={{ color: "var(--color-accent)" }}>Capital actualizado</span>
              <span className="font-mono text-lg font-bold" style={{ color: "var(--color-accent)" }}>{fmt(r.actualizado)}</span>
            </div>
          </>
        )}
      </div>

      <p className="font-mono text-xs text-ink-muted border-l border-line pl-3">
        Decreto-Ley 14.500, arts. 1-2: en las obligaciones de dar sumas de dinero reclamadas en un proceso, la desvalorización se calcula comparando el IPC del mes de nacimiento (o de exigibilidad, si hay plazo o condición) con el del mes anterior a la extinción. No incluye intereses.
      </p>
    </div>
  );
}
