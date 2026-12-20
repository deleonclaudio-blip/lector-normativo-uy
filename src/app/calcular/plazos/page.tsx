"use client";
import { useState, useMemo, useEffect } from "react";
import Link from "next/link";
import { hoyLocal } from "@/lib/calc";
import { calcularVencimiento, parseISO, type UnidadPlazo } from "@/lib/plazos";

const inp = "w-full rounded border border-line bg-paper px-3 py-2 font-mono text-sm text-ink focus:outline-none focus:border-accent focus:shadow-[0_0_0_1px_rgba(var(--accent-c),0.2)] transition-all";
const lbl = "block font-mono text-xs uppercase tracking-wide text-ink-muted mb-1";

interface Plazo {
  label: string;
  grupo: string;
  cantidad: number;
  unidad: UnidadPlazo;
  fuente: string;
}

const PLAZOS: Plazo[] = [
  { grupo: "CGP — recursos", label: "Reposición (fuera de audiencia)", cantidad: 3, unidad: "dias", fuente: "CGP art. 246.1" },
  { grupo: "CGP — recursos", label: "Apelación de interlocutoria (fuera de audiencia)", cantidad: 6, unidad: "dias", fuente: "CGP art. 254.1" },
  { grupo: "CGP — recursos", label: "Apelación de sentencia definitiva", cantidad: 15, unidad: "dias", fuente: "CGP art. 253.1" },
  { grupo: "CGP — recursos", label: "Casación", cantidad: 15, unidad: "dias", fuente: "CGP art. 271" },
  { grupo: "CGP — recursos", label: "Revisión (desde que la resolución quedó ejecutoriada)", cantidad: 3, unidad: "anios", fuente: "CGP art. 285.1" },
  { grupo: "CGP — demanda", label: "Contestación en proceso ordinario (y excepciones previas)", cantidad: 30, unidad: "dias", fuente: "CGP arts. 132 y 338.1" },
  { grupo: "CGP — demanda", label: "Traslado de excepciones previas", cantidad: 10, unidad: "dias", fuente: "CGP art. 338.2" },
  { grupo: "CGP — demanda", label: "Excepciones en proceso monitorio", cantidad: 10, unidad: "dias", fuente: "CGP art. 355.1" },
  { grupo: "CGP — demanda", label: "Traslado de excepciones en monitorio", cantidad: 6, unidad: "dias", fuente: "CGP art. 356" },
  { grupo: "CPP 2017 (remisión al CGP)", label: "Apelación de interlocutoria dictada fuera de audiencia", cantidad: 6, unidad: "dias", fuente: "CPP art. 359.3 y CGP art. 254.1" },
  { grupo: "CPP 2017 (remisión al CGP)", label: "Casación penal", cantidad: 15, unidad: "dias", fuente: "CPP art. 369 y CGP art. 271" },
  { grupo: "Proceso laboral (Ley 18.572)", label: "Contestación de la demanda", cantidad: 15, unidad: "dias", fuente: "Ley 18.572 art. 9" },
  { grupo: "Proceso laboral (Ley 18.572)", label: "Traslado de excepciones", cantidad: 5, unidad: "dias", fuente: "Ley 18.572 art. 11" },
  { grupo: "Proceso laboral (Ley 18.572)", label: "Apelación de sentencia definitiva", cantidad: 10, unidad: "dias", fuente: "Ley 18.572 art. 17" },
  { grupo: "Acción de amparo (Ley 16.011)", label: "Apelación", cantidad: 3, unidad: "dias", fuente: "Ley 16.011 art. 10" },
];

const unidadTxt = (p: Plazo) => p.unidad === "anios" ? `${p.cantidad} ${p.cantidad === 1 ? "año" : "años"}` : `${p.cantidad} días`;

function fmtDate(d: Date): string {
  const t = d.toLocaleDateString("es-UY", { weekday: "long", year: "numeric", month: "long", day: "numeric", timeZone: "UTC" });
  return t.charAt(0).toUpperCase() + t.slice(1);
}

const GRUPOS = [...new Set(PLAZOS.map(p => p.grupo))];

export default function PlazosPage() {
  const [fechaNotif, setFechaNotif] = useState("");
  // la fecha de hoy se pone en el navegador: la página se genera de antemano y la del servidor quedaría vieja
  useEffect(() => { const h = hoyLocal(); setFechaNotif(v => v || h); }, []);
  const [plazoIdx, setPlazoIdx] = useState(0);

  const plazo = PLAZOS[plazoIdx];

  const r = useMemo(() => {
    if (!fechaNotif) return null;
    const base = parseISO(fechaNotif);
    if (!base) return null;
    const v = calcularVencimiento(base, plazo.cantidad, plazo.unidad);
    return { ...v, label: fmtDate(v.vence), inicioTxt: fmtDate(v.inicio) };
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
                    {p.label} ({unidadTxt(p)})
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
                ["Plazo", unidadTxt(plazo)],
                ["Fuente", plazo.fuente],
                ["Cómputo", r.regla],
                ["Empieza a correr", r.inicioTxt],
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
                background: "rgba(var(--accent-c),0.05)",
                border: "1px solid rgba(var(--accent-c),0.3)",
              }}
            >
              <p className="font-mono text-xs uppercase tracking-widest mb-1" style={{ color: "var(--color-accent)" }}>
                Vence
              </p>
              <p className="font-mono text-lg font-bold" style={{ color: "var(--color-accent)", textShadow: "0 0 10px rgba(var(--accent-c),0.3)" }}>
                {r.label}
              </p>
              {r.prorrogado && (
                <p className="font-mono text-xs text-ink-muted mt-1">
                  El último día caía en día inhábil: se prorroga al primer día hábil siguiente (CGP art. 95).
                </p>
              )}
            </div>
          </>
        )}
      </div>
      <p className="font-mono text-xs text-ink-muted border-l border-line pl-3">
        Cómputo según CGP arts. 93-95: empieza el día hábil siguiente a la notificación; hasta 15 días cuentan sólo los hábiles; más de 15 días son corridos pero no corren durante las ferias judiciales (25/12 al 31/1 y 1 al 15/7, LOT art. 86) ni la Semana de Turismo; en meses o años se cuentan todos los días; si vence en día inhábil se prorroga al siguiente hábil. Inhábiles: sábados, domingos, feriados (1/1, 6/1, Carnaval, 1/5, 19/6, 18/7, 25/8, 2/11, 25/12 y los trasladables 19/4, 18/5 y 12/10, movidos al lunes según la regla de las Leyes 16.805 y 17.414, no verificada en IMPO por acceso restringido), ferias y Turismo. No considera días declarados inhábiles por la Suprema Corte, plazos por horas, ni reglas especiales (amparo y medidas urgentes durante la feria, plazos del CPP en audiencia).
      </p>
    </div>
  );
}
