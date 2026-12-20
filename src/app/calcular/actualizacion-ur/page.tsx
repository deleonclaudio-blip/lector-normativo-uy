"use client";
import { useState, useMemo } from "react";
import { UR, VALORES, paraInput, fmtValor, mesTexto } from "@/lib/valores";
import Link from "next/link";
import { fmt, fmtN, pos } from "@/lib/calc";

const inp = "w-full rounded border border-line bg-paper px-3 py-2 font-mono text-sm text-ink focus:outline-none focus:border-accent focus:shadow-[0_0_0_1px_rgba(var(--accent-c),0.2)] transition-all";
const lbl = "block font-mono text-xs uppercase tracking-wide text-ink-muted mb-1";

export default function ActualizacionURPage() {
  const [capital, setCapital] = useState("");
  const [urOrigen, setUrOrigen] = useState("");
  const [urActual, setUrActual] = useState(paraInput(UR())); // último valor publicado: src/data/valores.json

  const r = useMemo(() => {
    const c = pos(capital);
    const uo = pos(urOrigen.replace(",", "."));
    const ua = pos(urActual.replace(",", "."));
    if (!c || c <= 0 || !uo || uo <= 0 || !ua || ua <= 0) return null;

    const factor = ua / uo;
    const actualizado = c * factor;
    const incremento = actualizado - c;
    const pctIncremento = (factor - 1) * 100;

    return { factor, actualizado, incremento, pctIncremento };
  }, [capital, urOrigen, urActual]);

  return (
    <div className="mx-auto max-w-reading space-y-6">
      <div className="relative pl-4 border-l-2 border-accent">
        <Link href="/calcular" className="font-mono text-xs text-ink-muted hover:text-accent transition-colors">← calculadoras</Link>
        <h1 className="font-mono text-2xl font-bold mt-1" style={{ color: "var(--color-accent)", textShadow: "0 0 12px rgba(var(--accent-c),0.4)" }}>
          Actualización por variación de UR
        </h1>
        <p className="font-mono text-xs text-ink-muted mt-0.5">Unidad Reajustable — MTSS, ajuste salarial</p>
      </div>

      <div className="rounded border border-line bg-surface p-4 space-y-4">
        <p className="font-mono text-xs uppercase tracking-widest" style={{ color: "var(--color-cyan)" }}>// datos</p>
        <div>
          <label htmlFor="actualizacion-ur-1" className={lbl}>Capital original ($)</label>
          <input id="actualizacion-ur-1" className={inp} type="number" min="0" placeholder="0" value={capital} onChange={e => setCapital(e.target.value)} />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="actualizacion-ur-2" className={lbl}>UR al momento de la obligación ($)</label>
            <input id="actualizacion-ur-2" className={inp} type="text" placeholder="p.ej. 1000" value={urOrigen} onChange={e => setUrOrigen(e.target.value)} />
          </div>
          <div>
            <label htmlFor="actualizacion-ur-3" className={lbl}>UR actual ({mesTexto(VALORES.ur.mes!)}: ${fmtValor(UR(), 2)} — último valor publicado en impo.com.uy/valores)</label>
            <input id="actualizacion-ur-3" className={inp} type="text" value={urActual} onChange={e => setUrActual(e.target.value)} />
          </div>
        </div>
        <p className="font-mono text-xs text-ink-muted">
          Valores oficiales mes a mes en impo.com.uy/valores. La UR se fija cada mes por decreto, según la variación del índice medio de salarios.
        </p>
      </div>

      <div className="rounded border border-line bg-surface p-4 space-y-1">
        <p className="font-mono text-xs uppercase tracking-widest mb-3" style={{ color: "var(--color-cyan)" }}>// resultado</p>
        {!r ? (
          <p className="font-mono text-xs text-ink-muted">Completá capital y valores de UR.</p>
        ) : (
          <>
            <div className="flex justify-between items-baseline py-1.5 border-b border-line">
              <span className="font-mono text-xs text-ink-muted">Factor de ajuste</span>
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
        La UR se fija cada mes por decreto del Poder Ejecutivo, según la variación del índice medio de salarios (IMS). Se usa para actualizar obligaciones laborales, arrendamientos y cuotas de organismos públicos.
      </p>
    </div>
  );
}
