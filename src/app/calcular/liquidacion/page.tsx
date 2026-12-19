"use client";
import { useState, useMemo } from "react";
import Link from "next/link";
import { fmt } from "@/lib/calc";

type Egreso = "despido" | "otro" | "malaconducta";

interface Inputs {
  tipo: Egreso;
  salario: string;
  ingreso: string;
  egreso: string;
  licAnterior: string;
  descuentos: string;
}

const IN0: Inputs = {
  tipo: "despido",
  salario: "",
  ingreso: "",
  egreso: "",
  licAnterior: "0",
  descuentos: "19.6",
};

const DIA = 86400000;

function parseFecha(v: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v);
  return m ? new Date(Date.UTC(+m[1], +m[2] - 1, +m[3])) : null;
}

/** Días corridos entre dos fechas, ambas incluidas. */
function diasIncl(a: Date, b: Date): number {
  return Math.round((b.getTime() - a.getTime()) / DIA) + 1;
}

function calcLiquidacion(i: Inputs) {
  const sal = parseFloat(i.salario) || 0;
  const ing = parseFecha(i.ingreso);
  const egr = parseFecha(i.egreso);
  if (!sal || !ing || !egr || egr < ing) return null;

  const diasAnt = diasIncl(ing, egr);
  const añosAnt = diasAnt / 365.25;
  const jornal = sal / 30; // Ley 12.590 art. 10 A)
  const desc = Math.min(100, Math.max(0, parseFloat(i.descuentos) || 0)) / 100;

  // Indemnización por despido: un mes por año o fracción, máximo seis (Ley 10.489 art. 4)
  const añosComputables = Math.min(6, Math.ceil(añosAnt - 1e-9));
  const indemnizacion = i.tipo === "despido" ? sal * añosComputables : 0;

  // Aguinaldo: 1/12 de lo percibido desde el 1/12 o 1/6 anterior (Ley 12.840 arts. 2-3)
  const y = egr.getUTCFullYear(), mo = egr.getUTCMonth();
  let iniAg = mo >= 11 ? new Date(Date.UTC(y, 11, 1)) : mo >= 5 ? new Date(Date.UTC(y, 5, 1)) : new Date(Date.UTC(y - 1, 11, 1));
  if (iniAg < ing) iniAg = ing;
  const diasAg = diasIncl(iniAg, egr);
  const aguinaldo = i.tipo === "malaconducta" ? 0 : (sal * diasAg / 30) / 12;

  // Licencia generada en el año del egreso (Ley 12.590 arts. 1, 2 y 4)
  const añosCompletos = Math.floor(añosAnt);
  const diasExtra = añosCompletos >= 5 ? Math.floor((añosCompletos - 1) / 4) : 0;
  const diasAnuales = 20 + diasExtra;
  let iniAño = new Date(Date.UTC(y, 0, 1));
  if (iniAño < ing) iniAño = ing;
  const diasAñoEgr = diasIncl(iniAño, egr);
  const diasAño = (Date.UTC(y + 1, 0, 1) - Date.UTC(y, 0, 1)) / DIA;
  const licGenerada = Math.round((diasAnuales * diasAñoEgr / diasAño) * 100) / 100;
  const licAnterior = Math.max(0, parseFloat(i.licAnterior) || 0);
  const diasLic = licGenerada + licAnterior;
  const licencia = jornal * diasLic;
  // Salario vacacional: 100% del jornal líquido (Ley 16.101 art. 4)
  const salVacacional = jornal * (1 - desc) * diasLic;

  const total = indemnizacion + aguinaldo + licencia + salVacacional;
  return { diasAnt, añosAnt, añosComputables, indemnizacion, iniAg, diasAg, aguinaldo, diasAnuales, licGenerada, licAnterior, diasLic, licencia, salVacacional, total, desc };
}

const LABEL: Record<Egreso, string> = {
  despido: "Despido",
  otro: "Renuncia, jubilación, fallecimiento o acuerdo",
  malaconducta: "Despido por notoria mala conducta",
};

