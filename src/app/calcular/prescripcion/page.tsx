"use client";
import { useState, useMemo, useEffect } from "react";
import Link from "next/link";
import { pos, hoyLocal } from "@/lib/calc";

const inp = "w-full rounded border border-line bg-paper px-3 py-2 font-mono text-sm text-ink focus:outline-none focus:border-accent focus:shadow-[0_0_0_1px_rgba(var(--accent-c),0.2)] transition-all";
const lbl = "block font-mono text-xs uppercase tracking-wide text-ink-muted mb-1";

// ── Calculadora de acciones (modo general) ──────────────────────────────────

interface Accion {
  label: string;
  grupo: string;
  anios?: number;
  meses?: number;
  desde: string;
  fuente: string;
}

const ACCIONES: Accion[] = [
  // Civil
  { grupo: "Civil — general",    label: "Acción personal ordinaria",            anios: 20, desde: "fecha del hecho",          fuente: "CC art. 1216" },
  { grupo: "Civil — general",    label: "Responsabilidad extracontractual",     anios: 4,  desde: "fecha del hecho dañoso",    fuente: "CC art. 1332" },
  { grupo: "Civil — general",    label: "Acción de nulidad relativa",           anios: 4,  desde: "fecha del acto",            fuente: "CC art. 1565" },
  { grupo: "Civil — general",    label: "Acción redhibitoria (vicios ocultos)", meses: 6,  desde: "fecha de entrega del bien", fuente: "CC art. 1733" },
  { grupo: "Civil — general",    label: "Acción quanti minoris",                anios: 1,  desde: "fecha de entrega del bien", fuente: "CC art. 1733" },
  { grupo: "Civil — créditos",   label: "Letra de cambio / pagaré",            anios: 3,  desde: "vencimiento del título",    fuente: "Decreto-Ley 14.701 art. 108" },
  { grupo: "Civil — créditos",   label: "Cheque (acción de regreso)",           anios: 2,  desde: "fecha del protesto",        fuente: "Decreto-Ley 14.412 art. 44" },
  // Laboral
  { grupo: "Laboral",            label: "Créditos laborales (Ley 18.572)",     anios: 2,  desde: "fecha de cese",             fuente: "Ley 18.572 art. 29" },
  { grupo: "Laboral",            label: "Accidentes de trabajo (BPS)",          anios: 2,  desde: "fecha del accidente",       fuente: "Ley 16.074 art. 55" },
  // Penal (CP arts. 117 y 118, texto verificado en IMPO)
  { grupo: "Penal",              label: "Penitenciaría, máximo de más de 20 años", anios: 20, desde: "fecha del delito", fuente: "CP art. 117 num. 1 lit. a" },
  { grupo: "Penal",              label: "Penitenciaría, máximo de más de 10 hasta 20 años", anios: 15, desde: "fecha del delito", fuente: "CP art. 117 num. 1 lit. b" },
  { grupo: "Penal",              label: "Penitenciaría, máximo de más de 2 hasta 10 años", anios: 10, desde: "fecha del delito", fuente: "CP art. 117 num. 1 lit. c" },
  { grupo: "Penal",              label: "Prisión, multa o inhabilitación absoluta", anios: 4, desde: "fecha del delito", fuente: "CP art. 117 num. 2" },
  { grupo: "Penal",              label: "Inhabilitación especial o suspensión", anios: 2, desde: "fecha del delito", fuente: "CP art. 117 num. 3" },
  { grupo: "Penal",              label: "Faltas", meses: 6, desde: "fecha del hecho", fuente: "CP art. 118 (red. Ley 19.120)" },
  // Contencioso-administrativo
  { grupo: "Contencioso-adm.",   label: "Acción de nulidad ante TCA",          anios: 1,  desde: "notificación del acto",     fuente: "Ley 15.869 art. 9 (previa gestión 60 días)" },
];

const GRUPOS = [...new Set(ACCIONES.map(a => a.grupo))];

// ── Calculadora art. 117 CP ─────────────────────────────────────────────────

interface TramoCP117 {
  anios?: number;
  meses?: number;
  /** cómo se cita: "art. 117 num. 1 lit. c" */
  cita: string;
  desc: string;
}

/**
 * Plazo de prescripción según los arts. 117 y 118 CP (texto verificado en IMPO), por la pena máxima del tipo.
 * La penitenciaría va de 2 a 30 años; con un máximo de 2 años o menos la pena es de prisión (o multa): 4 años.
 * La inhabilitación especial (2 años) no se deduce de los años de pena: está en la tabla de referencia.
 */
