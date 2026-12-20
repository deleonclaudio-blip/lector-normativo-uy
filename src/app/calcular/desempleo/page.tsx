"use client";
import { useState, useMemo } from "react";
import { BPC, paraInput } from "@/lib/valores";
import Link from "next/link";
import { fmt, pos } from "@/lib/calc";

const inp = "w-full rounded border border-line bg-paper px-3 py-2 font-mono text-sm text-ink focus:outline-none focus:border-accent focus:shadow-[0_0_0_1px_rgba(var(--accent-c),0.2)] transition-all";
const lbl = "block font-mono text-xs uppercase tracking-wide text-ink-muted mb-1";

const ESCALA_DESPIDO = [
  { pct: 0.66, tope: 11 },
  { pct: 0.57, tope: 9.5 },
  { pct: 0.50, tope: 8 },
  { pct: 0.45, tope: 7 },
  { pct: 0.42, tope: 6.5 },
  { pct: 0.40, tope: 6 },
];

type Causal = "despido" | "suspension";

export default function DesempleoPage() {
  const [sal, setSal] = useState<string[]>(["", "", "", "", "", ""]);
  const [bpc, setBpc] = useState(paraInput(BPC()));
  const [causal, setCausal] = useState<Causal>("despido");
  const [familia, setFamilia] = useState(false);

  const r = useMemo(() => {
    const vals = sal.map(v => pos(v) || 0);
    if (!vals.some(v => v > 0)) return null;
    const bpcN = pos(bpc) || BPC();
    const promedio = vals.reduce((a, b) => a + b, 0) / 6;
    const sup = familia ? 1.2 : 1; // art. 7.10
    const minimo = bpcN; // art. 7.7 (25 jornadas de 8 horas)
    const filas = causal === "despido"
      ? ESCALA_DESPIDO.map((e, k) => ({ mes: k + 1, pct: e.pct, tope: e.tope }))
      : [1, 2, 3, 4].map(mes => ({ mes, pct: 0.5, tope: 8 }));
    const meses = filas.map(f => {
      const bruto = promedio * f.pct;
      const acotado = Math.min(Math.max(bruto, minimo), f.tope * bpcN);
      return { ...f, bruto, monto: acotado * sup, topeP: f.tope * bpcN };
    });
    const total = meses.reduce((a, m) => a + m.monto, 0);
    return { promedio, meses, total, minimo };
  }, [sal, bpc, causal, familia]);

  return (
    <div className="mx-auto max-w-reading space-y-6">
      <div className="relative pl-4 border-l-2 border-accent">
        <Link href="/calcular" className="font-mono text-xs text-ink-muted hover:text-accent transition-colors">← calculadoras</Link>
        <h1 className="font-mono text-2xl font-bold mt-1" style={{ color: "var(--color-accent)", textShadow: "0 0 12px rgba(var(--accent-c),0.4)" }}>
          Subsidio por desempleo
        </h1>
        <p className="font-mono text-xs text-ink-muted mt-0.5">Trabajador mensual · Decreto-Ley 15.180 (redacción Ley 18.399)</p>
      </div>

      <div className="rounded border border-line bg-surface p-4 space-y-4">
        <p className="font-mono text-xs uppercase tracking-widest" style={{ color: "var(--color-cyan)" }}>// salarios nominales de los últimos 6 meses</p>
        <div className="grid gap-3 sm:grid-cols-2">
          {sal.map((v, k) => (
            <div key={k}>
              <label htmlFor={`desempleo-s${k}`} className={lbl}>{k === 0 ? "Mes 1 (más reciente)" : `Mes ${k + 1}`} ($)</label>
              <input id={`desempleo-s${k}`} className={inp} type="number" min="0" placeholder="0" value={v}
                onChange={e => setSal(p => p.map((x, j) => (j === k ? e.target.value : x)))} />
            </div>
          ))}
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="desempleo-causal" className={lbl}>Causal</label>
            <select id="desempleo-causal" className={inp} value={causal} onChange={e => setCausal(e.target.value as Causal)}>
              <option value="despido">Despido (6 meses)</option>
              <option value="suspension">Suspensión total (4 meses)</option>
            </select>
          </div>
          <div>
            <label htmlFor="desempleo-bpc" className={lbl}>BPC a la fecha de la causal ($)</label>
            <input id="desempleo-bpc" className={inp} type="number" min="0" value={bpc} onChange={e => setBpc(e.target.value)} />
          </div>
        </div>
        <label className="flex items-center gap-2 cursor-pointer">
          <input type="checkbox" checked={familia} onChange={e => setFamilia(e.target.checked)} className="accent-accent" />
          <span className="font-mono text-xs text-ink-muted">Casado/a, en concubinato o con familiares a cargo (+20%, art. 7.10)</span>
        </label>
      </div>

      <div className="rounded border border-line bg-surface p-4 space-y-1">
        <p className="font-mono text-xs uppercase tracking-widest mb-3" style={{ color: "var(--color-cyan)" }}>// subsidio estimado</p>
        {!r ? (
          <p className="font-mono text-xs text-ink-muted">Ingresá al menos un salario.</p>
        ) : (
          <>
            <div className="flex justify-between items-baseline py-1.5 border-b border-line">
              <span className="font-mono text-xs text-ink-muted">Promedio mensual (6 meses)</span>
              <span className="font-mono text-sm text-ink">{fmt(r.promedio)}</span>
            </div>
            {r.meses.map(m => (
              <div key={m.mes} className="flex justify-between items-baseline py-1.5 border-b border-line">
                <span className="font-mono text-xs text-ink-muted">Mes {m.mes} · {Math.round(m.pct * 100)}% (tope {m.tope} BPC)</span>
                <span className="font-mono text-sm text-ink">{fmt(m.monto)}</span>
              </div>
            ))}
            <div className="flex justify-between items-baseline py-2 mt-1 border-t-2 border-accent">
              <span className="font-mono text-xs uppercase tracking-widest font-bold" style={{ color: "var(--color-accent)" }}>Total del período</span>
              <span className="font-mono text-xl font-bold" style={{ color: "var(--color-accent)", textShadow: "0 0 10px rgba(var(--accent-c),0.3)" }}>{fmt(r.total)}</span>
            </div>
          </>
        )}
      </div>
      <p className="font-mono text-xs text-ink-muted border-l border-line pl-3">
        Decreto-Ley 15.180: despido, 66/57/50/45/42/40% del promedio nominal de los seis meses anteriores (art. 7.1); suspensión total, 50% durante cuatro meses (arts. 6.1 y 7.2). Mínimo 1 BPC para 25 jornadas de 8 horas (art. 7.7); máximos de 11 a 6 BPC por despido y 8 BPC por suspensión (art. 7.8); suplemento del 20% (art. 7.10). Desde 2021 los topes se ajustan por BPC tras convertir los vigentes a 2020 (Ley 19.003 art. 1), por lo que los montos en pesos que publica el BPS pueden diferir levemente. No incluye jornaleros, trabajo reducido, extensiones ni requisitos de acceso.
      </p>
    </div>
  );
}
