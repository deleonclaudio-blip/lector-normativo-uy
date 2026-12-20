"use client";
import { useState, useMemo } from "react";
import { BPC, paraInput } from "@/lib/valores";
import Link from "next/link";
import { fmt, iassTramos, IASS_TRAMOS_MENSUALES, pos } from "@/lib/calc";

interface Inputs { jubilacion: string; bpc: string; }

function calc(i: Inputs) {
  const jub = pos(i.jubilacion) || 0;
  const bpc = pos(i.bpc) || BPC();
  if (!jub) return null;

  const iass = iassTramos(jub, bpc);
  const liquido = jub - iass;
  const tasaEfectiva = jub > 0 ? (iass / jub) * 100 : 0;

  // Desglose por tramos (escala mensual: la legal anual dividida entre 12)
  let desde = 0;
  const tramos = IASS_TRAMOS_MENSUALES.map((t) => {
    const lo = desde * bpc;
    const hi = t.hasta * bpc;
    const base = Math.max(0, Math.min(jub, hi) - lo);
    const label = t.hasta === Infinity ? `Más de ${desde} BPC` : desde === 0 ? `Hasta ${t.hasta} BPC (${fmt(hi)})` : `De ${desde} a ${t.hasta} BPC`;
    desde = t.hasta;
    return { label, tasa: t.tasa * 100, base, impuesto: base * t.tasa };
  }).filter((t) => t.base > 0);

  return { iass, liquido, tasaEfectiva, tramos };
}

const inp = "w-full rounded border border-line bg-paper px-3 py-2 font-mono text-sm text-ink focus:outline-none focus:border-accent focus:shadow-[0_0_0_1px_rgba(var(--accent-c),0.2)] transition-all";
const lbl = "block font-mono text-xs uppercase tracking-wide text-ink-muted mb-1";

export default function IassPage() {
  const [s, setS] = useState<Inputs>({ jubilacion: "", bpc: paraInput(BPC()) });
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
            <input id="iass-2" className={inp} type="number" min="0" placeholder={paraInput(BPC())} value={s.bpc} onChange={e => setS(p => ({ ...p, bpc: e.target.value }))} />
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
      <p className="font-mono text-xs text-ink-muted border-l border-line pl-3">
        Escala del T.O. 2023 de la DGI, Título 12, art. 8 (Ley 18.314 y modificativas), verificada en IMPO en diciembre de 2026: hasta
        108 BPC anuales exento, de 108 a 180 BPC 6% (desde 2025), de 180 a 600 BPC 24% y más de 600 BPC 30%. Aquí se usa por mes
        (dividida entre 12). La BPC del cálculo anual es el promedio del año; el núcleo familiar y otras pasividades pueden cambiar el resultado.
      </p>
    </div>
  );
}
