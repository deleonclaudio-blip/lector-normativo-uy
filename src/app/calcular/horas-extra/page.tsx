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
  const [pctNoct, setPctNoct] = useState("20");
  const [exFeriado, setExFeriado] = useState("");

  const r = useMemo(() => {
    const S = parseFloat(salario) || 0;
    const hm = parseFloat(horasMes) || 200;
    if (!S || !hm) return null;

    const vh = S / hm; // valor hora ordinaria
    const nExD = parseFloat(exDiurnas) || 0;
    const nExN = parseFloat(exNocturnas) || 0;
    const pN = Math.max(20, parseFloat(pctNoct) || 20) / 100; // Ley 19.313 art. 3: mínimo 20%
    const nExF = parseFloat(exFeriado) || 0;

    const montoExD = nExD * vh * 2;      // extra en día hábil: +100% (Ley 15.996 art. 1)
    const montoExF = nExF * vh * 2.5;    // extra en feriado o descanso: +150% (Ley 15.996 art. 1)
    const montoExN = nExN * vh * pN;     // sobretasa nocturna sobre horas nocturnas (Ley 19.313)
    const total = montoExD + montoExN + montoExF;

    return { vh, montoExD, montoExN, montoExF, total, nExD, nExN, nExF, pN };
  }, [salario, horasMes, exDiurnas, exNocturnas, pctNoct, exFeriado]);

  return (
    <div className="mx-auto max-w-reading space-y-6">
      <div className="relative pl-4 border-l-2 border-accent">
        <Link href="/calcular" className="font-mono text-xs text-ink-muted hover:text-accent transition-colors">← calculadoras</Link>
        <h1 className="font-mono text-2xl font-bold mt-1" style={{ color: "var(--color-accent)", textShadow: "0 0 12px rgba(var(--accent-c),0.4)" }}>
          Horas extra
        </h1>
        <p className="font-mono text-xs text-ink-muted mt-0.5">Recargos: día hábil 100% · feriado o descanso 150% — Ley 15.996 · nocturnidad mín. 20% — Ley 19.313</p>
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
            <label htmlFor="horas-extra-3" className={lbl}>Horas extra en día hábil (+100%)</label>
            <input id="horas-extra-3" className={inp} type="number" min="0" step="0.5" placeholder="0" value={exDiurnas} onChange={e => setExDiurnas(e.target.value)} />
          </div>
          <div>
            <label htmlFor="horas-extra-4" className={lbl}>Horas nocturnas trabajadas</label>
            <input id="horas-extra-4" className={inp} type="number" min="0" step="0.5" placeholder="0" value={exNocturnas} onChange={e => setExNocturnas(e.target.value)} />
          </div>
          <div>
            <label htmlFor="horas-extra-5" className={lbl}>Sobretasa nocturna (%)</label>
            <input id="horas-extra-5" className={inp} type="number" min="20" step="1" value={pctNoct} onChange={e => setPctNoct(e.target.value)} />
          </div>
          <div>
            <label htmlFor="horas-extra-6" className={lbl}>Horas extra en feriado o día de descanso (+150%)</label>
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
              r.nExD > 0 && [`${fmtN(r.nExD, 1)} h extra en día hábil (×2)`, fmt(r.montoExD)],
              r.nExF > 0 && [`${fmtN(r.nExF, 1)} h extra en feriado o descanso (×2,5)`, fmt(r.montoExF)],
              r.nExN > 0 && [`Sobretasa nocturna ${fmtN(r.nExN, 1)} h (+${Math.round(r.pN * 100)}%)`, fmt(r.montoExN)],
            ].filter((x): x is string[] => !!x).map(([l, v]) => (
              <div key={l} className="flex justify-between items-baseline py-1.5 border-b border-line last:border-0">
                <span className="font-mono text-xs text-ink-muted">{l}</span>
                <span className="font-mono text-sm text-ink">{v}</span>
              </div>
            ))}
            <div className="flex justify-between items-baseline py-2 mt-1 border-t-2 border-accent">
              <span className="font-mono text-xs uppercase tracking-widest font-bold" style={{ color: "var(--color-accent)" }}>Total adicional</span>
              <span className="font-mono text-xl font-bold" style={{ color: "var(--color-accent)", textShadow: "0 0 10px rgba(var(--accent-c),0.3)" }}>{fmt(r.total)}</span>
            </div>
          </>
        )}
      </div>
      <p className="font-mono text-xs text-ink-muted border-l border-line pl-3">
        Ley 15.996 art. 1: recargo del 100% en días hábiles y del 150% en feriados o días de descanso, sobre el valor hora de los días laborales; fracciones menores de 30 minutos se computan como media hora y las mayores como una hora (art. 2). Ley 19.313 arts. 3-4: sobretasa nocturna mínima del 20% (o la mayor del laudo) cuando se trabajan más de cinco horas consecutivas en horario nocturno. El valor hora depende del laudo y de la jornada: 200 horas equivale a 25 jornadas de 8 horas. No incluye el pago por trabajar en feriados pagos.
      </p>
    </div>
  );
}
