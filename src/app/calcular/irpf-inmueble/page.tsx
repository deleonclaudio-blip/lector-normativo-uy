"use client";
import { useState } from "react";
import Link from "next/link";
import { UsarUi } from "@/components/Valores";
import { anteriorALaUI, dmy, fechasUI, type DatosIrpfInmueble } from "@/lib/irpfInmueble";
import { ResultadoIrpf } from "./Resultado";

const inp = "w-full rounded border border-line bg-paper px-3 py-2 font-mono text-sm text-ink focus:outline-none focus:border-accent focus:shadow-[0_0_0_1px_rgba(var(--accent-c),0.2)] transition-all";
const lbl = "block font-mono text-xs uppercase tracking-wide text-ink-muted mb-1";

const VARIOS_DUENOS =
  "Si hay varios dueños, el tope de 1.200.000 UI se compara con el monto que corresponde a quien pide la devolución, no con el precio total: indicá su porcentaje.";

const CRITERIO_TOPE =
  "La ley dice «monto de la operación». Acá se toma el mayor entre el precio y el valor real de Catastro, con la UI del último día del mes anterior a la venta: ese criterio surge de los instructivos de la DGI de los formularios 1700 y 5700.";

const CONDICIONES = [
  ["mitadReinvertida", "Al menos el 50% del producido se destina a una nueva vivienda permanente"],
  ["dentroDe12Meses", "No pasan más de 12 meses entre las dos operaciones"],
  ["nuevaHasta1800000", "La nueva vivienda vale hasta 1.800.000 UI"],
] as const;

