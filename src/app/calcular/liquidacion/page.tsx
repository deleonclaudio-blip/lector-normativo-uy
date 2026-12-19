"use client";
import { useState, useMemo } from "react";
import Link from "next/link";
import { fmt, monthDiff } from "@/lib/calc";

type Egreso = "despido" | "renuncia" | "acuerdo" | "fallecimiento";

interface Inputs {
  tipo: Egreso;
  salario: string;
  ingreso: string;
  egreso: string;
  diasLicGozados: string;
  pagoPreaviso: boolean;
  bpc: string;
}

const IN0: Inputs = {
  tipo: "despido",
  salario: "",
  ingreso: "",
  egreso: "",
  diasLicGozados: "0",
  pagoPreaviso: true,
  bpc: "6864",
};

function calc(i: Inputs) {
  const sal = parseFloat(i.salario) || 0;
  const bpc = parseFloat(i.bpc) || 6864;
  if (!sal || !i.ingreso || !i.egreso) return null;
  const ing = new Date(i.ingreso);
  const egr = new Date(i.egreso);
  if (egr <= ing) return null;

  const jornal = sal / 25;
  const mesesAnt = monthDiff(ing, egr);
  const añosAnt = mesesAnt / 12;

  // Indemnización
  let indemnizacion = 0;
  if (i.tipo === "despido" || i.tipo === "fallecimiento") {
    indemnizacion = sal * Math.min(añosAnt, 6);
  } else if (i.tipo === "acuerdo") {
    indemnizacion = sal * Math.min(añosAnt, 6) * 0.5;
  }

  // Preaviso sustituto (solo despido; en fallecimiento no aplica)
  let diasPreaviso = 0;
  let preaviso = 0;
  if ((i.tipo === "despido") && i.pagoPreaviso) {
    diasPreaviso = mesesAnt < 6 ? 15 : 30;
    preaviso = jornal * diasPreaviso;
  }

  // Aguinaldo proporcional (Ley 10.489)
  const mes = egr.getMonth(); // 0=enero
  const inicioSem = mes < 6 ? new Date(egr.getFullYear(), 0, 1) : new Date(egr.getFullYear(), 6, 1);
  const mesesSem = Math.max(1, monthDiff(inicioSem, egr) + 1);
  const aguinaldo = (sal / 6) * Math.min(mesesSem, 6);

  // Licencia proporcional (20 días hábiles anuales)
  const inicioAño = new Date(egr.getFullYear(), 0, 1);
  const mesesAño = Math.max(1, monthDiff(inicioAño, egr) + 1);
  const diasDevengados = Math.floor(20 * mesesAño / 12);
  const diasGozados = Math.max(0, parseInt(i.diasLicGozados) || 0);
  const diasLicPagar = Math.max(0, diasDevengados - diasGozados);
  const licencia = jornal * diasLicPagar;
  const salVacacional = licencia; // 100%

  const total = indemnizacion + preaviso + aguinaldo + licencia + salVacacional;

  return { indemnizacion, diasPreaviso, preaviso, mesesSem, aguinaldo, diasDevengados, diasLicPagar, licencia, salVacacional, total, mesesAnt, añosAnt };
}

const LABEL: Record<Egreso, string> = {
  despido: "Despido",
  renuncia: "Renuncia",
  acuerdo: "Acuerdo (Ley 19.133)",
  fallecimiento: "Fallecimiento",
};

const inp = "w-full rounded border border-line bg-paper px-3 py-2 font-mono text-sm text-ink focus:outline-none focus:border-accent focus:shadow-[0_0_0_1px_rgba(var(--accent-c),0.2)] transition-all";
const lbl = "block font-mono text-xs uppercase tracking-wide text-ink-muted mb-1";

