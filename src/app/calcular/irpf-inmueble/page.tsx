"use client";
import { useState, useMemo } from "react";
import { UI, VALORES, paraInput, fmtValor, fechaTexto } from "@/lib/valores";
import Link from "next/link";
import { fmt, pos } from "@/lib/calc";

interface Inputs {
  precioVenta: string;
  costoAdquisicion: string;
  uiAdquisicion: string;
  uiActual: string;
  esViviendaPermanente: boolean;
  criterio: "ficto" | "real";
}

function calc(i: Inputs) {
  const pv = pos(i.precioVenta) || 0;
  const ca = pos(i.costoAdquisicion) || 0;
  const uiAdq = pos(i.uiAdquisicion) || 1;
  const uiAct = pos(i.uiActual) || 1;
  if (!pv) return null;

  // Ficto (T.O. 2023, Título 7, art. 29): 15% del precio, solo inmuebles no rurales adquiridos antes del 1/7/2007. Tasa 12% (art. 37)
  const baseFicto = pv * 0.15;
  const impFicto = baseFicto * 0.12;

  // Real (art. 29): precio menos costo fiscal actualizado por UI (más mejoras documentadas y el ITP del vendedor, no incluidos aquí)
  const costoActualizado = ca * (uiAct / uiAdq);
  const gananciaReal = Math.max(0, pv - costoActualizado);
  const impReal = gananciaReal * 0.12;

  // Exoneración de vivienda permanente con reinversión (art. 38 lit. L): la persona declara que cumple las condiciones
  const impFinal = i.esViviendaPermanente ? 0 : (i.criterio === "ficto" ? impFicto : impReal);

  return { baseFicto, impFicto, costoActualizado, gananciaReal, impReal, impFinal, exonerado: i.esViviendaPermanente };
}

const inp = "w-full rounded border border-line bg-paper px-3 py-2 font-mono text-sm text-ink focus:outline-none focus:border-accent focus:shadow-[0_0_0_1px_rgba(var(--accent-c),0.2)] transition-all";
const lbl = "block font-mono text-xs uppercase tracking-wide text-ink-muted mb-1";