function tramoArt117(esFalta: boolean, penaMaxAnios: number): TramoCP117 | null {
  if (esFalta) return { meses: 6, cita: "art. 118", desc: "Faltas" };
  if (penaMaxAnios <= 0) return null;
  if (penaMaxAnios > 20) return { anios: 20, cita: "art. 117 num. 1 lit. a", desc: "Penitenciaría con máximo de más de 20 años (hasta 30)" };
  if (penaMaxAnios > 10) return { anios: 15, cita: "art. 117 num. 1 lit. b", desc: "Penitenciaría con máximo de más de 10 hasta 20 años" };
  if (penaMaxAnios > 2) return { anios: 10, cita: "art. 117 num. 1 lit. c", desc: "Penitenciaría con máximo de más de 2 hasta 10 años" };
  return { anios: 4, cita: "art. 117 num. 2", desc: "Prisión o multa (máximo de 2 años o menos)" };
}

function plazoTexto(t: TramoCP117): string {
  if (t.meses) return `${t.meses} meses`;
  return `${t.anios} ${t.anios === 1 ? "año" : "años"}`;
}

// ── Helpers comunes ─────────────────────────────────────────────────────────

function addPeriod(date: Date, anios?: number, meses?: number): Date {
  const d = new Date(date);
  if (anios) d.setFullYear(d.getFullYear() + anios);
  if (meses) d.setMonth(d.getMonth() + meses);
  return d;
}

function fmtDate(d: Date) {
  return d.toLocaleDateString("es-UY", { day: "numeric", month: "long", year: "numeric" });
}

function diasRestantes(prescribe: Date): number {
  return Math.round((prescribe.getTime() - Date.now()) / 86400000);
}

// ── Componente ──────────────────────────────────────────────────────────────

type Modo = "accion" | "delito";

