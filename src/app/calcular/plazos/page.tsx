"use client";
import { useState, useMemo } from "react";
import Link from "next/link";

const inp = "w-full rounded border border-line bg-paper px-3 py-2 font-mono text-sm text-ink focus:outline-none focus:border-accent focus:shadow-[0_0_0_1px_rgba(var(--accent-c),0.2)] transition-all";
const lbl = "block font-mono text-xs uppercase tracking-wide text-ink-muted mb-1";

type TipoDias = "habiles" | "calendario";

interface Plazo {
  label: string;
  grupo: string;
  dias: number;
  tipo: TipoDias;
  fuente: string;
}

const PLAZOS: Plazo[] = [
  // CGP
  { grupo: "CGP — recursos", label: "Reposición", dias: 3, tipo: "habiles", fuente: "CGP art. 246.1" },
  { grupo: "CGP — recursos", label: "Apelación de sentencia interlocutoria", dias: 5, tipo: "habiles", fuente: "CGP art. 251.1" },
  { grupo: "CGP — recursos", label: "Apelación de sentencia definitiva", dias: 15, tipo: "habiles", fuente: "CGP art. 251.1" },
  { grupo: "CGP — recursos", label: "Casación", dias: 30, tipo: "habiles", fuente: "CGP art. 268.1" },
  { grupo: "CGP — recursos", label: "Revisión", dias: 365, tipo: "calendario", fuente: "CGP art. 283 (1 año)" },
  // CGP — contestación
  { grupo: "CGP — contestación", label: "Excepciones previas", dias: 15, tipo: "habiles", fuente: "CGP art. 133.1" },
  { grupo: "CGP — contestación", label: "Contestación (proceso ordinario)", dias: 30, tipo: "habiles", fuente: "CGP art. 142.1" },
  { grupo: "CGP — contestación", label: "Contestación (proceso extraordinario)", dias: 10, tipo: "habiles", fuente: "CGP art. 346.4" },
  { grupo: "CGP — contestación", label: "Oposición a proceso monitorio", dias: 10, tipo: "habiles", fuente: "CGP art. 356.2" },
  // CPP 2017
  { grupo: "CPP 2017", label: "Apelación (interlocutoria penal)", dias: 5, tipo: "habiles", fuente: "CPP art. 274" },
  { grupo: "CPP 2017", label: "Casación penal", dias: 15, tipo: "habiles", fuente: "CPP art. 274" },
  // Laboral
  { grupo: "Proceso laboral (Ley 18.572)", label: "Contestación demanda", dias: 15, tipo: "habiles", fuente: "Ley 18.572 art. 11" },
  { grupo: "Proceso laboral (Ley 18.572)", label: "Apelación", dias: 10, tipo: "habiles", fuente: "Ley 18.572 art. 24" },
  // Amparo
  { grupo: "Acción de amparo", label: "Apelación de amparo", dias: 2, tipo: "habiles", fuente: "Ley 16.011 art. 9" },
];

// Feriados fijos uruguayos (mes, día)
const FERIADOS_FIJOS: [number, number][] = [
  [1, 1], [1, 6], [4, 19], [5, 1], [5, 18],
  [6, 19], [7, 18], [8, 25], [10, 12], [11, 2], [12, 25],
];

function esFeriado(d: Date): boolean {
  const m = d.getMonth() + 1;
  const day = d.getDate();
  return FERIADOS_FIJOS.some(([fm, fd]) => fm === m && fd === day);
}

function esHabil(d: Date): boolean {
  const dow = d.getDay(); // 0=dom, 6=sab
  return dow !== 0 && dow !== 6 && !esFeriado(d);
}

function sumarDiasHabiles(desde: Date, n: number): Date {
  const d = new Date(desde);
  let contados = 0;
  while (contados < n) {
    d.setDate(d.getDate() + 1);
    if (esHabil(d)) contados++;
  }
  return d;
}

function sumarDiasCalendario(desde: Date, n: number): Date {
  const d = new Date(desde);
  d.setDate(d.getDate() + n);
  return d;
}

function fmtDate(d: Date): string {
  return d.toLocaleDateString("es-UY", { weekday: "long", year: "numeric", month: "long", day: "numeric" });
}

const GRUPOS = [...new Set(PLAZOS.map(p => p.grupo))];

