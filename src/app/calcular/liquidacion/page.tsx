"use client";
import { useState, useMemo } from "react";
import Link from "next/link";
import { Fuente, NOTA_FRL, fechaCorta } from "@/components/Valores";
import { fmt } from "@/lib/calc";
import { APORTES, valorEn } from "@/lib/valores";
import { calcLiquidacion, type Antiguedad, type Egreso, type LiquidacionInputs as Inputs } from "@/lib/liquidacion";

const IN0: Inputs = {
  tipo: "despido",
  salario: "",
  ingreso: "",
  egreso: "",
  licAnterior: "0",
  descuentos: "",
};

const LABEL: Record<Egreso, string> = {
  despido: "Despido",
  otro: "Renuncia, jubilación, fallecimiento o acuerdo",
  malaconducta: "Despido por notoria mala conducta",
};

const plural = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`;
const fAntiguedad = (a: Antiguedad) =>
  [a.anios > 0 && plural(a.anios, "año", "años"), a.diasRestantes > 0 && plural(a.diasRestantes, "día", "días")].filter(Boolean).join(" y ");

const fFecha = (d: Date) => d.toISOString().slice(0, 10).split("-").reverse().join("/");

const inp = "w-full rounded border border-line bg-paper px-3 py-2 font-mono text-sm text-ink focus:outline-none focus:border-accent focus:shadow-[0_0_0_1px_rgba(var(--accent-c),0.2)] transition-all";
const lbl = "block font-mono text-xs uppercase tracking-wide text-ink-muted mb-1";

export default function LiquidacionPage() {
  const [s, setS] = useState<Inputs>(IN0);
  // descuentos: los que rigen a la fecha de egreso, salvo que se escriban a mano
  const tasas = valorEn(APORTES, s.egreso);
  const t = tasas?.valor;
  const auto = t ? String(Math.round((t.jubilatorio + t.fonasa.mas25Bpc.solo + t.frl) * 1000) / 1000) : "";
  const descuentos = s.descuentos || auto;
  const r = useMemo(() => calcLiquidacion({ ...s, descuentos }), [s, descuentos]);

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

      <section aria-labelledby="liquidacion-ambito" className="rounded border border-accent bg-accent-soft p-4 space-y-2 text-sm text-ink">
        <h2 id="liquidacion-ambito" className="font-mono text-xs font-bold uppercase tracking-widest text-accent">A quién se aplica</h2>
        <p>
          Solo a trabajadores de la actividad privada con <strong>sueldo mensual fijo</strong>.
        </p>
        <p>
          <strong>No contempla otros regímenes</strong>; para estos casos no uses el resultado:
        </p>
        <ul className="list-disc space-y-1 pl-5">
          <li>Jornaleros y destajistas: la indemnización depende de los jornales trabajados cada año (Ley 10.570 art. 1 y Ley 12.597 arts. 1 a 4).</li>
          <li>Trabajo doméstico: tiene derecho a indemnización desde los 90 días corridos de iniciada la relación (Ley 18.065 art. 7).</li>
          <li>Zafrales, contratados para tareas transitorias y obreros a domicilio (Ley 10.570 art. 1), rurales, y remuneración variable.</li>
          <li>Despidos con indemnización especial (embarazo, enfermedad, accidente) o abusivos.</li>
        </ul>
      </section>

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
            <input id="liquidacion-6" className={inp} type="number" min="0" max="100" step="0.1" placeholder={auto} value={s.descuentos} onChange={e => set("descuentos", e.target.value)} />
            <p className="font-mono text-xs text-ink-muted mt-1">Para el salario vacacional, que se calcula sobre el líquido.{t && ` Vacío usa ${auto.replace(".", ",")}%: jubilación, FONASA sin cónyuge ni hijos y FRL a la fecha de egreso, sin IRPF.`}</p>
            {tasas && <p className="font-mono text-xs text-ink-muted mt-1">Tasas fijadas por ley: <Fuente v={tasas} />. {NOTA_FRL}</p>}
            {s.egreso && !tasas && !s.descuentos && <p role="status" className="font-mono text-xs text-ink border-l-2 border-accent pl-3 mt-2">No hay tasas de aportes revisadas para el {fechaCorta(s.egreso)}: escribí el porcentaje de descuentos.</p>}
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
              ["Antigüedad", fAntiguedad(r.ant)],
              s.tipo === "despido" && [`Indemnización por despido (${plural(r.mesesIndemnizacion, "mes", "meses")})`, fmt(r.indemnizacion)],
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

      <p className="nota-calc">
        La antigüedad se cuenta por aniversarios de calendario y el día del egreso cuenta como trabajado. Indemnización: un mes de remuneración por año o fracción, con máximo de seis (Ley 10.489 art. 4); no corresponde por notoria mala conducta (Ley 12.597 art. 10). La ley limita a tres meses a quien tiene derecho a jubilación (art. 4, con la definición del art. 5 de la Ley 12.597): no se aplica aquí. La jurisprudencia suele integrar la base con las incidencias de aguinaldo, licencia y salario vacacional; ingresalas en el salario si corresponde. Aguinaldo: 1/12 de lo percibido desde el 1/12 o el 1/6 anterior (Ley 12.840). Licencia: 20 días anuales y, con más de cinco años de antigüedad, un día más por cada cuatro años (Ley 12.590 arts. 1-2), jornal = sueldo/30 (art. 10), pago de lo no gozado al egreso (art. 9). Salario vacacional: 100% del jornal líquido (Ley 16.101 art. 4). Uruguay no tiene preaviso legal general. Montos nominales salvo el salario vacacional.
      </p>
    </div>
  );
}
