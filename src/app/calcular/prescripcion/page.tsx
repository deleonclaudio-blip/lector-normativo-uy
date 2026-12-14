"use client";
import { useState, useMemo } from "react";
import Link from "next/link";

const inp = "w-full rounded border border-line bg-paper px-3 py-2 font-mono text-sm text-ink focus:outline-none focus:border-accent focus:shadow-[0_0_0_1px_rgba(0,255,65,0.2)] transition-all";
const lbl = "block font-mono text-xs uppercase tracking-wide text-ink-muted mb-1";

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
  { grupo: "Civil — general",    label: "Acción personal ordinaria",           anios: 20, desde: "fecha del hecho",          fuente: "CC art. 1216" },
  { grupo: "Civil — general",    label: "Responsabilidad extracontractual",    anios: 4,  desde: "fecha del hecho dañoso",    fuente: "CC art. 1332" },
  { grupo: "Civil — general",    label: "Acción de nulidad relativa",          anios: 4,  desde: "fecha del acto",            fuente: "CC art. 1565" },
  { grupo: "Civil — general",    label: "Acción redhibitoria (vicios ocultos)",meses: 6,  desde: "fecha de entrega del bien", fuente: "CC art. 1733" },
  { grupo: "Civil — general",    label: "Acción quanti minoris",               anios: 1,  desde: "fecha de entrega del bien", fuente: "CC art. 1733" },
  { grupo: "Civil — créditos",   label: "Letra de cambio / pagaré",           anios: 3,  desde: "vencimiento del título",    fuente: "Decreto-Ley 14.701 art. 108" },
  { grupo: "Civil — créditos",   label: "Cheque (acción de regreso)",          anios: 2,  desde: "fecha del protesto",        fuente: "Decreto-Ley 14.412 art. 44" },
  // Laboral
  { grupo: "Laboral",            label: "Créditos laborales (Ley 18.572)",    anios: 2,  desde: "fecha de cese",             fuente: "Ley 18.572 art. 29" },
  { grupo: "Laboral",            label: "Accidentes de trabajo (BPS)",         anios: 2,  desde: "fecha del accidente",       fuente: "Ley 16.074 art. 55" },
  // Penal (prescripción de la acción penal — CP art. 117)
  { grupo: "Penal",              label: "Pena ≤ 2 años de penitenciaría",     anios: 2,  desde: "fecha del delito",          fuente: "CP art. 117 ord. 2" },
  { grupo: "Penal",              label: "Pena 2–5 años de penitenciaría",     anios: 4,  desde: "fecha del delito",          fuente: "CP art. 117 ord. 3" },
  { grupo: "Penal",              label: "Pena 5–10 años de penitenciaría",    anios: 6,  desde: "fecha del delito",          fuente: "CP art. 117 ord. 4" },
  { grupo: "Penal",              label: "Pena 10–20 años de penitenciaría",   anios: 8,  desde: "fecha del delito",          fuente: "CP art. 117 ord. 5" },
  { grupo: "Penal",              label: "Pena > 20 años de penitenciaría",    anios: 10, desde: "fecha del delito",          fuente: "CP art. 117 ord. 6" },
  { grupo: "Penal",              label: "Contravención (prisión ≤ 180 días)", anios: 1,  desde: "fecha del hecho",           fuente: "CP art. 117 ord. 1" },
  // Contencioso-administrativo
  { grupo: "Contencioso-adm.",   label: "Acción de nulidad ante TCA",         anios: 1,  desde: "notificación del acto",     fuente: "Ley 15.869 art. 9 (previa gestión 60 días)" },
];

const GRUPOS = [...new Set(ACCIONES.map(a => a.grupo))];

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

export default function PrescripcionPage() {
  const hoy = new Date().toISOString().slice(0, 10);
  const [accionIdx, setAccionIdx] = useState(0);
  const [fechaHecho, setFechaHecho] = useState(hoy);

  const accion = ACCIONES[accionIdx];

  const r = useMemo(() => {
    if (!fechaHecho) return null;
    const base = new Date(fechaHecho + "T12:00:00");
    const prescribe = addPeriod(base, accion.anios, accion.meses);
    const dias = diasRestantes(prescribe);
    const prescrita = dias < 0;
    return { prescribe, dias, prescrita };
  }, [fechaHecho, accionIdx, accion]);

  return (
    <div className="mx-auto max-w-reading space-y-6">
      <div className="relative pl-4 border-l-2 border-accent">
        <Link href="/calcular" className="font-mono text-xs text-ink-muted hover:text-accent transition-colors">← calculadoras</Link>
        <h1 className="font-mono text-2xl font-bold mt-1" style={{ color: "var(--color-accent)", textShadow: "0 0 12px rgba(0,255,65,0.4)" }}>
          Prescripción extintiva
        </h1>
        <p className="font-mono text-xs text-ink-muted mt-0.5">Civil · Laboral · Penal · Contencioso-administrativo</p>
      </div>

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
        <div className="rounded p-3" style={{ background: "rgba(0,212,255,0.04)", border: "1px solid rgba(0,212,255,0.15)" }}>
          <p className="font-mono text-xs text-ink-muted">{accion.fuente}</p>
        </div>
      </div>

      <div className="rounded border border-line bg-surface p-4 space-y-3">
        <p className="font-mono text-xs uppercase tracking-widest mb-2" style={{ color: "var(--color-cyan)" }}>// resultado</p>
        {!r ? (
          <p className="font-mono text-xs text-ink-muted">Seleccioná acción y fecha.</p>
        ) : (
          <div
            className="rounded p-4"
            style={{
              background: r.prescrita ? "rgba(239,68,68,0.08)" : "rgba(0,255,65,0.05)",
              border: `1px solid ${r.prescrita ? "rgba(239,68,68,0.3)" : "rgba(0,255,65,0.3)"}`,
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
                : `Restan ${r.dias} días (plazo: ${accion.anios ? `${accion.anios} años` : `${accion.meses} meses`})`}
            </p>
          </div>
        )}
      </div>
      <p className="font-mono text-xs text-ink-muted border-l border-line pl-3">
        No incluye causas de suspensión o interrupción (demanda judicial, reconocimiento de deuda). Verificar caso por caso.
      </p>
    </div>
  );
}
