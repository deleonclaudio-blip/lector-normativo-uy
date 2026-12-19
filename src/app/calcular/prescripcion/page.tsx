"use client";
import { useState, useMemo } from "react";
import Link from "next/link";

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
  // Penal (tramos por referencia rápida)
  { grupo: "Penal",              label: "Pena ≤ 2 años de penitenciaría",      anios: 2,  desde: "fecha del delito",          fuente: "CP art. 117 ord. 2" },
  { grupo: "Penal",              label: "Pena 2–5 años de penitenciaría",      anios: 4,  desde: "fecha del delito",          fuente: "CP art. 117 ord. 3" },
  { grupo: "Penal",              label: "Pena 5–10 años de penitenciaría",     anios: 6,  desde: "fecha del delito",          fuente: "CP art. 117 ord. 4" },
  { grupo: "Penal",              label: "Pena 10–20 años de penitenciaría",    anios: 8,  desde: "fecha del delito",          fuente: "CP art. 117 ord. 5" },
  { grupo: "Penal",              label: "Pena > 20 años de penitenciaría",     anios: 10, desde: "fecha del delito",          fuente: "CP art. 117 ord. 6" },
  { grupo: "Penal",              label: "Contravención (prisión ≤ 180 días)",  anios: 1,  desde: "fecha del hecho",           fuente: "CP art. 117 ord. 1" },
  // Contencioso-administrativo
  { grupo: "Contencioso-adm.",   label: "Acción de nulidad ante TCA",          anios: 1,  desde: "notificación del acto",     fuente: "Ley 15.869 art. 9 (previa gestión 60 días)" },
];

const GRUPOS = [...new Set(ACCIONES.map(a => a.grupo))];

// ── Calculadora art. 117 CP ─────────────────────────────────────────────────

interface TramoCP117 {
  anios: number;
  ordinal: string;
  desc: string;
}

/** Determina el plazo de prescripción según CP art. 117 en base a la pena máxima del tipo penal. */
function tramoArt117(esContravension: boolean, penaMaxAnios: number): TramoCP117 | null {
  if (esContravension) return { anios: 1,  ordinal: "1°", desc: "Contravención (prisión ≤ 180 días)" };
  if (penaMaxAnios <= 0)  return null;
  if (penaMaxAnios <= 2)  return { anios: 2,  ordinal: "2°", desc: "Pena ≤ 2 años de penitenciaría" };
  if (penaMaxAnios <= 5)  return { anios: 4,  ordinal: "3°", desc: "Pena de 2 a 5 años de penitenciaría" };
  if (penaMaxAnios <= 10) return { anios: 6,  ordinal: "4°", desc: "Pena de 5 a 10 años de penitenciaría" };
  if (penaMaxAnios <= 20) return { anios: 8,  ordinal: "5°", desc: "Pena de 10 a 20 años de penitenciaría" };
  return                   { anios: 10, ordinal: "6°", desc: "Pena superior a 20 años de penitenciaría" };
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
  const hoy = new Date().toISOString().slice(0, 10);
  const [modo, setModo] = useState<Modo>("accion");

  // Modo acción
  const [accionIdx, setAccionIdx]   = useState(0);
  const [fechaHecho, setFechaHecho] = useState(hoy);

  // Modo delito — art. 117 CP
  const [esContravension, setEsContravension] = useState(false);
  const [penaMin, setPenaMin]       = useState("");
  const [penaMax, setPenaMax]       = useState("");
  const [fechaDelito, setFechaDelito] = useState(hoy);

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
    const maxN = parseFloat(penaMax);
    const tramo = tramoArt117(esContravension, esContravension ? 0 : maxN);
    if (!tramo) return null;
    const base     = new Date(fechaDelito + "T12:00:00");
    const prescribe = addPeriod(base, tramo.anios);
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
              <label className={lbl}>Tipo de acción</label>
              <select className={inp} value={accionIdx} onChange={e => setAccionIdx(Number(e.target.value))}>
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
              <label className={lbl}>Fecha del {accion.desde}</label>
              <input className={inp} type="date" value={fechaHecho} onChange={e => setFechaHecho(e.target.value)} />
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
                <span className="font-mono text-xs text-ink-muted">Es contravención (prisión ≤ 180 días)</span>
              </label>
            </div>

            {/* Pena prevista */}
            {!esContravension && (
              <div>
                <p className={lbl}>Pena prevista por el tipo penal</p>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-mono text-xs text-ink-muted mb-1">Mínimo (años)</label>
                    <input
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
                    <label className="block font-mono text-xs text-ink-muted mb-1">Máximo (años) *</label>
                    <input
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
            {(esContravension || parseFloat(penaMax) > 0) && (() => {
              const t = tramoArt117(esContravension, parseFloat(penaMax) || 0);
              if (!t) return null;
              return (
                <div className="rounded p-3 space-y-1" style={{ background: "rgba(var(--accent-c),0.04)", border: "1px solid rgba(var(--accent-c),0.2)" }}>
                  <p className="font-mono text-xs" style={{ color: "var(--color-accent)" }}>
                    Tramo aplicable: ordinal {t.ordinal}
                  </p>
                  <p className="font-mono text-xs text-ink-muted">{t.desc}</p>
                  <p className="font-mono text-sm font-bold" style={{ color: "var(--color-accent)" }}>
                    Plazo: {t.anios} {t.anios === 1 ? "año" : "años"}
                  </p>
                  <p className="font-mono text-xs text-ink-muted mt-1">CP art. 117 ord. {t.ordinal}</p>
                </div>
              );
            })()}

            {/* Fecha del delito */}
            <div>
              <label className={lbl}>Fecha del delito</label>
              <input className={inp} type="date" value={fechaDelito} onChange={e => setFechaDelito(e.target.value)} />
            </div>

            {/* Referencia art. 117 */}
            <div className="rounded p-3" style={{ background: "rgba(var(--cyan-c),0.04)", border: "1px solid rgba(var(--cyan-c),0.15)" }}>
              <p className="font-mono text-xs text-ink-muted font-semibold mb-1" style={{ color: "var(--color-cyan)" }}>Código Penal art. 117 — plazos</p>
              {[
                ["1°", "Contravención",           "1 año"],
                ["2°", "Pena ≤ 2 años",           "2 años"],
                ["3°", "Pena 2–5 años",           "4 años"],
                ["4°", "Pena 5–10 años",          "6 años"],
                ["5°", "Pena 10–20 años",         "8 años"],
                ["6°", "Pena > 20 años",          "10 años"],
              ].map(([ord, desc, plazo]) => (
                <div key={ord} className="flex justify-between font-mono text-xs text-ink-muted border-b border-line last:border-0 py-1">
                  <span><span className="text-ink opacity-60">ord. {ord}</span> — {desc}</span>
                  <span className="text-accent font-semibold">{plazo}</span>
                </div>
              ))}
            </div>
          </div>

          <ResultBlock
            r={rDelito && (esContravension || parseFloat(penaMax) > 0) ? rDelito : null}
            plazoLabel={rDelito?.tramo ? `${rDelito.tramo.anios} años (ord. ${rDelito.tramo.ordinal})` : ""}
          />

          <p className="font-mono text-xs text-ink-muted border-l border-line pl-3">
            El plazo corre desde la medianoche del día de comisión del delito (CP art. 118). No incluye causas de suspensión
            (procesado ausente, art. 120 CP) ni de interrupción (actos procesales, art. 123 CPP 2017 / art. 128 CPP 1980).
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
