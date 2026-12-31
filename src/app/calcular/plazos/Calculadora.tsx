"use client";
import { useState, useMemo, useEffect } from "react";
import Link from "next/link";
import { hoyLocal } from "@/lib/calc";
import { DESDE, OTRA, aDMA, alcanceTexto, calcularConDeclarados, fechasTexto, fuenteTexto, localidades, sedesDe, type Declaracion } from "@/lib/inhabiles";
import { parseISO, type UnidadPlazo } from "@/lib/plazos";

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

function ItemDeclaracion({ d, estado }: { d: Declaracion; estado?: string }) {
  return (
    <li>
      {fechasTexto(d)} · {alcanceTexto(d)} · {fuenteTexto(d)}
      {estado && ` · ${estado}`}
      {d.sinCotejar && " · según la publicación, sin cotejar"}
      {d.enlace && <> · <a className="underline hover:text-accent" href={d.enlace} target="_blank" rel="noopener noreferrer">publicación oficial</a></>}
    </li>
  );
}

const aviso = "font-mono text-xs text-ink border-l-2 border-accent pl-3 space-y-1";

export function Calculadora({ declaraciones, revision }: { declaraciones: Declaracion[]; revision: Array<{ texto: string; problema: string | null }> }) {
  const sinFechas = declaraciones.filter((d) => !d.fechas.length).length;
  const [fechaNotif, setFechaNotif] = useState("");
  // la fecha de hoy se pone en el navegador: la página se genera de antemano y la del servidor quedaría vieja
  useEffect(() => { const h = hoyLocal(); setFechaNotif(v => v || h); }, []);
  const [plazoIdx, setPlazoIdx] = useState(0);

  const [localidad, setLocalidad] = useState("");
  const [sede, setSede] = useState("");

  const plazo = PLAZOS[plazoIdx];
  const sedes = useMemo(() => sedesDe(declaraciones, localidad), [declaraciones, localidad]);

  const r = useMemo(() => {
    if (!fechaNotif) return null;
    const base = parseISO(fechaNotif);
    if (!base) return null;
    const c = calcularConDeclarados(base, plazo.cantidad, plazo.unidad, declaraciones, { localidad, sede });
    return { ...c, ...c.con, label: fmtDate(c.con.vence), inicioTxt: fmtDate(c.con.inicio), sinTxt: fmtDate(c.sin.vence) };
  }, [fechaNotif, plazo, declaraciones, localidad, sede]);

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

        <div className="space-y-2">
          <label htmlFor="plazos-3" className={lbl}>Localidad de la sede</label>
          <select id="plazos-3" className={inp} value={localidad} aria-describedby="plazos-sede-ayuda" onChange={e => { setLocalidad(e.target.value); setSede(""); }}>
            <option value="">Sin elegir</option>
            {localidades(declaraciones).map(l => <option key={l}>{l}</option>)}
            <option value={OTRA}>Otra localidad</option>
          </select>
          <p id="plazos-sede-ayuda" className="font-mono text-xs text-ink-muted">
            La sede es la oficina donde corre el plazo o se presenta el escrito, no el domicilio de la parte. Sirve para saber qué días declarados inhábiles se aplican.
          </p>
        </div>

        {sedes.length > 0 && (
          <div>
            <label htmlFor="plazos-4" className={lbl}>Sede</label>
            <select id="plazos-4" className={inp} value={sede} onChange={e => setSede(e.target.value)}>
              <option value="">Sin elegir</option>
              {sedes.map(s => <option key={s}>{s}</option>)}
              <option value={OTRA}>Otra sede de {localidad}</option>
            </select>
          </div>
        )}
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
                {r.cambia ? "Vence, con los días declarados inhábiles" : "Vence"}
              </p>
              <p className="font-mono text-lg font-bold" style={{ color: "var(--color-accent)", textShadow: "0 0 10px rgba(var(--accent-c),0.3)" }}>
                {r.label}
              </p>
              {r.prorrogado && (
                <p className="font-mono text-xs text-ink-muted mt-1">
                  El último día caía en día inhábil: se prorroga al primer día hábil siguiente (CGP art. 95).
                </p>
              )}
              {r.cambia && (
                <div className="mt-3 border-t border-line pt-3">
                  <p className="font-mono text-xs text-ink-muted">Sin los días declarados</p>
                  <p className="font-mono text-base font-bold text-ink">{r.sinTxt}</p>
                  <p className="font-mono text-xs text-ink">Es la fecha más temprana y la más prudente.</p>
                </div>
              )}
            </div>
            {r.aplicadas.length > 0 && (
              <div className="font-mono text-xs text-ink-muted space-y-1">
                <p>{r.cambia ? "Días declarados inhábiles que cambian la fecha:" : "Días declarados inhábiles dentro del plazo (no cambian la fecha):"}</p>
                <ul className="list-disc pl-5 space-y-1">{r.aplicadas.map(d => <ItemDeclaracion key={d.id} d={d} />)}</ul>
              </div>
            )}
            {r.posibles.length > 0 && (
              <div role="status" className={aviso}>
                <p>No aplicado, pero podría cambiar la fecha:</p>
                <ul className="list-disc pl-5 space-y-1">
                  {r.posibles.map(d => <ItemDeclaracion key={d.id} d={d} estado={d.estado === "pendiente" ? "pendiente de confirmar" : "confirmada: elegí la localidad y la sede"} />)}
                </ul>
              </div>
            )}
            {r.sinRevisar && (
              <p role="status" className={aviso}>
                El plazo corre en parte antes del {aDMA(DESDE)}: los días declarados inhábiles de esas fechas no están revisados.
              </p>
            )}
          </>
        )}
        {(sinFechas > 0 || revision.some((e) => e.problema)) && (
          <div role="status" className={aviso}>
            {revision.map((e) => e.problema && <p key={e.texto}>{e.texto}. Problema: {e.problema}.</p>)}
            {sinFechas > 0 && <p>Hay {sinFechas === 1 ? "1 declaración pendiente" : `${sinFechas} declaraciones pendientes`} sin fechas identificadas: no se sabe si cambian este plazo.</p>}
          </div>
        )}
        <p className="font-mono text-xs text-ink-muted">
          {revision.map((e) => e.texto).join(". ")}. A veces se publican después del día declarado: una posterior puede cambiar la fecha.{" "}
          <Link href="/calcular/plazos/inhabiles" className="underline hover:text-accent">Ver y confirmar días inhábiles</Link>
        </p>
      </div>
      <p className="font-mono text-xs text-ink border-l-2 border-accent pl-3">
        CPP de 1980: esta calculadora no cubre los plazos que ese código fija expresamente en días hábiles aunque superen los 15, como los veinte días del art. 82 y los treinta de prueba del art. 241.
      </p>
      <p className="nota-calc">
        Cómputo según CGP arts. 93-96: empieza el día hábil siguiente a la notificación; hasta 15 días cuentan sólo los hábiles; más de 15 días son corridos pero no corren durante las ferias judiciales (25/12 al 31/1 y 1 al 15/7, LOT art. 86) ni la Semana de Turismo; en meses o años se cuentan todos los días; si vence en día inhábil se prorroga al siguiente hábil. Inhábiles: sábados, domingos, feriados (1/1, 6/1, Carnaval, 1/5, 19/6, 18/7, 25/8, 2/11, 25/12 y los trasladables 19/4, 18/5 y 12/10, movidos al lunes según la Ley 16.805 arts. 1 y 2), ferias, Turismo y los días declarados inhábiles que confirmaste (art. 96.1); en los plazos de más de 15 días, estos últimos no suspenden: solo cuentan si caen en el comienzo o en el vencimiento. No considera plazos por horas, ni reglas especiales (amparo y medidas urgentes durante la feria, plazos del CPP en audiencia).
      </p>
    </div>
  );
}