export default function PrescripcionPage() {
  const [modo, setModo] = useState<Modo>("accion");

  // Modo acción
  const [accionIdx, setAccionIdx]   = useState(0);
  const [fechaHecho, setFechaHecho] = useState("");

  // Modo delito — art. 117 CP
  const [esContravension, setEsContravension] = useState(false);
  const [penaMin, setPenaMin]       = useState("");
  const [penaMax, setPenaMax]       = useState("");
  const [fechaDelito, setFechaDelito] = useState("");
  // la fecha de hoy se pone en el navegador: la página se genera de antemano y la del servidor quedaría vieja
  useEffect(() => { const h = hoyLocal(); setFechaHecho(v => v || h); setFechaDelito(v => v || h); }, []);

  // ── Resultado modo acción ──────────────────────────────────────────────
  const accion = ACCIONES[accionIdx];
  const rAccion = useMemo(() => {
    if (!fechaHecho) return null;
    const base     = new Date(fechaHecho + "T12:00:00");
    const prescribe = addPeriod(base, accion.anios, accion.meses);
    const dias     = diasRestantes(prescribe);
    return { prescribe, dias, prescrita: dias < 0 };
  }, [fechaHecho, accionIdx, accion]);

  // ── Resultado modo delito ──────────────────────────────────────────────
  const rDelito = useMemo(() => {
    if (!fechaDelito) return null;
    const maxN = pos(penaMax);
    const tramo = tramoArt117(esContravension, esContravension ? 0 : maxN);
    if (!tramo) return null;
    const base     = new Date(fechaDelito + "T12:00:00");
    const prescribe = addPeriod(base, tramo.anios, tramo.meses);
    const dias     = diasRestantes(prescribe);
    return { prescribe, dias, prescrita: dias < 0, tramo };
  }, [fechaDelito, esContravension, penaMax]);

  // ── Render ─────────────────────────────────────────────────────────────
  const tabCls = (m: Modo) =>
    `px-4 py-2 font-mono text-xs uppercase tracking-widest rounded border transition-all cursor-pointer ${
      modo === m
        ? "border-accent bg-accent-soft text-accent font-bold"
        : "border-line text-ink-muted hover:border-accent hover:text-accent"
    }`;

  return (
    <div className="mx-auto max-w-reading space-y-6">
      {/* Encabezado */}
      <div className="relative pl-4 border-l-2 border-accent">
        <Link href="/calcular" className="font-mono text-xs text-ink-muted hover:text-accent transition-colors">← calculadoras</Link>
        <h1 className="font-mono text-2xl font-bold mt-1" style={{ color: "var(--color-accent)", textShadow: "0 0 12px rgba(var(--accent-c),0.4)" }}>
          Prescripción extintiva
        </h1>
        <p className="font-mono text-xs text-ink-muted mt-0.5">Civil · Laboral · Penal · Contencioso-administrativo</p>
      </div>

      {/* Selector de modo */}
      <div className="flex gap-2">
        <button className={tabCls("accion")} onClick={() => setModo("accion")}>Acciones</button>
        <button className={tabCls("delito")} onClick={() => setModo("delito")}>Delito — art. 117 CP</button>
      </div>

      {/* ── MODO ACCIONES ── */}
      {modo === "accion" && (
        <>
          <div className="rounded border border-line bg-surface p-4 space-y-4">
            <p className="font-mono text-xs uppercase tracking-widest" style={{ color: "var(--color-cyan)" }}>// acción</p>
            <div>
              <label htmlFor="prescripcion-1" className={lbl}>Tipo de acción</label>
              <select id="prescripcion-1" className={inp} value={accionIdx} onChange={e => setAccionIdx(Number(e.target.value))}>
                {GRUPOS.map(g => (
                  <optgroup key={g} label={g}>
                    {ACCIONES.map((a, i) => a.grupo === g ? (
                      <option key={i} value={i}>
                        {a.label} ({a.anios ? `${a.anios} años` : `${a.meses} meses`})
                      </option>
                    ) : null)}
                  </optgroup>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="prescripcion-2" className={lbl}>Fecha del {accion.desde}</label>
              <input id="prescripcion-2" className={inp} type="date" value={fechaHecho} onChange={e => setFechaHecho(e.target.value)} />
            </div>
            <div className="rounded p-3" style={{ background: "rgba(var(--cyan-c),0.04)", border: "1px solid rgba(var(--cyan-c),0.15)" }}>
              <p className="font-mono text-xs text-ink-muted">{accion.fuente}</p>
            </div>
          </div>

          <ResultBlock r={rAccion} plazoLabel={accion.anios ? `${accion.anios} años` : `${accion.meses} meses`} />

          <p className="font-mono text-xs text-ink-muted border-l border-line pl-3">
            No incluye causas de suspensión o interrupción (demanda judicial, reconocimiento de deuda). Verificar caso por caso.
          </p>
        </>
      )}

      {/* ── MODO DELITO — art. 117 CP ── */}
      {modo === "delito" && (
        <>
          <div className="rounded border border-line bg-surface p-4 space-y-4">
            <p className="font-mono text-xs uppercase tracking-widest" style={{ color: "var(--color-cyan)" }}>// prescripción del delito — CP art. 117</p>

            {/* Contravención vs delito */}
            <div className="flex items-center gap-3">
              <label className="relative inline-flex items-center cursor-pointer gap-2">
                <input
                  type="checkbox"
                  className="sr-only"
                  checked={esContravension}
                  onChange={e => setEsContravension(e.target.checked)}
                />
                <span
                  className="w-10 h-5 rounded-full border transition-all flex-shrink-0"
                  style={{
                    background: esContravension ? "var(--color-accent)" : "var(--color-surface-2)",
                    borderColor: esContravension ? "var(--color-accent)" : "var(--color-line)",
                  }}
                >
                  <span
                    className="block w-4 h-4 rounded-full bg-paper transition-all mt-0.5"
                    style={{ marginLeft: esContravension ? "22px" : "2px" }}
                  />
                </span>
                <span className="font-mono text-xs text-ink-muted">Es una falta (Libro III del CP)</span>
              </label>
            </div>

            {/* Pena prevista */}
            {!esContravension && (
              <div>
                <p className={lbl}>Pena prevista por el tipo penal</p>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="prescripcion-3" className="block font-mono text-xs text-ink-muted mb-1">Mínimo (años)</label>
                    <input id="prescripcion-3"
                      className={inp}
                      type="number"
                      min="0"
                      step="0.5"
                      placeholder="ej. 2"
                      value={penaMin}
                      onChange={e => setPenaMin(e.target.value)}
                    />
                  </div>
                  <div>
                    <label htmlFor="prescripcion-4" className="block font-mono text-xs text-ink-muted mb-1">Máximo (años) *</label>
                    <input id="prescripcion-4"
                      className={inp}
                      type="number"
                      min="0"
                      step="0.5"
                      placeholder="ej. 6"
                      value={penaMax}
                      onChange={e => setPenaMax(e.target.value)}
                    />
                  </div>
                </div>
                <p className="font-mono text-xs text-ink-muted mt-1.5">
                  * El plazo de prescripción se determina por la pena <span className="text-accent">máxima</span> del tipo penal.
                </p>
              </div>
            )}

            {/* Tramo aplicable */}
            {(esContravension || pos(penaMax) > 0) && (() => {
              const t = tramoArt117(esContravension, pos(penaMax) || 0);
              if (!t) return null;
              return (
                <div className="rounded p-3 space-y-1" style={{ background: "rgba(var(--accent-c),0.04)", border: "1px solid rgba(var(--accent-c),0.2)" }}>
                  <p className="font-mono text-xs" style={{ color: "var(--color-accent)" }}>
                    Tramo aplicable: CP {t.cita}
                  </p>
                  <p className="font-mono text-xs text-ink-muted">{t.desc}</p>
                  <p className="font-mono text-sm font-bold" style={{ color: "var(--color-accent)" }}>
                    Plazo: {plazoTexto(t)}
                  </p>
                </div>
              );
            })()}

            {/* Fecha del delito */}
            <div>
              <label htmlFor="prescripcion-5" className={lbl}>Fecha del delito</label>
              <input id="prescripcion-5" className={inp} type="date" value={fechaDelito} onChange={e => setFechaDelito(e.target.value)} />
            </div>

            {/* Referencia art. 117 */}
            <div className="rounded p-3" style={{ background: "rgba(var(--cyan-c),0.04)", border: "1px solid rgba(var(--cyan-c),0.15)" }}>
              <p className="font-mono text-xs text-ink-muted font-semibold mb-1" style={{ color: "var(--color-cyan)" }}>Código Penal arts. 117 y 118 — plazos</p>
              {[
                ["117 1 a", "Penitenciaría, máx. más de 20 años", "20 años"],
                ["117 1 b", "Penitenciaría, máx. más de 10 hasta 20", "15 años"],
                ["117 1 c", "Penitenciaría, máx. más de 2 hasta 10", "10 años"],
                ["117 2", "Prisión, multa, inhabilitación absoluta", "4 años"],
                ["117 3", "Inhabilitación especial, suspensión", "2 años"],
                ["118", "Faltas", "6 meses"],
              ].map(([ord, desc, plazo]) => (
                <div key={ord} className="flex justify-between font-mono text-xs text-ink-muted border-b border-line last:border-0 py-1">
                  <span><span className="text-ink">art. {ord}</span> — {desc}</span>
                  <span className="text-accent font-semibold">{plazo}</span>
                </div>
              ))}
            </div>
          </div>

          <ResultBlock
            r={rDelito && (esContravension || pos(penaMax) > 0) ? rDelito : null}
            plazoLabel={rDelito?.tramo ? `${plazoTexto(rDelito.tramo)} (CP ${rDelito.tramo.cita})` : ""}
          />

          <p className="font-mono text-xs text-ink-muted border-l border-line pl-3">
            Se cuenta desde la fecha indicada. El punto de partida lo fija el art. 119 CP: consumación; en la tentativa, el día en que
            se suspendió la ejecución; en los delitos continuados, el último hecho; en los permanentes, el cese (con regla especial
            para los delitos del art. 272 y siguientes). No considera la interrupción por orden de arresto o denuncia (art. 120) ni por
            nuevo delito (art. 121), ni los términos especiales que fije la ley. Con acusación o condena no ejecutoriada se toma la pena
            pedida o impuesta (art. 117, inciso final).
          </p>
        </>
      )}
    </div>
  );
}

// ── Bloque de resultado reutilizable ────────────────────────────────────────

function ResultBlock({ r, plazoLabel }: { r: { prescribe: Date; dias: number; prescrita: boolean } | null; plazoLabel: string }) {
  return (
    <div className="rounded border border-line bg-surface p-4 space-y-3">
      <p className="font-mono text-xs uppercase tracking-widest mb-2" style={{ color: "var(--color-cyan)" }}>// resultado</p>
      {!r ? (
        <p className="font-mono text-xs text-ink-muted">Completá los datos para calcular.</p>
      ) : (
        <div
          className="rounded p-4"
          style={{
            background: r.prescrita ? "rgba(239,68,68,0.08)" : "rgba(var(--accent-c),0.05)",
            border: `1px solid ${r.prescrita ? "rgba(239,68,68,0.3)" : "rgba(var(--accent-c),0.3)"}`,
          }}
        >
          <p className="font-mono text-xs uppercase tracking-widest mb-2" style={{ color: r.prescrita ? "#ef4444" : "var(--color-accent)" }}>
            {r.prescrita ? "✗ Acción prescrita" : "✓ Acción vigente"}
          </p>
          <p className="font-mono text-lg font-bold" style={{ color: "var(--color-accent)" }}>
            Prescribe: {fmtDate(r.prescribe)}
          </p>
          <p className="font-mono text-xs text-ink-muted mt-1">
            {r.prescrita
              ? `Prescrita hace ${Math.abs(r.dias)} días`
              : `Restan ${r.dias} días`}
            {plazoLabel ? ` · plazo: ${plazoLabel}` : ""}
          </p>
        </div>
      )}
    </div>
  );
}
