"use client";
import { useState, useMemo, useEffect } from "react";
import Link from "next/link";
import { fmt, fmtN, pos, hoyLocal } from "@/lib/calc";
import type { Metadata } from "next";

const inp = "w-full rounded border border-line bg-paper px-3 py-2 font-mono text-sm text-ink focus:outline-none focus:border-accent focus:shadow-[0_0_0_1px_rgba(var(--accent-c),0.2)] transition-all";
const lbl = "block font-mono text-xs uppercase tracking-wide text-ink-muted mb-1";

const TASAS = [
  { label: "Manual", value: "" },
  { label: "Tasa legal BCU (verificar en bcu.gub.uy)", value: "48" },
  { label: "Mora DGI (verificar en dgi.gub.uy)", value: "120" },
  // BPS, «Valores actuales» (dic. 2026): recargo por mora 0,80% mensual capitalizable cuatrimestralmente → (1 + 4 × 0,8%)³ − 1 ≈ 9,91% anual
  { label: "Recargo por mora BPS: 0,80% mensual, capitaliza cada 4 meses (≈9,91% anual; interés compuesto)", value: "9.91" },
];

export default function InteresesPage() {
  const haceUn = new Date(Date.now() - 365 * 86400000).toISOString().slice(0, 10);

  const [capital, setCapital] = useState("");
  const [desde, setDesde] = useState(haceUn);
  const [hasta, setHasta] = useState("");
  // la fecha de hoy se pone en el navegador: la página se genera de antemano y la del servidor quedaría vieja
  useEffect(() => { const h = hoyLocal(); setHasta(v => v || h); }, []);
  const [tasaAnual, setTasaAnual] = useState("");
  const [preset, setPreset] = useState("");
  const [modalidad, setModalidad] = useState<"simple" | "compuesto">("simple");

  function handlePreset(v: string) {
    setPreset(v);
    if (v) setTasaAnual(v);
    if (v === "9.91") setModalidad("compuesto");
  }

  const r = useMemo(() => {
    const C = pos(capital) || 0;
    if (!C || !desde || !hasta || !tasaAnual) return null;
    const d1 = new Date(desde);
    const d2 = new Date(hasta);
    if (isNaN(d1.getTime()) || isNaN(d2.getTime()) || d2 <= d1) return null;
    const days = (d2.getTime() - d1.getTime()) / 86400000;
    const years = days / 365;
    const rate = pos(tasaAnual) / 100;
    const intereses = modalidad === "simple"
      ? C * rate * years
      : C * (Math.pow(1 + rate, years) - 1);
    return { dias: Math.round(days), intereses, total: C + intereses };
  }, [capital, desde, hasta, tasaAnual, modalidad]);

  return (
    <div className="mx-auto max-w-reading space-y-6">
      <div className="relative pl-4 border-l-2 border-accent">
        <Link href="/calcular" className="font-mono text-xs text-ink-muted hover:text-accent transition-colors">← calculadoras</Link>
        <h1 className="font-mono text-2xl font-bold mt-1" style={{ color: "var(--color-accent)", textShadow: "0 0 12px rgba(var(--accent-c),0.4)" }}>
          Intereses moratorios
        </h1>
        <p className="font-mono text-xs text-ink-muted mt-0.5">Interés simple o compuesto sobre capital adeudado</p>
      </div>

      <div className="rounded border border-line bg-surface p-4 space-y-4">
        <p className="font-mono text-xs uppercase tracking-widest" style={{ color: "var(--color-cyan)" }}>// datos</p>

        <div>
          <label htmlFor="intereses-1" className={lbl}>Capital ($)</label>
          <input id="intereses-1" className={inp} type="number" min="0" placeholder="0" value={capital} onChange={e => setCapital(e.target.value)} />
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="intereses-2" className={lbl}>Desde</label>
            <input id="intereses-2" className={inp} type="date" value={desde} onChange={e => setDesde(e.target.value)} />
          </div>
          <div>
            <label htmlFor="intereses-3" className={lbl}>Hasta</label>
            <input id="intereses-3" className={inp} type="date" value={hasta} onChange={e => setHasta(e.target.value)} />
          </div>
        </div>

        <div>
          <label htmlFor="intereses-4" className={lbl}>Referencia de tasa</label>
          <select id="intereses-4"
            className={inp}
            value={preset}
            onChange={e => handlePreset(e.target.value)}
          >
            {TASAS.map(t => <option key={t.label} value={t.value}>{t.label}</option>)}
          </select>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="intereses-5" className={lbl}>Tasa anual nominal (%)</label>
            <input id="intereses-5" className={inp} type="number" min="0" step="0.01" placeholder="0.00" value={tasaAnual} onChange={e => setTasaAnual(e.target.value)} />
          </div>
          <div>
            <label htmlFor="intereses-6" className={lbl}>Modalidad</label>
            <select id="intereses-6" className={inp} value={modalidad} onChange={e => setModalidad(e.target.value as "simple" | "compuesto")}>
              <option value="simple">Interés simple</option>
              <option value="compuesto">Interés compuesto</option>
            </select>
          </div>
        </div>
      </div>

      <div className="rounded border border-line bg-surface p-4 space-y-1">
        <p className="font-mono text-xs uppercase tracking-widest mb-3" style={{ color: "var(--color-cyan)" }}>// resultado</p>
        {!r ? (
          <p className="font-mono text-xs text-ink-muted">Completá capital, fechas y tasa.</p>
        ) : (
          <>
            {[
              [`Días transcurridos`, `${fmtN(r.dias, 0)} días`],
              [`Tasa anual`, `${tasaAnual}%`],
              [`Intereses (${modalidad})`, fmt(r.intereses)],
            ].map(([l, v]) => (
              <div key={l} className="flex justify-between items-baseline py-1.5 border-b border-line last:border-0">
                <span className="font-mono text-xs text-ink-muted">{l}</span>
                <span className="font-mono text-sm text-ink">{v}</span>
              </div>
            ))}
            <div className="flex justify-between items-baseline py-2 mt-1 border-t-2 border-accent">
              <span className="font-mono text-xs uppercase tracking-widest font-bold" style={{ color: "var(--color-accent)" }}>Total a cobrar</span>
              <span className="font-mono text-xl font-bold" style={{ color: "var(--color-accent)", textShadow: "0 0 10px rgba(var(--accent-c),0.3)" }}>{fmt(r.total)}</span>
            </div>
          </>
        )}
      </div>
      <p className="font-mono text-xs text-ink-muted border-l border-line pl-3">
        Las tasas son orientativas. Verificar vigentes en BCU (bcu.gub.uy), DGI (dgi.gub.uy) y BPS (bps.gub.uy).
      </p>
    </div>
  );
}