export default function LiquidacionPage() {
  const [s, setS] = useState<Inputs>(IN0);
  const r = useMemo(() => calc(s), [s]);

  function set(k: keyof Inputs, v: string | boolean) {
    setS((p) => ({ ...p, [k]: v }));
  }

  return (
    <div className="mx-auto max-w-reading space-y-6">
      <div className="relative pl-4 border-l-2 border-accent">
        <Link href="/calcular" className="font-mono text-xs text-ink-muted hover:text-accent transition-colors">← calculadoras</Link>
        <h1 className="font-mono text-2xl font-bold mt-1" style={{ color: "var(--color-accent)", textShadow: "0 0 12px rgba(var(--accent-c),0.4)" }}>
          Liquidación de egreso
        </h1>
        <p className="font-mono text-xs text-ink-muted mt-0.5">Ley 10.489 y mod.</p>
      </div>

      <div className="rounded border border-line bg-surface p-4 space-y-4">
        <p className="font-mono text-xs uppercase tracking-widest" style={{ color: "var(--color-cyan)" }}>// datos</p>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="liquidacion-1" className={lbl}>Tipo de egreso</label>
            <select id="liquidacion-1" className={inp} value={s.tipo} onChange={e => set("tipo", e.target.value as Egreso)}>
              {(Object.keys(LABEL) as Egreso[]).map(k => <option key={k} value={k}>{LABEL[k]}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="liquidacion-2" className={lbl}>Salario mensual ($)</label>
            <input id="liquidacion-2" className={inp} type="number" min="0" placeholder="0" value={s.salario} onChange={e => set("salario", e.target.value)} />
          </div>
          <div>
            <label htmlFor="liquidacion-3" className={lbl}>Fecha de ingreso</label>
            <input id="liquidacion-3" className={inp} type="date" value={s.ingreso} onChange={e => set("ingreso", e.target.value)} />
          </div>
          <div>
            <label htmlFor="liquidacion-4" className={lbl}>Fecha de egreso</label>
            <input id="liquidacion-4" className={inp} type="date" value={s.egreso} onChange={e => set("egreso", e.target.value)} />
          </div>
          <div>
            <label htmlFor="liquidacion-5" className={lbl}>Días de licencia gozados (año corriente)</label>
            <input id="liquidacion-5" className={inp} type="number" min="0" max="20" placeholder="0" value={s.diasLicGozados} onChange={e => set("diasLicGozados", e.target.value)} />
          </div>
          <div>
            <label htmlFor="liquidacion-6" className={lbl}>BPC vigente ($)</label>
            <input id="liquidacion-6" className={inp} type="number" min="0" placeholder="6864" value={s.bpc} onChange={e => set("bpc", e.target.value)} />
          </div>
        </div>

        {s.tipo === "despido" && (
          <label className="flex items-center gap-2 cursor-pointer">
            <input type="checkbox" checked={s.pagoPreaviso} onChange={e => set("pagoPreaviso", e.target.checked)}
              className="accent-accent" />
            <span className="font-mono text-xs text-ink-muted">Pagar preaviso sustituto (no se otorgó preaviso)</span>
          </label>
        )}
      </div>

      <div className="rounded border border-line bg-surface p-4 space-y-1">
        <p className="font-mono text-xs uppercase tracking-widest mb-3" style={{ color: "var(--color-cyan)" }}>// liquidación</p>

        {!r ? (
          <p className="font-mono text-xs text-ink-muted">Completá los datos para ver el cálculo.</p>
        ) : (
          <>
            {[
              ["Antigüedad", `${r.mesesAnt} meses (${r.añosAnt.toFixed(2)} años)`],
              r.indemnizacion > 0 && ["Indemnización" + (s.tipo === "acuerdo" ? " (50%)" : ""), fmt(r.indemnizacion)],
              r.preaviso > 0 && [`Preaviso sustituto (${r.diasPreaviso} días)`, fmt(r.preaviso)],
              [`Aguinaldo proporcional (${r.mesesSem} meses del semestre)`, fmt(r.aguinaldo)],
              [`Licencia proporcional (${r.diasLicPagar} días)`, fmt(r.licencia)],
              [`Salario vacacional (100% de licencia)`, fmt(r.salVacacional)],
            ].filter((x): x is string[] => !!x).map(([l, v]) => (
              <div key={l as string} className="flex justify-between items-baseline py-1.5 border-b border-line last:border-0">
                <span className="font-mono text-xs text-ink-muted">{l as string}</span>
                <span className="font-mono text-sm text-ink">{v as string}</span>
              </div>
            ))}
            <div className="flex justify-between items-baseline py-2 mt-1 border-t-2 border-accent">
              <span className="font-mono text-xs uppercase tracking-widest font-bold" style={{ color: "var(--color-accent)" }}>Total</span>
              <span className="font-mono text-xl font-bold" style={{ color: "var(--color-accent)", textShadow: "0 0 10px rgba(var(--accent-c),0.3)" }}>{fmt(r.total)}</span>
            </div>
          </>
        )}
      </div>

      <p className="font-mono text-xs text-ink-muted border-l border-line pl-3">
        Cálculo orientativo. Jornal = salario/25. Licencia mínima legal: 20 días hábiles anuales. Verificar laudos y categorías aplicables.
      </p>
    </div>
  );
}
