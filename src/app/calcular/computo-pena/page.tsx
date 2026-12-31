"use client";
import { useState, useEffect } from "react";
import Link from "next/link";
import { pos, hoyLocal } from "@/lib/calc";
import { AVISO_CRITERIOS } from "@/lib/criteriosPena";
import { AVISO_FIN_DE_MES } from "@/lib/fechas";
import { computoPena, DELITOS_EXCLUIDOS, errorDatos, type DatosPena, type EspeciePena, type Periodo, type Regimen } from "@/lib/computoPena";

const inp = "w-full rounded border border-line bg-paper px-3 py-2 font-mono text-sm text-ink focus:outline-none focus:border-accent focus:shadow-[0_0_0_1px_rgba(var(--accent-c),0.2)] transition-all";
const lbl = "block font-mono text-xs uppercase tracking-wide text-ink-muted mb-1";

function fmtDate(d: Date) {
  return d.toLocaleDateString("es-UY", { day: "numeric", month: "long", year: "numeric" });
}

const enDias = (n: number) => `${n} ${n === 1 ? "día" : "días"}`;
const dmy = (iso: string) => iso.split("-").reverse().map(Number).join("/");

export default function ComputoPenaPage() {
  const [fechaDetencion, setFechaDetencion] = useState("");
  const [fechaSentencia, setFechaSentencia] = useState("");
  // la fecha de hoy se pone en el navegador: la página se genera de antemano y la del servidor quedaría vieja
  const [hoy, setHoy] = useState("");
  useEffect(() => { const h = hoyLocal(); setHoy(h); setFechaSentencia(v => v || h); }, []);
  const [penaAnios, setPenaAnios] = useState("");
  const [penaMeses, setPenaMeses] = useState("");
  const [penaDias, setPenaDias] = useState("");
  const [continua, setContinua] = useState(true);
  const [fechaCumplimiento, setFechaCumplimiento] = useState("");
  const [porPeriodos, setPorPeriodos] = useState(false);
  const [diasPreventiva, setDiasPreventiva] = useState("");
  const [periodos, setPeriodos] = useState<Periodo[]>([{ desde: "", hasta: "" }]);
  const cambiarPeriodo = (k: number, p: Partial<Periodo>) => setPeriodos(ps => ps.map((x, j) => (j === k ? { ...x, ...p } : x)));

  const [regimen, setRegimen] = useState<Regimen>("2017");
  const [especie, setEspecie] = useState<EspeciePena>("penitenciaria");
  const [delito, setDelito] = useState("");
  const [tentativa, setTentativa] = useState(false);
  const [reiteracion, setReiteracion] = useState(false);
  const [fechaPrimerHecho, setFechaPrimerHecho] = useState("");
  const [fechaHecho, setFechaHecho] = useState("");
  const delitoSel = DELITOS_EXCLUIDOS.find(d => d.id === delito);
  const conReiteracion = reiteracion && !!delitoSel?.ter;
  const [eliminativas, setEliminativas] = useState(false);

  const datos: DatosPena = {
    regimen, especie, delito, tentativa, reiteracion, fechaPrimerHecho, fechaHecho, eliminativas, hoy,
    continua, fechaDetencion, fechaSentencia, fechaCumplimiento,
    anios: pos(penaAnios) || 0,
    meses: pos(penaMeses) || 0,
    dias: pos(penaDias) || 0,
    diasPreventiva: porPeriodos ? 0 : pos(diasPreventiva) || 0,
    // un renglón vacío no cuenta como período
    periodos: porPeriodos ? periodos.filter(p => p.desde || p.hasta) : null,
  };
  const error = errorDatos(datos);
  const r = computoPena(datos);

  return (
    <div className="mx-auto max-w-reading space-y-6">
      <div className="relative pl-4 border-l-2 border-accent">
        <Link href="/calcular" className="font-mono text-xs text-ink-muted hover:text-accent transition-colors">← calculadoras</Link>
        <h1 className="font-mono text-2xl font-bold mt-1" style={{ color: "var(--color-accent)", textShadow: "0 0 12px rgba(var(--accent-c),0.4)" }}>
          Cómputo de pena
        </h1>
        <p className="font-mono text-xs text-ink-muted mt-0.5">Prisión preventiva imputable · libertad anticipada · fracciones de la pena</p>
      </div>

      <div className="rounded border border-line bg-surface p-4 space-y-4">
        <p className="font-mono text-xs uppercase tracking-widest" style={{ color: "var(--color-cyan)" }}>// datos</p>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="computo-pena-5" className={lbl}>Código que rige la causa</label>
            <select id="computo-pena-5" className={inp} value={regimen} onChange={e => setRegimen(e.target.value as Regimen)}>
              <option value="2017">CPP 2017 (Ley 19.293)</option>
              <option value="1980">CPP 1980 (Decreto-Ley 15.032)</option>
            </select>
          </div>
          <div>
            <label htmlFor="computo-pena-6" className={lbl}>Especie de pena</label>
            <select id="computo-pena-6" className={inp} value={especie} onChange={e => setEspecie(e.target.value as EspeciePena)}>
              <option value="penitenciaria">Penitenciaría (2 a 30 años)</option>
              <option value="prision">Prisión (3 a 24 meses)</option>
            </select>
          </div>
        </div>
        <p className="font-mono text-xs text-ink-muted">
          El CPP 2017 rige las causas iniciadas desde el 1/11/2017, según cuándo conoció el hecho el Ministerio Público (art. 402.1).
        </p>
        {regimen === "2017" && (
          <div className="space-y-4">
            <div>
              <label htmlFor="computo-pena-7" className={lbl}>Delito con exclusiones (arts. 301 bis y 301 ter)</label>
              <select id="computo-pena-7" className={inp} value={delito} onChange={e => setDelito(e.target.value)}>
                <option value="">Ninguno de la lista</option>
                <optgroup label="Excluidos (art. 301 bis)">
                  {DELITOS_EXCLUIDOS.filter(d => d.bis).map(d => <option key={d.id} value={d.id}>{d.label}</option>)}
                </optgroup>
                <optgroup label="Excluidos con reiteración o reincidencia (art. 301 ter)">
                  {DELITOS_EXCLUIDOS.filter(d => !d.bis).map(d => <option key={d.id} value={d.id}>{d.label}</option>)}
                </optgroup>
              </select>
            </div>
            {delitoSel && (
              <>
                {delitoSel.ter && (
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input type="checkbox" checked={reiteracion} onChange={e => setReiteracion(e.target.checked)} className="accent-accent" />
                    <span className="font-mono text-xs text-ink-muted">Hay reiteración o reincidencia (art. 301 ter)</span>
                  </label>
                )}
                <label className="flex items-center gap-2 cursor-pointer">
                  <input type="checkbox" checked={tentativa} onChange={e => setTentativa(e.target.checked)} className="accent-accent" />
                  <span className="font-mono text-xs text-ink-muted">Delito en grado de tentativa</span>
                </label>
              </>
            )}
            <label className="flex items-center gap-2 cursor-pointer">
              <input type="checkbox" checked={eliminativas} onChange={e => setEliminativas(e.target.checked)} className="accent-accent" />
              <span className="font-mono text-xs text-ink-muted">Confirmo que la sentencia impuso medidas de seguridad eliminativas (CP art. 92)</span>
            </label>
            <div className="grid gap-4 sm:grid-cols-2">
              {conReiteracion && (
                <div>
                  <label htmlFor="computo-pena-9" className={lbl}>Fecha del primer hecho</label>
                  <input id="computo-pena-9" className={inp} type="date" value={fechaPrimerHecho} onChange={e => setFechaPrimerHecho(e.target.value)} />
                </div>
              )}
              {(delitoSel?.bis || conReiteracion || eliminativas) && (
                <div>
                  <label htmlFor="computo-pena-8" className={lbl}>{conReiteracion ? "Fecha del último hecho" : "Fecha del hecho"}</label>
                  <input id="computo-pena-8" className={inp} type="date" value={fechaHecho} onChange={e => setFechaHecho(e.target.value)} />
                </div>
              )}
            </div>
          </div>
        )}
        <div>
          <label htmlFor="computo-pena-10" className={lbl}>¿La privación de libertad fue continua desde la detención?</label>
          <select id="computo-pena-10" className={inp} value={continua ? "si" : "no"} onChange={e => setContinua(e.target.value === "si")}>
            <option value="si">Sí, sin interrupciones</option>
            <option value="no">No, o no hubo preventiva</option>
          </select>
        </div>
        {continua ? (
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="computo-pena-1" className={lbl}>Fecha de detención</label>
              <input id="computo-pena-1" className={inp} type="date" value={fechaDetencion} onChange={e => setFechaDetencion(e.target.value)} />
              <p className="font-mono text-xs text-ink-muted mt-1">La pena se computa desde este día: la preventiva ya queda incluida.</p>
            </div>
            <div>
              <label htmlFor="computo-pena-2" className={lbl}>Fecha de sentencia condenatoria</label>
              <input id="computo-pena-2" className={inp} type="date" value={fechaSentencia} onChange={e => setFechaSentencia(e.target.value)} />
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="computo-pena-12" className={lbl}>Fecha desde la que se cumple la pena</label>
                <input id="computo-pena-12" className={inp} type="date" value={fechaCumplimiento} onChange={e => setFechaCumplimiento(e.target.value)} />
              </div>
              <div>
                <label htmlFor="computo-pena-13" className={lbl}>Preventiva a descontar</label>
                <select id="computo-pena-13" className={inp} value={porPeriodos ? "periodos" : "dias"} onChange={e => setPorPeriodos(e.target.value === "periodos")}>
                  <option value="dias">Cantidad de días</option>
                  <option value="periodos">Períodos con fecha de inicio y fin</option>
                </select>
              </div>
            </div>
            {!porPeriodos ? (
              <div>
                <label htmlFor="computo-pena-14" className={lbl}>Días de preventiva</label>
                <input id="computo-pena-14" className={inp} type="number" min="0" step="1" placeholder="0" value={diasPreventiva} onChange={e => setDiasPreventiva(e.target.value)} />
              </div>
            ) : (
              <div className="space-y-3">
                {periodos.map((p, k) => (
                  <div key={k} className="grid gap-3 sm:grid-cols-[1fr_1fr_auto] items-end">
                    <div>
                      <label htmlFor={`periodo-desde-${k}`} className={lbl}>Período {k + 1}: inicio</label>
                      <input id={`periodo-desde-${k}`} className={inp} type="date" value={p.desde} onChange={e => cambiarPeriodo(k, { desde: e.target.value })} />
                    </div>
                    <div>
                      <label htmlFor={`periodo-hasta-${k}`} className={lbl}>Período {k + 1}: fin</label>
                      <input id={`periodo-hasta-${k}`} className={inp} type="date" value={p.hasta} onChange={e => cambiarPeriodo(k, { hasta: e.target.value })} />
                    </div>
                    <button type="button" aria-label={`Quitar el período ${k + 1}`} disabled={periodos.length === 1} onClick={() => setPeriodos(ps => ps.filter((_, j) => j !== k))}
                      className="rounded border border-line px-3 py-2 font-mono text-xs text-ink-muted hover:border-accent hover:text-accent disabled:opacity-60">Quitar</button>
                  </div>
                ))}
                <button type="button" onClick={() => setPeriodos(ps => [...ps, { desde: "", hasta: "" }])}
                  className="rounded border border-line px-3 py-2 font-mono text-xs text-ink-muted hover:border-accent hover:text-accent">Agregar período</button>
                <p className="font-mono text-xs text-ink-muted">Se cuentan el primer y el último día, y ningún día dos veces.</p>
              </div>
            )}
          </div>
        )}
        <div className="grid gap-4 sm:grid-cols-3">
          <div>
            <label htmlFor="computo-pena-3" className={lbl}>Pena — años</label>
            <input id="computo-pena-3" className={inp} type="number" min="0" placeholder="0" value={penaAnios} onChange={e => setPenaAnios(e.target.value)} />
          </div>
          <div>
            <label htmlFor="computo-pena-4" className={lbl}>Pena — meses</label>
            <input id="computo-pena-4" className={inp} type="number" min="0" step="1" placeholder="0" value={penaMeses} onChange={e => setPenaMeses(e.target.value)} />
          </div>
          <div>
            <label htmlFor="computo-pena-11" className={lbl}>Pena — días</label>
            <input id="computo-pena-11" className={inp} type="number" min="0" step="1" placeholder="0" value={penaDias} onChange={e => setPenaDias(e.target.value)} />
          </div>
        </div>
      </div>

      <div className="rounded border border-line bg-surface p-4 space-y-1">
        <p className="font-mono text-xs uppercase tracking-widest mb-3" style={{ color: "var(--color-cyan)" }}>// cómputo</p>
        {!r ? (
          <p className="font-mono text-xs text-ink-muted">{error ?? "Fechas o cantidades fuera de rango."}</p>
        ) : (
          <>
            {[
              ["Pena impuesta", r.pena],
              ["Inicio del cómputo", fmtDate(r.inicio)],
              ["Días totales", enDias(r.diasTotales)],
              ...r.preventiva.periodos.map((p, k) => [`Preventiva, período ${k + 1}: ${dmy(p.desde)} al ${dmy(p.hasta)}`, enDias(p.dias)]),
              r.preventiva.incluida
                ? ["Preventiva hasta la sentencia, ya incluida desde el inicio", enDias(r.preventiva.total)]
                : ["Total de preventiva descontada", enDias(r.preventiva.total)],
            ].map(([l, v]) => (
              <div key={l} className="flex justify-between items-baseline py-1.5 border-b border-line last:border-0">
                <span className="font-mono text-xs text-ink-muted">{l}</span>
                <span className="font-mono text-sm text-ink">{v}</span>
              </div>
            ))}

            <div className="mt-4 space-y-2">
              {[...r.avisosPreventiva, ...r.avisos].map(a => (
                <p key={a} className="font-mono text-xs text-ink border-l-2 border-accent pl-3 py-1">{a}</p>
              ))}
              {[
                ...r.hitos.map(h => ({ nota: "", ...h, color: h.id === "dos-tercios" ? "#c084fc" : "#4ade80" })),
                { id: "fin", label: "Vencimiento de la pena", norma: "", nota: "", ...r.fin, color: "#f87171" },
              ].map(({ id, label, norma, nota, fecha, cumplida, color }) => (
                <div key={id} className="py-2 px-3 rounded" style={{ background: `${color}10`, border: `1px solid ${color}30` }}>
                  <div className="flex justify-between items-baseline gap-3">
                  <span className="font-mono text-xs" style={{ color }}>{label}{norma && ` (${norma})`}</span>
                  <span className="font-mono text-sm font-bold text-right" style={{ color }}>
                    {!fecha ? "En cualquier tiempo" : cumplida ? `Ya cumplida: ${fmtDate(fecha)}` : fmtDate(fecha)}
                  </span>
                  </div>
                  {nota && <p className="font-mono text-sm font-bold mt-1" style={{ color }}>{nota}.</p>}
                </div>
              ))}
              <p className="font-mono text-xs text-ink border-l-2 border-accent pl-3 py-1">{r.notas[r.notas.length - 1]}</p>
              {r.notas.slice(0, -1).map(n => <p key={n} className="font-mono text-xs text-ink-muted border-l border-line pl-3 py-1">{n}</p>)}
            </div>
          </>
        )}
      </div>
      <p className="font-mono text-xs text-ink border-l-2 border-accent pl-3">{AVISO_CRITERIOS}</p>
      <p className="nota-calc">
        La pena se liquida por calendario: se suman los años y los meses de una sola vez y al final los días. {AVISO_FIN_DE_MES} La mitad y los dos
        tercios se calculan sobre los días reales entre el inicio y el vencimiento, y la fracción de día se redondea hacia arriba. Cada
        fecha indica cuándo se cumple la fracción: la decisión es judicial. No incluye redención por trabajo o estudio, salidas
        transitorias ni la libertad condicional del art. 327 del CPP 1980. CPP 1980 arts. 321 y 328, CPP 2017 arts. 16, 291, 298, 301 bis,
        301 ter y 402, y CP arts. 15, 68, 69 y 92, verificados en IMPO el 28/12/2026.
      </p>
    </div>
  );
}