const fFecha = (d: Date) => d.toISOString().slice(0, 10).split("-").reverse().join("/");

const inp = "w-full rounded border border-line bg-paper px-3 py-2 font-mono text-sm text-ink focus:outline-none focus:border-accent focus:shadow-[0_0_0_1px_rgba(var(--accent-c),0.2)] transition-all";
const lbl = "block font-mono text-xs uppercase tracking-wide text-ink-muted mb-1";

export default function LiquidacionPage() {
  const [s, setS] = useState<Inputs>(IN0);
  const r = useMemo(() => calcLiquidacion(s), [s]);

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
        <p className="font-mono text-xs text-ink-muted mt-0.5">Trabajador mensual · Leyes 10.489, 12.590, 12.840 y 16.101</p>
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
            <label htmlFor="liquidacion-5" className={lbl}>Licencia del año anterior sin gozar (días)</label>
            <input id="liquidacion-5" className={inp} type="number" min="0" placeholder="0" value={s.licAnterior} onChange={e => set("licAnterior", e.target.value)} />
          </div>
          <div>
            <label htmlFor="liquidacion-6" className={lbl}>Descuentos personales (%)</label>
            <input id="liquidacion-6" className={inp} type="number" min="0" max="100" step="0.1" value={s.descuentos} onChange={e => set("descuentos", e.target.value)} />
            <p className="font-mono text-xs text-ink-muted mt-1">Para el salario vacacional, que se calcula sobre el líquido. 19,6% = jubilación 15% + FONASA 4,5% + FRL 0,1% (sin IRPF).</p>
          </div>
        </div>

      </div>

      <div className="rounded border border-line bg-surface p-4 space-y-1">
        <p className="font-mono text-xs uppercase tracking-widest mb-3" style={{ color: "var(--color-cyan)" }}>// liquidación</p>

        {!r ? (
          <p className="font-mono text-xs text-ink-muted">Completá los datos para ver el cálculo.</p>
        ) : (
          <>
            {[
              ["Antigüedad", `${r.diasAnt} días (${r.añosAnt.toFixed(2)} años)`],
              s.tipo === "despido" && [`Indemnización por despido (${r.añosComputables} ${r.añosComputables === 1 ? "mes" : "meses"})`, fmt(r.indemnizacion)],
              s.tipo !== "malaconducta" && [`Aguinaldo proporcional (desde ${fFecha(r.iniAg)}, ${r.diasAg} días)`, fmt(r.aguinaldo)],
              [`Licencia no gozada (${r.licGenerada.toFixed(2)} del año${r.licAnterior ? ` + ${r.licAnterior} anteriores` : ""} · ${r.diasAnuales} días/año)`, fmt(r.licencia)],
              [`Salario vacacional (líquido, ${(100 - r.desc * 100).toFixed(1)}%)`, fmt(r.salVacacional)],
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
        Indemnización: un mes de remuneración por año o fracción, con máximo de seis (Ley 10.489 art. 4); no corresponde por notoria mala conducta (Ley 12.597 art. 10). La ley limita a tres meses a quien tiene derecho a jubilación (art. 4, con la definición del art. 5 de la Ley 12.597): no se aplica aquí. La jurisprudencia suele integrar la base con las incidencias de aguinaldo, licencia y salario vacacional; ingresalas en el salario si corresponde. Aguinaldo: 1/12 de lo percibido desde el 1/12 o el 1/6 anterior (Ley 12.840). Licencia: 20 días anuales más uno cada cuatro años desde el quinto (Ley 12.590 arts. 1-2), jornal = sueldo/30 (art. 10), pago de lo no gozado al egreso (art. 9). Salario vacacional: 100% del jornal líquido (Ley 16.101 art. 4). Uruguay no tiene preaviso legal general. Montos nominales salvo el salario vacacional; no incluye trabajadores jornaleros ni regímenes especiales (domésticos, rurales, despido abusivo, embarazo, enfermedad, etc.).
      </p>
    </div>
  );
}
