"use client";
import { useState, useMemo } from "react";
import Link from "next/link";
import { fmt, fmtN } from "@/lib/calc";

const inp = "w-full rounded border border-line bg-paper px-3 py-2 font-mono text-sm text-ink focus:outline-none focus:border-accent focus:shadow-[0_0_0_1px_rgba(var(--accent-c),0.2)] transition-all";
const lbl = "block font-mono text-xs uppercase tracking-wide text-ink-muted mb-1";

export default function HorasExtraPage() {
  const [salario, setSalario] = useState("");
  const [horasMes, setHorasMes] = useState("200");
  const [exDiurnas, setExDiurnas] = useState("");
  const [exNocturnas, setExNocturnas] = useState("");
  const [feriado, setFeriado] = useState("");
  const [exFeriado, setExFeriado] = useState("");

  const r = useMemo(() => {
    const S = parseFloat(salario) || 0;
    const hm = parseFloat(horasMes) || 200;
    if (!S || !hm) return null;

    const vh = S / hm; // valor hora ordinaria
    const nExD = parseFloat(exDiurnas) || 0;
    const nExN = parseFloat(exNocturnas) || 0;
    const nFer = parseFloat(feriado) || 0;
    const nExF = parseFloat(exFeriado) || 0;

    const montoExD = nExD * vh * 1.5;    // extra diurna: +50%
    const montoExN = nExN * vh * 1.75;   // extra nocturna: +75%
    const montoFer = nFer * vh * 2;      // feriado: +100%
    const montoExF = nExF * vh * 2.5;    // extra en feriado: +150%
    const total = montoExD + montoExN + montoFer + montoExF;

    return { vh, montoExD, montoExN, montoFer, montoExF, total, nExD, nExN, nFer, nExF };
  }, [salario, horasMes, exDiurnas, exNocturnas, feriado, exFeriado]);

  return (
    <div className="mx-auto max-w-reading space-y-6">
      <div className="relative pl-4 border-l-2 border-accent">
        <Link href="/calcular" className="font-mono text-xs text-ink-muted hover:text-accent transition-colors">← calculadoras</Link>
        <h1 className="font-mono text-2xl font-bold mt-1" style={{ color: "var(--color-accent)", textShadow: "0 0 12px rgba(var(--accent-c),0.4)" }}>
          Horas extra
        </h1>
        <p className="font-mono text-xs text-ink-muted mt-0.5">Recargos: diurnas 50% · nocturnas 75% · feriado 100% — Ley 5.350</p>
      </div>

      <div className="rounded border border-line bg-surface p-4 space-y-4">
        <p className="font-mono text-xs uppercase tracking-widest" style={{ color: "var(--color-cyan)" }}>// datos base</p>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="horas-extra-1" className={lbl}>Salario mensual ($)</label>
            <input id="horas-extra-1" className={inp} type="number" min="0" placeholder="0" value={salario} onChange={e => setSalario(e.target.value)} />
          </div>
          <div>
            <label htmlFor="horas-extra-2" className={lbl}>Horas ordinarias al mes</label>
            <input id="horas-extra-2" className={inp} type="number" min="1" placeholder="200" value={horasMes} onChange={e => setHorasMes(e.target.value)} />
          </div>
        </div>
        {r && (
          <p className="font-mono text-xs text-ink-muted">
            Valor hora ordinaria: <span style={{ color: "var(--color-accent)" }}>{fmt(r.vh)}</span>
          </p>
        )}
      </div>

      <div className="rounded border border-line bg-surface p-4 space-y-4">
        <p className="font-mono text-xs uppercase tracking-widest" style={{ color: "var(--color-cyan)" }}>// horas a liquidar</p>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="horas-extra-3" className={lbl}>Horas extra diurnas (+50%)</label>
            <input id="horas-extra-3" className={inp} type="number" min="0" step="0.5" placeholder="0" value={exDiurnas} onChange={e => setExDiurnas(e.target.value)} />
          </div>
          <div>
            <label htmlFor="horas-extra-4" className={lbl}>Horas extra nocturnas (+75%)</label>
            <input id="horas-extra-4" className={inp} type="number" min="0" step="0.5" placeholder="0" value={exNocturnas} onChange={e => setExNocturnas(e.target.value)} />
          </div>
          <div>
            <label htmlFor="horas-extra-5" className={lbl}>Horas en feriado (+100%)</label>
            <input id="horas-extra-5" className={inp} type="number" min="0" step="0.5" placeholder="0" value={feriado} onChange={e => setFeriado(e.target.value)} />
          </div>
          <div>
            <label htmlFor="horas-extra-6" className={lbl}>Horas extra en feriado (+150%)</label>
            <input id="horas-extra-6" className={inp} type="number" min="0" step="0.5" placeholder="0" value={exFeriado} onChange={e => setExFeriado(e.target.value)} />
          </div>
        </div>
      </div>

      <div className="rounded border border-line bg-surface p-4 space-y-1">
        <p className="font-mono text-xs uppercase tracking-widest mb-3" style={{ color: "var(--color-cyan)" }}>// resultado</p>
        {!r ? (
          <p className="font-mono text-xs text-ink-muted">Ingresá el salario y las horas.</p>
        ) : (
          <>
            {[
              r.nExD > 0 && [`${fmtN(r.nExD, 1)}h extra diurnas (×1.5)`, fmt(r.montoExD)],
              r.nExN > 0 && [`${fmtN(r.nExN, 1)}h extra nocturnas (×1.75)`, fmt(r.montoExN)],
              r.nFer > 0 && [`${fmtN(r.nFer, 1)}h feriado (×2)`, fmt(r.montoFer)],
              r.nExF > 0 && [`${fmtN(r.nExF, 1)}h extra feriado (×2.5)`, fmt(r.montoExF)],
            ].filter((x): x is string[] => !!x).map(([l, v]) => (
              <div key={l} className="flex justify-between items-baseline py-1.5 border-b border-line last:border-0">
                <span className="font-mono text-xs text-ink-muted">{l}</span>
                <span className="font-mono text-sm text-ink">{v}</span>
              </div>
            ))}
            <div className="flex justify-between items-baseline py-2 mt-1 border-t-2 border-accent">
              <span className="font-mono text-xs uppercase tracking-widest font-bold" style={{ color: "var(--color-accent)" }}>Total horas extra</span>
              <span className="font-mono text-xl font-bold" style={{ color: "var(--color-accent)", textShadow: "0 0 10px rgba(var(--accent-c),0.3)" }}>{fmt(r.total)}</span>
            </div>
          </>
        )}
      </div>
      <p className="font-mono text-xs text-ink-muted border-l border-line pl-3">
        Ley 5.350 y Decreto 550/009. Las 200h mensuales corresponden a jornada diurna 8h/día.
      </p>
    </div>
  );
}
