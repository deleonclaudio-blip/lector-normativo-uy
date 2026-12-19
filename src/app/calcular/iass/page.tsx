"use client";
import { useState, useMemo } from "react";
import Link from "next/link";
import { fmt, iassTramos } from "@/lib/calc";

interface Inputs { jubilacion: string; bpc: string; }

function calc(i: Inputs) {
  const jub = parseFloat(i.jubilacion) || 0;
  const bpc = parseFloat(i.bpc) || 6864;
  if (!jub) return null;

  const iass = iassTramos(jub, bpc);
  const liquido = jub - iass;
  const tasaEfectiva = jub > 0 ? (iass / jub) * 100 : 0;

  // Desglose por tramos
  const tramos = [
    { label: `Hasta 3 BPC (${fmt(3 * bpc)})`, tasa: 0, base: Math.min(jub, 3 * bpc), impuesto: 0 },
    { label: `De 3 a 6 BPC`, tasa: 10, base: Math.max(0, Math.min(jub, 6 * bpc) - 3 * bpc), impuesto: Math.max(0, Math.min(jub, 6 * bpc) - 3 * bpc) * 0.10 },
    { label: `De 6 a 15 BPC`, tasa: 20, base: Math.max(0, Math.min(jub, 15 * bpc) - 6 * bpc), impuesto: Math.max(0, Math.min(jub, 15 * bpc) - 6 * bpc) * 0.20 },
    { label: `De 15 a 50 BPC`, tasa: 25, base: Math.max(0, Math.min(jub, 50 * bpc) - 15 * bpc), impuesto: Math.max(0, Math.min(jub, 50 * bpc) - 15 * bpc) * 0.25 },
    { label: `Más de 50 BPC`, tasa: 30, base: Math.max(0, jub - 50 * bpc), impuesto: Math.max(0, jub - 50 * bpc) * 0.30 },
  ].filter(t => t.base > 0);

  return { iass, liquido, tasaEfectiva, tramos };
}

const inp = "w-full rounded border border-line bg-paper px-3 py-2 font-mono text-sm text-ink focus:outline-none focus:border-accent focus:shadow-[0_0_0_1px_rgba(var(--accent-c),0.2)] transition-all";
const lbl = "block font-mono text-xs uppercase tracking-wide text-ink-muted mb-1";

export default function IassPage() {
  const [s, setS] = useState<Inputs>({ jubilacion: "", bpc: "6864" });
  const r = useMemo(() => calc(s), [s]);

  return (
    <div className="mx-auto max-w-reading space-y-6">
      <div className="relative pl-4 border-l-2 border-accent">
        <Link href="/calcular" className="font-mono text-xs text-ink-muted hover:text-accent transition-colors">← calculadoras</Link>
        <h1 className="font-mono text-2xl font-bold mt-1" style={{ color: "var(--color-accent)", textShadow: "0 0 12px rgba(var(--accent-c),0.4)" }}>
          IASS
        </h1>
        <p className="font-mono text-xs text-ink-muted mt-0.5">Impuesto de Asistencia a la Seguridad Social — Ley 18.314</p>
      </div>

      <div className="rounded border border-line bg-surface p-4 space-y-4">
        <p className="font-mono text-xs uppercase tracking-widest" style={{ color: "var(--color-cyan)" }}>// datos</p>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="iass-1" className={lbl}>Jubilación / pensión bruta mensual ($)</label>
            <input id="iass-1" className={inp} type="number" min="0" placeholder="0" value={s.jubilacion} onChange={e => setS(p => ({ ...p, jubilacion: e.target.value }))} />
          </div>
          <div>
            <label htmlFor="iass-2" className={lbl}>BPC vigente ($)</label>
            <input id="iass-2" className={inp} type="number" min="0" placeholder="6864" value={s.bpc} onChange={e => setS(p => ({ ...p, bpc: e.target.value }))} />
          </div>
        </div>
      </div>

      <div className="rounded border border-line bg-surface p-4 space-y-1">
        <p className="font-mono text-xs uppercase tracking-widest mb-3" style={{ color: "var(--color-cyan)" }}>// desglose por tramos</p>
        {!r ? (
          <p className="font-mono text-xs text-ink-muted">Ingresá la jubilación para ver el cálculo.</p>
        ) : (
          <>
            {r.tramos.map(t => (
              <div key={t.label} className="flex justify-between items-baseline py-1.5 border-b border-line last:border-0">
                <span className="font-mono text-xs text-ink-muted">{t.label} · {t.tasa}%</span>
                <span className="font-mono text-sm text-ink">{fmt(t.impuesto)}</span>
              </div>
            ))}
            <div className="flex justify-between items-baseline py-1.5 border-b border-line">
              <span className="font-mono text-xs text-ink-muted">IASS total (tasa efectiva {r.tasaEfectiva.toFixed(1)}%)</span>
              <span className="font-mono text-sm font-bold text-ink">{fmt(r.iass)}</span>
            </div>
            <div className="flex justify-between items-baseline py-2 mt-1 border-t-2 border-accent">
              <span className="font-mono text-xs uppercase tracking-widest font-bold" style={{ color: "var(--color-accent)" }}>Jubilación líquida</span>
              <span className="font-mono text-xl font-bold" style={{ color: "var(--color-accent)", textShadow: "0 0 10px rgba(var(--accent-c),0.3)" }}>{fmt(r.liquido)}</span>
            </div>
          </>
        )}
      </div>
      <p className="font-mono text-xs text-ink-muted border-l border-line pl-3">MNI: 3 BPC/mes. Tramos IASS Ley 18.314 art. 1.</p>
    </div>
  );
}
