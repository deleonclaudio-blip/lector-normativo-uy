"use client";
import { useState, useMemo, useEffect } from "react";
import Link from "next/link";
import { pos, hoyLocal } from "@/lib/calc";
import { AVISO_FIN_DE_MES, sumarPlazo } from "@/lib/fechas";
import { ACCIONES, AVISO_GENERAL, NATURALEZAS, plazoTexto, vencimiento, type DatosExtra, type Naturaleza } from "@/lib/prescripcion";

const inp = "w-full rounded border border-line bg-paper px-3 py-2 font-mono text-sm text-ink focus:outline-none focus:border-accent focus:shadow-[0_0_0_1px_rgba(var(--accent-c),0.2)] transition-all";
const lbl = "block font-mono text-xs uppercase tracking-wide text-ink-muted mb-1";

// Grupos de la lista: primero la naturaleza del plazo, después la materia
const GRUPOS = [...new Set(ACCIONES.map(a => `${NATURALEZAS[a.naturaleza]} · ${a.grupo}`))];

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

// ── Helpers comunes ─────────────────────────────────────────────────────────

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
  const [extra, setExtra] = useState<DatosExtra>({});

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
    if (!fechaHecho && accion.id !== "tca") return null; // el TCA pide la fecha con su propio aviso
    const { fecha, avisos } = vencimiento(accion, fechaHecho, extra);
    const dias = fecha ? diasRestantes(fecha) : 0;
    return { prescribe: fecha, dias, prescrita: dias < 0, avisos };
  }, [fechaHecho, extra, accion]);

  // ── Resultado modo delito ──────────────────────────────────────────────
  const rDelito = useMemo(() => {
    if (!fechaDelito) return null;
    const maxN = pos(penaMax);
    const tramo = tramoArt117(esContravension, esContravension ? 0 : maxN);
    if (!tramo) return null;
    const base     = new Date(fechaDelito + "T12:00:00");
    const prescribe = sumarPlazo(base, tramo);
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
          Prescripción y caducidad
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
                    {ACCIONES.map((a, i) => `${NATURALEZAS[a.naturaleza]} · ${a.grupo}` === g ? (
                      <option key={i} value={i}>
                        {a.label} ({plazoTexto(a)})
                      </option>
                    ) : null)}
                  </optgroup>
                ))}
              </select>
            </div>
            {accion.causas && (
              <div>
                <label htmlFor="prescripcion-7" className={lbl}>Causa</label>
                <select id="prescripcion-7" className={inp} value={extra.causa ?? ""} onChange={e => setExtra(x => ({ ...x, causa: e.target.value }))}>
                  <option value="">Elegí la causa</option>
                  {accion.causas.map(c => <option key={c.id} value={c.id}>{c.label}</option>)}
                </select>
              </div>
            )}
            <div>
              <label htmlFor="prescripcion-2" className={lbl}>Se cuenta desde: {accion.causas?.find(c => c.id === extra.causa)?.desde ?? accion.desde}</label>
              <input id="prescripcion-2" className={inp} type="date" value={fechaHecho} onChange={e => setFechaHecho(e.target.value)} />
            </div>
            {accion.id === "tca" && (
              <div>
                <label htmlFor="prescripcion-6" className={lbl}>Interposición de los recursos administrativos (art. 56)</label>
                <input id="prescripcion-6" className={inp} type="date" value={extra.recursos ?? ""} onChange={e => setExtra(x => ({ ...x, recursos: e.target.value }))} />
              </div>
            )}
            {accion.id === "personal" && (
              <label className="flex items-center gap-2 cursor-pointer">
                <input type="checkbox" checked={!!extra.acreedorPublico} onChange={e => setExtra(x => ({ ...x, acreedorPublico: e.target.checked }))} className="accent-accent" />
                <span className="font-mono text-xs text-ink-muted">El acreedor es el MVOT, el BHU o la ANV (Ley 20.061)</span>
              </label>
            )}
            <div className="rounded p-3" style={{ background: "rgba(var(--cyan-c),0.04)", border: "1px solid rgba(var(--cyan-c),0.15)" }}>
              <p className="font-mono text-xs text-ink">
                {NATURALEZAS[accion.naturaleza]} · {plazoTexto(accion)} ·{" "}
                <a href={accion.url} className="text-accent underline hover:no-underline" target="_blank" rel="noreferrer">{accion.fuente}</a>
              </p>
              <p className="font-mono text-xs text-ink-muted mt-1">Verificado en IMPO el {accion.verificado.split("-").reverse().map(Number).join("/")}</p>
              {accion.nota && <p className="font-mono text-xs text-ink-muted mt-1">{accion.nota}</p>}
              {accion.avisos?.map(a => (
                <p key={a} className="font-mono text-xs text-ink border-l-2 border-accent pl-3 mt-2">{a}</p>
              ))}
            </div>
          </div>

          <ResultBlock r={rAccion} plazoLabel={plazoTexto(accion)} naturaleza={accion.naturaleza} />

          <p className="font-mono text-xs text-ink border-l-2 border-accent pl-3">{AVISO_GENERAL}</p>
          <p className="nota-calc">{AVISO_FIN_DE_MES}</p>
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

          <p className="font-mono text-xs text-ink border-l-2 border-accent pl-3">{AVISO_GENERAL}</p>
          <p className="nota-calc">
            {AVISO_FIN_DE_MES} Se cuenta desde la fecha indicada. El punto de partida lo fija el art. 119 CP: consumación; en la tentativa, el día en que
            se suspendió la ejecución; en los delitos continuados, el último hecho; en los permanentes, el cese (con regla especial
            para los delitos del art. 272 y siguientes). No considera la interrupción por orden de arresto o denuncia (art. 120) ni por
            nuevo delito (art. 121), ni los términos especiales que fije la ley. Con acusación o condena no ejecutoriada se toma la pena
            pedida o impuesta (art. 117, inciso final). CP arts. 117 a 121 verificados en IMPO el 28/12/2026.
          </p>
        </>
      )}
    </div>
  );
}

