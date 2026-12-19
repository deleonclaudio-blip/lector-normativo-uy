"use client";
import { useState, useMemo } from "react";
import Link from "next/link";
import { fmt } from "@/lib/calc";

interface Inputs {
  alquilerBase: string;
  ipcInicio: string;
  ipcActual: string;
  uraInicio: string;
  uraActual: string;
}

function calc(i: Inputs) {
  const base = parseFloat(i.alquilerBase) || 0;
  const ipcI = parseFloat(i.ipcInicio) || 0;
  const ipcA = parseFloat(i.ipcActual) || 0;
  const uraI = parseFloat(i.uraInicio) || 0;
  const uraA = parseFloat(i.uraActual) || 0;
  if (!base || !ipcI || !ipcA || !uraI || !uraA) return null;

  const varIpc = (ipcA - ipcI) / ipcI;
  const varUra = (uraA - uraI) / uraI;
  // Decreto-Ley 14.219 art. 15: coeficiente = menor variación entre IPC y URA
  const incrementoPct = Math.min(varIpc, varUra);
  const nuevoAlquiler = base * (1 + incrementoPct);
  const diferencia = nuevoAlquiler - base;

  return { varIpc, varUra, incrementoPct, nuevoAlquiler, diferencia };
}

const inp = "w-full rounded border border-line bg-paper px-3 py-2 font-mono text-sm text-ink focus:outline-none focus:border-accent focus:shadow-[0_0_0_1px_rgba(var(--accent-c),0.2)] transition-all";
const lbl = "block font-mono text-xs uppercase tracking-wide text-ink-muted mb-1";

export default function AlquilerPage() {
  const [s, setS] = useState<Inputs>({ alquilerBase: "", ipcInicio: "", ipcActual: "", uraInicio: "", uraActual: "" });
  const r = useMemo(() => calc(s), [s]);

  return (
    <div className="mx-auto max-w-reading space-y-6">
      <div className="relative pl-4 border-l-2 border-accent">
        <Link href="/calcular" className="font-mono text-xs text-ink-muted hover:text-accent transition-colors">← calculadoras</Link>
        <h1 className="font-mono text-2xl font-bold mt-1" style={{ color: "var(--color-accent)", textShadow: "0 0 12px rgba(var(--accent-c),0.4)" }}>
          Reajuste de alquiler
        </h1>
        <p className="font-mono text-xs text-ink-muted mt-0.5">Decreto-Ley 14.219 art. 15 — menor variación entre IPC y URA</p>
      </div>

      <div className="rounded border border-line bg-surface p-4 space-y-4">
        <p className="font-mono text-xs uppercase tracking-widest" style={{ color: "var(--color-cyan)" }}>// datos</p>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="alquiler-1" className={lbl}>Alquiler actual ($)</label>
            <input id="alquiler-1" className={inp} type="number" min="0" placeholder="0" value={s.alquilerBase} onChange={e => setS(p => ({ ...p, alquilerBase: e.target.value }))} />
          </div>
          <div />
          <div>
            <label htmlFor="alquiler-2" className={lbl}>IPC al inicio del período</label>
            <input id="alquiler-2" className={inp} type="number" min="0" step="0.01" placeholder="Ej: 231.50" value={s.ipcInicio} onChange={e => setS(p => ({ ...p, ipcInicio: e.target.value }))} />
          </div>
          <div>
            <label htmlFor="alquiler-3" className={lbl}>IPC al cierre del período</label>
            <input id="alquiler-3" className={inp} type="number" min="0" step="0.01" placeholder="Ej: 243.20" value={s.ipcActual} onChange={e => setS(p => ({ ...p, ipcActual: e.target.value }))} />
          </div>
          <div>
            <label htmlFor="alquiler-4" className={lbl}>URA al inicio del período</label>
            <input id="alquiler-4" className={inp} type="number" min="0" step="0.01" placeholder="Ej: 11800" value={s.uraInicio} onChange={e => setS(p => ({ ...p, uraInicio: e.target.value }))} />
          </div>
          <div>
            <label htmlFor="alquiler-5" className={lbl}>URA al cierre del período</label>
            <input id="alquiler-5" className={inp} type="number" min="0" step="0.01" placeholder="Ej: 12400" value={s.uraActual} onChange={e => setS(p => ({ ...p, uraActual: e.target.value }))} />
          </div>
        </div>
        <p className="font-mono text-xs text-ink-muted">Los índices IPC y URA los publica el INE y el BCU respectivamente.</p>
      </div>

      <div className="rounded border border-line bg-surface p-4 space-y-1">
        <p className="font-mono text-xs uppercase tracking-widest mb-3" style={{ color: "var(--color-cyan)" }}>// reajuste</p>
        {!r ? (
          <p className="font-mono text-xs text-ink-muted">Completá todos los índices para ver el cálculo.</p>
        ) : (
          <>
            {[
              ["Variación IPC", `${(r.varIpc * 100).toFixed(2)}%`],
              ["Variación URA", `${(r.varUra * 100).toFixed(2)}%`],
              ["Incremento aplicable (el menor)", `${(r.incrementoPct * 100).toFixed(2)}%`],
              ["Alquiler actual", fmt(parseFloat(s.alquilerBase) || 0)],
              ["Incremento", fmt(r.diferencia)],
            ].map(([l, v]) => (
              <div key={l} className="flex justify-between items-baseline py-1.5 border-b border-line last:border-0">
                <span className="font-mono text-xs text-ink-muted">{l}</span>
                <span className="font-mono text-sm text-ink">{v}</span>
              </div>
            ))}
            <div className="flex justify-between items-baseline py-2 mt-1 border-t-2 border-accent">
              <span className="font-mono text-xs uppercase tracking-widest font-bold" style={{ color: "var(--color-accent)" }}>Nuevo alquiler</span>
              <span className="font-mono text-xl font-bold" style={{ color: "var(--color-accent)", textShadow: "0 0 10px rgba(var(--accent-c),0.3)" }}>{fmt(r.nuevoAlquiler)}</span>
            </div>
          </>
        )}
      </div>
      <p className="font-mono text-xs text-ink-muted border-l border-line pl-3">
        Índices disponibles en INE (ine.gub.uy) y BCU (bcu.gub.uy). Se aplica a los arrendamientos regidos por el Decreto-Ley 14.219; la URA es el promedio de la UR del mes y los dos anteriores (art. 14).
      </p>
    </div>
  );
}