export default function PlazosPage() {
  const hoy = new Date().toISOString().slice(0, 10);
  const [fechaNotif, setFechaNotif] = useState(hoy);
  const [plazoIdx, setPlazoIdx] = useState(0);

  const plazo = PLAZOS[plazoIdx];

  const r = useMemo(() => {
    if (!fechaNotif) return null;
    const base = new Date(fechaNotif + "T12:00:00"); // noon local to avoid DST issues
    const vence = plazo.tipo === "habiles"
      ? sumarDiasHabiles(base, plazo.dias)
      : sumarDiasCalendario(base, plazo.dias);
    const dow = vence.getDay();
    const esFin = dow === 0 || dow === 6;
    const esFer = esFeriado(vence);
    return { vence, esFin, esFer, label: fmtDate(vence) };
  }, [fechaNotif, plazoIdx, plazo]);

  return (
    <div className="mx-auto max-w-reading space-y-6">
      <div className="relative pl-4 border-l-2 border-accent">
        <Link href="/calcular" className="font-mono text-xs text-ink-muted hover:text-accent transition-colors">← calculadoras</Link>
        <h1 className="font-mono text-2xl font-bold mt-1" style={{ color: "var(--color-accent)", textShadow: "0 0 12px rgba(var(--accent-c),0.4)" }}>
          Plazos procesales
        </h1>
        <p className="font-mono text-xs text-ink-muted mt-0.5">Vencimiento de términos — CGP, CPP 2017, Laboral, Amparo</p>
      </div>

      <div className="rounded border border-line bg-surface p-4 space-y-4">
        <p className="font-mono text-xs uppercase tracking-widest" style={{ color: "var(--color-cyan)" }}>// datos</p>

        <div>
          <label htmlFor="plazos-1" className={lbl}>Fecha de notificación / acto procesal</label>
          <input id="plazos-1" className={inp} type="date" value={fechaNotif} onChange={e => setFechaNotif(e.target.value)} />
        </div>

        <div>
          <label htmlFor="plazos-2" className={lbl}>Tipo de plazo</label>
          <select id="plazos-2"
            className={inp}
            value={plazoIdx}
            onChange={e => setPlazoIdx(Number(e.target.value))}
          >
            {GRUPOS.map(g => (
              <optgroup key={g} label={g}>
                {PLAZOS.map((p, i) => p.grupo === g ? (
                  <option key={i} value={i}>
                    {p.label} ({p.dias} días {p.tipo})
                  </option>
                ) : null)}
              </optgroup>
            ))}
          </select>
        </div>
      </div>

      <div className="rounded border border-line bg-surface p-4 space-y-3">
        <p className="font-mono text-xs uppercase tracking-widest mb-2" style={{ color: "var(--color-cyan)" }}>// resultado</p>
        {!r ? (
          <p className="font-mono text-xs text-ink-muted">Seleccioná fecha y tipo de plazo.</p>
        ) : (
          <>
            <div className="space-y-1">
              {[
                ["Plazo", `${plazo.dias} días ${plazo.tipo}`],
                ["Fuente", plazo.fuente],
                ["Conteo", plazo.tipo === "habiles" ? "Días hábiles (excluyendo sábados, domingos y feriados fijos)" : "Días corridos"],
              ].map(([l, v]) => (
                <div key={l} className="flex justify-between items-baseline py-1 border-b border-line last:border-0">
                  <span className="font-mono text-xs text-ink-muted">{l}</span>
                  <span className="font-mono text-xs text-ink">{v}</span>
                </div>
              ))}
            </div>
            <div
              className="rounded p-4 mt-2"
              style={{
                background: (r.esFin || r.esFer) ? "rgba(239,68,68,0.08)" : "rgba(var(--accent-c),0.05)",
                border: `1px solid ${(r.esFin || r.esFer) ? "rgba(239,68,68,0.3)" : "rgba(var(--accent-c),0.3)"}`,
              }}
            >
              <p className="font-mono text-xs uppercase tracking-widest mb-1" style={{ color: (r.esFin || r.esFer) ? "#ef4444" : "var(--color-accent)" }}>
                {(r.esFin || r.esFer) ? "⚠ Vence día inhábil" : "✓ Vence día hábil"}
              </p>
              <p className="font-mono text-lg font-bold capitalize" style={{ color: "var(--color-accent)", textShadow: "0 0 10px rgba(var(--accent-c),0.3)" }}>
                {r.label}
              </p>
              {(r.esFin || r.esFer) && (
                <p className="font-mono text-xs text-ink-muted mt-1">
                  Según CGP art. 94, el plazo se prorroga al primer día hábil siguiente.
                </p>
              )}
            </div>
          </>
        )}
      </div>
      <p className="font-mono text-xs text-ink-muted border-l border-line pl-3">
        No incluye feriados móviles (Carnaval, Semana de Turismo). Verificar con calendario oficial.
      </p>
    </div>
  );
}
