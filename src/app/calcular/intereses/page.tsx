"use client";
import { useState, useMemo, useEffect } from "react";
import Link from "next/link";
import { DetalleIpc, FuenteIpc } from "@/components/DetalleIpc";
import { fmt, fmtN, pos, hoyLocal } from "@/lib/calc";
import { factorIpc, interes, IPC } from "@/lib/ipc";
import { MORA_BPS, moraBpsAnual } from "@/lib/valores";

const inp = "w-full rounded border border-line bg-paper px-3 py-2 font-mono text-sm text-ink focus:outline-none focus:border-accent focus:shadow-[0_0_0_1px_rgba(var(--accent-c),0.2)] transition-all";
const lbl = "block font-mono text-xs uppercase tracking-wide text-ink-muted mb-1";

/** Decreto-Ley 14.500 art. 4 y Código Civil art. 2207 inc. 2 */
const TASA_LEGAL = "6";
const MORA = MORA_BPS[MORA_BPS.length - 1];
const dma = (f: string) => f.split("-").reverse().join("/");

export default function InteresesPage() {
  const [capital, setCapital] = useState("");
  const [actualizar, setActualizar] = useState(true);
  const [nacimiento, setNacimiento] = useState("");
  const [desde, setDesde] = useState("");
  const [hasta, setHasta] = useState("");
  // la fecha de hoy se pone en el navegador: la página se genera de antemano y la del servidor quedaría vieja
  useEffect(() => { const h = hoyLocal(); setHasta(v => v || h); }, []);
  const [tasa, setTasa] = useState<"legal" | "bps" | "otra">("legal");
  const [tasaManual, setTasaManual] = useState("");
  const tasaAnual = tasa === "otra" ? tasaManual : tasa === "bps" ? String(moraBpsAnual(MORA.valor)) : TASA_LEGAL;
  const [modalidad, setModalidad] = useState<"simple" | "compuesto">("simple");

  function elegirTasa(x: typeof tasa) {
    setTasa(x);
    // el recargo del BPS se capitaliza y corre sobre la deuda, sin IPC; al salir de él vuelve lo del D.L. 14.500
    if (x === "bps" || tasa === "bps") {
      setActualizar(x !== "bps");
      setModalidad(x === "bps" ? "compuesto" : "simple");
    }
  }

  const r = useMemo(() => {
    const C = pos(capital) || 0;
    // sin fecha propia, los intereses corren desde el nacimiento o la exigibilidad
    const desdeInteres = desde || (actualizar ? nacimiento : "");
    if (!C || !desdeInteres || !hasta || !tasaAnual) return null;
    const ipc = actualizar ? factorIpc(nacimiento, hasta) : null;
    if (actualizar && !ipc) return null;
    const actualizado = C * (ipc?.factor ?? 1);
    const i = interes(actualizado, pos(tasaAnual), desdeInteres, hasta, modalidad);
    return i && { ipc, actualizado, dias: i.dias, intereses: i.interes, total: actualizado + i.interes };
  }, [capital, actualizar, nacimiento, desde, hasta, tasaAnual, modalidad]);

  return (
    <div className="mx-auto max-w-reading space-y-6">
      <div className="relative pl-4 border-l-2 border-accent">
        <Link href="/calcular" className="font-mono text-xs text-ink-muted hover:text-accent transition-colors">← calculadoras</Link>
        <h1 className="font-mono text-2xl font-bold mt-1" style={{ color: "var(--color-accent)", textShadow: "0 0 12px rgba(var(--accent-c),0.4)" }}>
          Intereses moratorios
        </h1>
        <p className="font-mono text-xs text-ink-muted mt-0.5">Interés sobre el valor actualizado de la deuda · Decreto-Ley 14.500 art. 4</p>
      </div>

      <div className="rounded border border-line bg-surface p-4 space-y-4">
        <p className="font-mono text-xs uppercase tracking-widest" style={{ color: "var(--color-cyan)" }}>// datos</p>

        <div>
          <label htmlFor="intereses-1" className={lbl}>Capital ($)</label>
          <input id="intereses-1" className={inp} type="number" min="0" placeholder="0" value={capital} onChange={e => setCapital(e.target.value)} />
        </div>

        <div>
          <label htmlFor="intereses-7" className={lbl}>Valor sobre el que corre el interés</label>
          <select id="intereses-7" className={inp} value={actualizar ? "ipc" : "no"} onChange={e => setActualizar(e.target.value === "ipc")}>
            <option value="ipc">Actualizar el capital por IPC (D.L. 14.500 art. 2)</option>
            <option value="no">El capital que ingreso ya está actualizado</option>
          </select>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          {actualizar && (
            <div>
              <label htmlFor="intereses-8" className={lbl}>Nacimiento o exigibilidad</label>
              <input id="intereses-8" className={inp} type="date" min={`${IPC.primerMes}-01`} value={nacimiento} onChange={e => setNacimiento(e.target.value)} />
            </div>
          )}
          <div>
            <label htmlFor="intereses-2" className={lbl}>Intereses desde</label>
            <input id="intereses-2" className={inp} type="date" value={desde} onChange={e => setDesde(e.target.value)} />
            {actualizar && <p className="font-mono text-xs text-ink-muted mt-1">Vacío: desde el nacimiento o la exigibilidad.</p>}
          </div>
          <div>
            <label htmlFor="intereses-3" className={lbl}>Fecha de pago</label>
            <input id="intereses-3" className={inp} type="date" value={hasta} onChange={e => setHasta(e.target.value)} />
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="intereses-4" className={lbl}>Tasa</label>
            <select id="intereses-4" className={inp} value={tasa} onChange={e => elegirTasa(e.target.value as typeof tasa)}>
              <option value="legal">6% anual (D.L. 14.500 art. 4)</option>
              <option value="bps">Solo deudas con el BPS: recargo por mora ({MORA.valor.toLocaleString("es-UY", { minimumFractionDigits: 2 })}% mensual, capitaliza cada 4 meses)</option>
              <option value="otra">Ingresar otra tasa</option>
            </select>
          </div>
          {tasa === "otra" && (
            <div>
              <label htmlFor="intereses-5" className={lbl}>Tasa anual (%)</label>
              <input id="intereses-5" className={inp} type="number" min="0" step="0.01" placeholder="0.00" value={tasaManual} onChange={e => setTasaManual(e.target.value)} />
            </div>
          )}
          <div>
            <label htmlFor="intereses-6" className={lbl}>Modalidad</label>
            <select id="intereses-6" className={inp} value={modalidad} onChange={e => setModalidad(e.target.value as "simple" | "compuesto")}>
              <option value="simple">Interés simple</option>
              <option value="compuesto">Interés compuesto</option>
            </select>
          </div>
        </div>
        {tasa === "bps" && (
          <p className="font-mono text-xs text-ink border-l-2 border-accent pl-3">
            Usalo solo para deudas con el BPS. Es el recargo que informa desde el {dma(MORA.desde)} hasta el {dma(MORA.hasta)} (<a href={MORA.fuente} target="_blank" rel="noreferrer" className="underline hover:text-accent">Valores actuales</a>), aplicado a todo el período. Para otros meses puede ser distinto: verificalo.
          </p>
        )}
        {tasa === "bps" && hasta > MORA.hasta && (
          <p role="status" className="font-mono text-xs text-ink border-l-2 border-accent pl-3">
            El recargo del BPS no está revisado para el {dma(hasta)}: se usa el último, que valía hasta el {dma(MORA.hasta)}. Confirmalo en «Valores actuales» del BPS; si cambió, elegí «Ingresar otra tasa».
          </p>
        )}
      </div>

      <div className="rounded border border-line bg-surface p-4 space-y-1">
        <p className="font-mono text-xs uppercase tracking-widest mb-3" style={{ color: "var(--color-cyan)" }}>// resultado</p>
        {!r ? (
          <p className="font-mono text-xs text-ink-muted">Completá capital, fechas y tasa. El pago no puede ser anterior a las otras fechas.</p>
        ) : (
          <>
            {r.ipc && <DetalleIpc a={r.ipc} />}
            {[
              [r.ipc ? "Capital actualizado" : "Capital ingresado (ya actualizado)", fmt(r.actualizado)],
              [`Días de interés`, `${fmtN(r.dias, 0)} días`],
              [`Tasa anual`, `${tasaAnual}%`],
              [`Intereses (${modalidad}, sobre el valor actualizado)`, fmt(r.intereses)],
            ].map(([l, v]) => (
              <div key={l} className="flex justify-between items-baseline py-1.5 border-b border-line last:border-0">
                <span className="font-mono text-xs text-ink-muted">{l}</span>
                <span className="font-mono text-sm text-ink">{v}</span>
              </div>
            ))}
            <div className="flex justify-between items-baseline py-2 mt-1 border-t-2 border-accent">
              <span className="font-mono text-xs uppercase tracking-widest font-bold" style={{ color: "var(--color-accent)" }}>Total a cobrar</span>
              <span className="font-mono text-xl font-bold" style={{ color: "var(--color-accent)", textShadow: "0 0 10px rgba(var(--accent-c),0.3)" }}>{fmt(r.total)}</span>
            </div>
          </>
        )}
      </div>
      <p className="nota-calc">
        Tasa del 6% anual (Decreto-Ley 14.500 art. 4 y Código Civil art. 2207). Ámbito: obligaciones que se resuelven en el pago de una suma de dinero, reclamadas en un proceso jurisdiccional o arbitral por una persona privada, física o jurídica (art. 1). También los créditos laborales reconocidos por sentencia, desde su exigibilidad (Ley 18.572 art. 16). Fuera de ese ámbito, el interés legal del Código Civil es del 12% anual (art. 2207): para ese o para uno pactado, ingresá otra tasa. Los intereses, legales o convencionales, se calculan sobre el valor actualizado (art. 4). Año de 365 días. No calcula multas; el único recargo es el del BPS, solo para deudas con ese organismo. <FuenteIpc />
      </p>
    </div>
  );
}