// ── Bloque de resultado reutilizable ────────────────────────────────────────

const TEXTOS: Record<Naturaleza, { vencida: string; vigente: string; verbo: string; hace: string }> = {
  prescripcion: { vencida: "✗ Acción prescrita", vigente: "✓ Acción vigente", verbo: "Prescribe", hace: "Prescrita" },
  caducidad: { vencida: "✗ Acción caducada", vigente: "✓ Acción vigente", verbo: "Caduca", hace: "Caducada" },
  "sin-calificar": { vencida: "✗ Plazo vencido", vigente: "✓ Plazo vigente", verbo: "Vence", hace: "Vencido" },
};

interface Resultado { prescribe: Date | null; dias: number; prescrita: boolean; avisos?: string[] }

function ResultBlock({ r, plazoLabel, naturaleza = "prescripcion" }: { r: Resultado | null; plazoLabel: string; naturaleza?: Naturaleza }) {
  const t = TEXTOS[naturaleza];
  return (
    <div className="rounded border border-line bg-surface p-4 space-y-3">
      <p className="font-mono text-xs uppercase tracking-widest mb-2" style={{ color: "var(--color-cyan)" }}>// resultado</p>
      {r?.avisos?.map(a => (
        <p key={a} className="font-mono text-xs text-ink border-l-2 border-accent pl-3">{a}</p>
      ))}
      {!r ? (
        <p className="font-mono text-xs text-ink-muted">Completá los datos para calcular.</p>
      ) : !r.prescribe ? null : (
        <div
          className="rounded p-4"
          style={{
            background: r.prescrita ? "rgba(239,68,68,0.08)" : "rgba(var(--accent-c),0.05)",
            border: `1px solid ${r.prescrita ? "rgba(239,68,68,0.3)" : "rgba(var(--accent-c),0.3)"}`,
          }}
        >
          <p className="font-mono text-xs uppercase tracking-widest mb-2" style={{ color: r.prescrita ? "#ef4444" : "var(--color-accent)" }}>
            {r.prescrita ? t.vencida : t.vigente}
          </p>
          <p className="font-mono text-lg font-bold" style={{ color: "var(--color-accent)" }}>
            {t.verbo}: {fmtDate(r.prescribe)}
          </p>
          <p className="font-mono text-xs text-ink-muted mt-1">
            {r.prescrita
              ? `${t.hace} hace ${Math.abs(r.dias)} días`
              : `Restan ${r.dias} días`}
            {plazoLabel ? ` · plazo: ${plazoLabel}` : ""}
          </p>
        </div>
      )}
    </div>
  );
}
