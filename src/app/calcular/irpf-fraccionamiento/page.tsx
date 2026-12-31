"use client";
import { useState, useMemo } from "react";
import Link from "next/link";
import { UsarUi, useFechaCalculo } from "@/components/Valores";
import { fmt, fmtN, pos } from "@/lib/calc";

const inp = "w-full rounded border border-line bg-paper px-3 py-2 font-mono text-sm text-ink focus:outline-none focus:border-accent focus:shadow-[0_0_0_1px_rgba(var(--accent-c),0.2)] transition-all";
const lbl = "block font-mono text-xs uppercase tracking-wide text-ink-muted mb-1";

export default function IrpfFraccionamientoPage() {
  const [costoAdquisicion, setCostoAdquisicion] = useState("");
  const [superficieTotal, setSuperficieTotal] = useState("");
  const [superficieVendida, setSuperficieVendida] = useState("");
  const [precioVenta, setPrecioVenta] = useState("");
  const [uiAdquisicion, setUiAdquisicion] = useState("");
  const [uiVenta, setUiVenta] = useState("");
  const [hoy] = useFechaCalculo();

  const r = useMemo(() => {
    const ca = pos(costoAdquisicion);
    const st = pos(superficieTotal);
    const sv = pos(superficieVendida);
    const pv = pos(precioVenta);
    const uia = pos(uiAdquisicion.replace(",", "."));
    const uiv = pos(uiVenta.replace(",", "."));
    if (!ca || !st || !sv || st <= 0 || sv <= 0 || sv > st) return null;

    const fraccion = sv / st;
    const costoFraccion = ca * fraccion;

    // El costo se actualiza por UI: sin los dos valores no hay renta ni impuesto que mostrar
    let costoActualizado: number | null = null;
    let factorUI: number | null = null;
    if (uia > 0 && uiv > 0) {
      factorUI = uiv / uia;
      costoActualizado = costoFraccion * factorUI;
    }

    const baseIRPF = pv > 0 && costoActualizado != null ? Math.max(0, pv - costoActualizado) : null;
    const faltaUi = pv > 0 && costoActualizado == null;
    const irpf = baseIRPF != null ? baseIRPF * 0.12 : null; // IRPF Cat I: 12%

    return { fraccion, costoFraccion, costoActualizado, factorUI, baseIRPF, irpf, faltaUi };
  }, [costoAdquisicion, superficieTotal, superficieVendida, precioVenta, uiAdquisicion, uiVenta]);

  return (
    <div className="mx-auto max-w-reading space-y-6">
      <div className="relative pl-4 border-l-2 border-accent">
        <Link href="/calcular" className="font-mono text-xs text-ink-muted hover:text-accent transition-colors">← calculadoras</Link>
        <h1 className="font-mono text-2xl font-bold mt-1" style={{ color: "var(--color-accent)", textShadow: "0 0 12px rgba(var(--accent-c),0.4)" }}>
          IRPF — Fraccionamiento de inmueble
        </h1>
        <p className="font-mono text-xs text-ink-muted mt-0.5">Prorrateo del valor de adquisición por superficie vendida</p>
      </div>

      <div className="rounded border border-line bg-surface p-4 space-y-4">
        <p className="font-mono text-xs uppercase tracking-widest" style={{ color: "var(--color-cyan)" }}>// inmueble original</p>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="irpf-fraccionamiento-1" className={lbl}>Costo de adquisición total ($)</label>
            <input id="irpf-fraccionamiento-1" className={inp} type="number" min="0" placeholder="0" value={costoAdquisicion} onChange={e => setCostoAdquisicion(e.target.value)} />
          </div>
          <div>
            <label htmlFor="irpf-fraccionamiento-2" className={lbl}>Superficie total original (m²)</label>
            <input id="irpf-fraccionamiento-2" className={inp} type="number" min="0" step="0.01" placeholder="0" value={superficieTotal} onChange={e => setSuperficieTotal(e.target.value)} />
          </div>
        </div>
        <p className="font-mono text-xs uppercase tracking-widest" style={{ color: "var(--color-cyan)" }}>// fracción a vender</p>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="irpf-fraccionamiento-3" className={lbl}>Superficie vendida (m²)</label>
            <input id="irpf-fraccionamiento-3" className={inp} type="number" min="0" step="0.01" placeholder="0" value={superficieVendida} onChange={e => setSuperficieVendida(e.target.value)} />
          </div>
          <div>
            <label htmlFor="irpf-fraccionamiento-4" className={lbl}>Precio de venta ($) — opcional</label>
            <input id="irpf-fraccionamiento-4" className={inp} type="number" min="0" placeholder="0" value={precioVenta} onChange={e => setPrecioVenta(e.target.value)} />
          </div>
        </div>
        <p className="font-mono text-xs uppercase tracking-widest" style={{ color: "var(--color-cyan)" }}>// actualización por UI</p>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="irpf-fraccionamiento-5" className={lbl}>UI a la fecha de adquisición ($)</label>
            <input id="irpf-fraccionamiento-5" className={inp} type="number" min="0" step="any" value={uiAdquisicion} onChange={e => setUiAdquisicion(e.target.value)} />
          </div>
          <div>
            <label htmlFor="irpf-fraccionamiento-6" className={lbl}>UI a la fecha de venta ($)</label>
            <input id="irpf-fraccionamiento-6" className={inp} type="number" min="0" step="any" value={uiVenta} onChange={e => setUiVenta(e.target.value)} />
            <UsarUi fecha={hoy} usar={setUiVenta} />
          </div>
        </div>
      </div>

      <div className="rounded border border-line bg-surface p-4 space-y-1">
        <p className="font-mono text-xs uppercase tracking-widest mb-3" style={{ color: "var(--color-cyan)" }}>// resultado</p>
        {!r ? (
          <p className="font-mono text-xs text-ink-muted">Completá costos y superficies.</p>
        ) : (
          <>
            {[
              ["Fracción vendida", `${fmtN(r.fraccion * 100, 2)}%`],
              ["Costo asignado a la fracción", fmt(r.costoFraccion)],
              ...(r.factorUI && r.costoActualizado ? [
                ["Factor UI", fmtN(r.factorUI, 4)],
                ["Costo actualizado por UI", fmt(r.costoActualizado)],
              ] : []),
            ].map(([l, v]) => (
              <div key={l as string} className="flex justify-between items-baseline py-1.5 border-b border-line">
                <span className="font-mono text-xs text-ink-muted">{l as string}</span>
                <span className="font-mono text-sm text-ink">{v as string}</span>
              </div>
            ))}
            {r.faltaUi && <p role="status" className="font-mono text-xs text-ink mt-3">Completá los dos valores de la UI para ver la renta y el IRPF. Se publican en bcu.gub.uy.</p>}
            {r.baseIRPF != null && (
              <div className="mt-3 space-y-2">
                <div className="flex justify-between items-baseline py-2 rounded px-3" style={{ background: "rgba(var(--cyan-c),0.05)", border: "1px solid rgba(var(--cyan-c),0.2)" }}>
                  <span className="font-mono text-xs" style={{ color: "var(--color-cyan)" }}>Base imponible IRPF (renta neta)</span>
                  <span className="font-mono text-lg font-bold" style={{ color: "var(--color-cyan)" }}>{fmt(r.baseIRPF)}</span>
                </div>
                {r.irpf != null && (
                  <div className="flex justify-between items-baseline py-2 rounded px-3" style={{ background: "rgba(var(--accent-c),0.05)", border: "1px solid rgba(var(--accent-c),0.2)" }}>
                    <span className="font-mono text-xs" style={{ color: "var(--color-accent)" }}>IRPF Cat. I estimado (12%)</span>
                    <span className="font-mono text-lg font-bold" style={{ color: "var(--color-accent)" }}>{fmt(r.irpf)}</span>
                  </div>
                )}
              </div>
            )}
          </>
        )}
      </div>

      <p className="nota-calc">
        Título 7 T.O. y Decreto 148/007. Prorrateo por superficie es el criterio más común; verificar si aplica otro criterio (valor catastral relativo). La tasa del 12% es para personas físicas. Verificar con contador.
      </p>
    </div>
  );
}