export default function IrpfInmueblePage() {
  const [s, setS] = useState<Inputs>({ precioVenta: "", costoAdquisicion: "", uiAdquisicion: "1", uiActual: paraInput(UI()), esViviendaPermanente: false, criterio: "ficto" });
  const r = useMemo(() => calc(s), [s]);

  return (
    <div className="mx-auto max-w-reading space-y-6">
      <div className="relative pl-4 border-l-2 border-accent">
        <Link href="/calcular" className="font-mono text-xs text-ink-muted hover:text-accent transition-colors">← calculadoras</Link>
        <h1 className="font-mono text-2xl font-bold mt-1" style={{ color: "var(--color-accent)", textShadow: "0 0 12px rgba(var(--accent-c),0.4)" }}>
          IRPF venta de inmueble
        </h1>
        <p className="font-mono text-xs text-ink-muted mt-0.5">Título 7 T.O. — retención escribano</p>
      </div>

      <div className="rounded border border-line bg-surface p-4 space-y-4">
        <p className="font-mono text-xs uppercase tracking-widest" style={{ color: "var(--color-cyan)" }}>// datos</p>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="irpf-inmueble-1" className={lbl}>Criterio</label>
            <select id="irpf-inmueble-1" className={inp} value={s.criterio} onChange={e => setS(p => ({ ...p, criterio: e.target.value as "ficto" | "real" }))}>
              <option value="ficto">Ficto: 15% del precio (adquirido antes del 1/7/2007)</option>
              <option value="real">Real (precio − costo actualizado)</option>
            </select>
          </div>
          <div>
            <label htmlFor="irpf-inmueble-2" className={lbl}>Precio de venta ($)</label>
            <input id="irpf-inmueble-2" className={inp} type="number" min="0" placeholder="0" value={s.precioVenta} onChange={e => setS(p => ({ ...p, precioVenta: e.target.value }))} />
          </div>
          {s.criterio === "real" && (
            <>
              <div>
                <label htmlFor="irpf-inmueble-3" className={lbl}>Costo de adquisición ($)</label>
                <input id="irpf-inmueble-3" className={inp} type="number" min="0" placeholder="0" value={s.costoAdquisicion} onChange={e => setS(p => ({ ...p, costoAdquisicion: e.target.value }))} />
              </div>
              <div>
                <label htmlFor="irpf-inmueble-4" className={lbl}>UI a la fecha de adquisición</label>
                <input id="irpf-inmueble-4" className={inp} type="number" min="0" step="0.01" placeholder="1" value={s.uiAdquisicion} onChange={e => setS(p => ({ ...p, uiAdquisicion: e.target.value }))} />
              </div>
              <div>
                <label htmlFor="irpf-inmueble-5" className={lbl}>UI actual (al {fechaTexto(VALORES.ui.fecha!)}: {fmtValor(UI(), 4)})</label>
                <input id="irpf-inmueble-5" className={inp} type="number" min="0" step="0.01" placeholder={paraInput(UI())} value={s.uiActual} onChange={e => setS(p => ({ ...p, uiActual: e.target.value }))} />
              </div>
            </>
          )}
        </div>
        <label className="flex items-center gap-2 cursor-pointer">
          <input type="checkbox" checked={s.esViviendaPermanente} onChange={e => setS(p => ({ ...p, esViviendaPermanente: e.target.checked }))} className="accent-accent" />
          <span className="font-mono text-xs text-ink-muted">Vivienda permanente y se cumplen las condiciones de reinversión del art. 38 lit. L (exonera)</span>
        </label>
      </div>

      <div className="rounded border border-line bg-surface p-4 space-y-1">
        <p className="font-mono text-xs uppercase tracking-widest mb-3" style={{ color: "var(--color-cyan)" }}>// IRPF estimado</p>
        {!r ? (
          <p className="font-mono text-xs text-ink-muted">Completá los datos para ver el cálculo.</p>
        ) : r.exonerado ? (
          <p className="font-mono text-sm" style={{ color: "var(--color-accent)" }}>Exonerado por vivienda permanente — retención: {fmt(0)}</p>
        ) : (
          <>
            {s.criterio === "ficto" ? [
              ["Renta ficta (15% del precio)", fmt(r.baseFicto)],
              ["Tasa IRPF (12%)", fmt(r.impFicto)],
            ] : [
              ["Costo actualizado por UI", fmt(r.costoActualizado)],
              ["Ganancia real", fmt(r.gananciaReal)],
              ["Tasa IRPF (12%)", fmt(r.impReal)],
            ].map(([l, v]) => (
              <div key={l} className="flex justify-between items-baseline py-1.5 border-b border-line last:border-0">
                <span className="font-mono text-xs text-ink-muted">{l}</span>
                <span className="font-mono text-sm text-ink">{v}</span>
              </div>
            ))}
            <div className="flex justify-between items-baseline py-2 mt-1 border-t-2 border-accent">
              <span className="font-mono text-xs uppercase tracking-widest font-bold" style={{ color: "var(--color-accent)" }}>Retención IRPF</span>
              <span className="font-mono text-xl font-bold" style={{ color: "var(--color-accent)", textShadow: "0 0 10px rgba(var(--accent-c),0.3)" }}>{fmt(r.impFinal)}</span>
            </div>
          </>
        )}
      </div>
      <p className="font-mono text-xs text-ink-muted border-l border-line pl-3">T.O. 2023 de la DGI, Título 7: renta (art. 29), tasa 12% (art. 37) y exoneraciones (art. 38), verificados en IMPO en
        diciembre de 2026. El ficto del 15% solo puede elegirse para inmuebles no rurales adquiridos antes del 1/7/2007. El precio
        nunca puede ser menor que el valor real de Catastro. Exoneración de vivienda permanente (lit. L): operación de hasta 1.200.000 UI,
        al menos 50% reinvertido en una nueva vivienda permanente de hasta 1.800.000 UI, dentro de 12 meses. También están exoneradas
        las operaciones de hasta 30.000 UI si en el año no superan 90.000 UI (lit. I).</p>
    </div>
  );
}