export default function IrpfInmueblePage() {
  const [s, setS] = useState<DatosIrpfInmueble>({ precioVenta: "", valorCatastro: "", fechaAdquisicion: "", fechaVenta: "", esRural: null, heredadoODonado: false, costoAdquisicion: "", costoYaActualizado: "", itp: "", uiAdquisicion: "", uiActual: "", esViviendaPermanente: false, porcentaje: "100", mitadReinvertida: false, dentroDe12Meses: false, nuevaHasta1800000: false, criterio: "ficto" });
  const ui = fechasUI(s);
  const sinUI = anteriorALaUI(s);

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
              <option value="ficto">Ficto: 15% (no rural, adquirido antes del 1/7/2007)</option>
              <option value="real">Real (precio − costo actualizado − ITP)</option>
            </select>
          </div>
          <div>
            <label htmlFor="irpf-inmueble-2" className={lbl}>Precio de venta ($)</label>
            <input id="irpf-inmueble-2" className={inp} type="number" min="0" placeholder="0" value={s.precioVenta} onChange={e => setS(p => ({ ...p, precioVenta: e.target.value }))} />
          </div>
          <div>
            <label htmlFor="irpf-inmueble-6" className={lbl}>Valor real de Catastro vigente ($)</label>
            <input id="irpf-inmueble-6" className={inp} type="number" min="0" placeholder="0" value={s.valorCatastro} onChange={e => setS(p => ({ ...p, valorCatastro: e.target.value }))} />
          </div>
          <div>
            <label htmlFor="irpf-inmueble-7" className={lbl}>Fecha de adquisición</label>
            <input id="irpf-inmueble-7" className={inp} type="date" value={s.fechaAdquisicion} onChange={e => setS(p => ({ ...p, fechaAdquisicion: e.target.value }))} />
          </div>
          <div>
            <label htmlFor="irpf-inmueble-9" className={lbl}>Fecha de venta</label>
            <input id="irpf-inmueble-9" className={inp} type="date" value={s.fechaVenta} onChange={e => setS(p => ({ ...p, fechaVenta: e.target.value }))} />
          </div>
          <div>
            <label htmlFor="irpf-inmueble-8" className={lbl}>¿Es rural?</label>
            <select id="irpf-inmueble-8" className={inp} value={s.esRural === null ? "" : s.esRural ? "si" : "no"} onChange={e => setS(p => ({ ...p, esRural: e.target.value === "" ? null : e.target.value === "si" }))}>
              <option value="">Elegí una opción</option>
              <option value="no">No</option>
              <option value="si">Sí</option>
            </select>
          </div>
          {s.criterio === "real" && (
            <>
              <div>
                <label htmlFor="irpf-inmueble-10" className={lbl}>ITP a cargo del vendedor ($)</label>
                <input id="irpf-inmueble-10" className={inp} type="number" min="0" placeholder="0" value={s.itp} onChange={e => setS(p => ({ ...p, itp: e.target.value }))} />
              </div>
              {sinUI ? (
                <div>
                  <label htmlFor="irpf-inmueble-11" className={lbl}>Costo de adquisición ya actualizado ($)</label>
                  <input id="irpf-inmueble-11" className={inp} type="number" min="0" placeholder="por IPC hasta el 1/6/2002 y después por UI" value={s.costoYaActualizado} onChange={e => setS(p => ({ ...p, costoYaActualizado: e.target.value }))} />
                </div>
              ) : (
                <>
                  <div>
                    <label htmlFor="irpf-inmueble-3" className={lbl}>Costo de adquisición ($)</label>
                    <input id="irpf-inmueble-3" className={inp} type="number" min="0" placeholder="valor sin actualizar" value={s.costoAdquisicion} onChange={e => setS(p => ({ ...p, costoAdquisicion: e.target.value }))} />
                  </div>
                  <div>
                    <label htmlFor="irpf-inmueble-4" className={lbl}>UI de la compra: {ui.compra ? `valor del ${dmy(ui.compra)}` : "primer día del mes siguiente"}</label>
                    <input id="irpf-inmueble-4" className={inp} type="number" min="0" step="0.0001" placeholder="valor de ese día" value={s.uiAdquisicion} onChange={e => setS(p => ({ ...p, uiAdquisicion: e.target.value }))} />
                    <UsarUi fecha={ui.compra} usar={(x) => setS(p => ({ ...p, uiAdquisicion: x }))} />
                  </div>
                </>
              )}
            </>
          )}
          {((s.criterio === "real" && !sinUI) || s.esViviendaPermanente) && (
            <div>
              <label htmlFor="irpf-inmueble-5" className={lbl}>UI de la venta: {ui.venta ? `valor del ${dmy(ui.venta)}` : "último día del mes anterior"}</label>
              <input id="irpf-inmueble-5" className={inp} type="number" min="0" step="0.0001" placeholder="valor de ese día" value={s.uiActual} onChange={e => setS(p => ({ ...p, uiActual: e.target.value }))} />
              <UsarUi fecha={ui.venta} usar={(x) => setS(p => ({ ...p, uiActual: x }))} />
            </div>
          )}
        </div>
        <label className="flex items-center gap-2 cursor-pointer">
          <input type="checkbox" checked={s.heredadoODonado} onChange={e => setS(p => ({ ...p, heredadoODonado: e.target.checked }))} className="accent-accent" />
          <span className="font-mono text-xs text-ink-muted">El inmueble fue heredado o donado, o se adquirió sin precio</span>
        </label>
        <label className="flex items-center gap-2 cursor-pointer">
          <input type="checkbox" checked={s.esViviendaPermanente} onChange={e => setS(p => ({ ...p, esViviendaPermanente: e.target.checked }))} className="accent-accent" />
          <span className="font-mono text-xs text-ink-muted">Se vende la vivienda permanente y se pide la exoneración del art. 38 lit. L</span>
        </label>
        {s.esViviendaPermanente && (
          <div className="space-y-2 pl-6">
            <p className="font-mono text-xs text-ink-muted">Confirmá cada condición. Tope de 1.200.000 UI: {CRITERIO_TOPE} {VARIOS_DUENOS}</p>
            <div>
              <label htmlFor="irpf-inmueble-12" className={lbl}>Parte de quien pide la devolución (%)</label>
              <input id="irpf-inmueble-12" className={inp} type="number" min="0" max="100" step="0.01" value={s.porcentaje} onChange={e => setS(p => ({ ...p, porcentaje: e.target.value }))} />
            </div>
            {CONDICIONES.map(([k, texto]) => (
              <label key={k} className="flex items-center gap-2 cursor-pointer">
                <input type="checkbox" checked={s[k]} onChange={e => setS(p => ({ ...p, [k]: e.target.checked }))} className="accent-accent" />
                <span className="font-mono text-xs text-ink-muted">{texto}</span>
              </label>
            ))}
          </div>
        )}
      </div>

      <ResultadoIrpf s={s} />
      <p className="nota-calc">T.O. 2023 de la DGI, Título 7: renta (art. 29), tasa 12% (art. 37) y exoneraciones (art. 38), verificados en IMPO en
        diciembre de 2026. El ficto del 15% solo puede elegirse para inmuebles no rurales adquiridos antes del 1/7/2007. El valor
        considerado nunca puede ser menor que el valor real de Catastro. En el criterio real, el costo se actualiza
        con la UI del primer día del mes siguiente a la compra y la del último día del mes anterior a la venta, y se resta el ITP del vendedor. No
        incluye las mejoras documentadas, que también se restan. Exoneración de vivienda permanente (lit. L): operación de hasta 1.200.000 UI,
        al menos 50% reinvertido en una nueva vivienda permanente de hasta 1.800.000 UI, dentro de 12 meses. {CRITERIO_TOPE} {VARIOS_DUENOS} También están exoneradas
        las operaciones de hasta 30.000 UI si en el año no superan 90.000 UI (lit. I).</p>
    </div>
  );
}
