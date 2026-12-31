import { fmt } from "@/lib/calc";
import { anteriorALaUI, AVISO_ANTERIOR_UI, AVISO_RURAL, dmy, fechasUI, irpfInmueble, motivoSinCalculo, motivoSinFicto, type DatosIrpfInmueble } from "@/lib/irpfInmueble";

const aviso = "font-mono text-xs text-ink border-l-2 border-accent pl-3 py-1";

/** Resultado del IRPF por venta de inmueble. */
export function ResultadoIrpf({ s }: { s: DatosIrpfInmueble }) {
  const r = irpfInmueble(s);
  const motivo = motivoSinCalculo(s);
  const sinUI = s.criterio === "real" && anteriorALaUI(s);
  const ui = fechasUI(s);
  return (
    <div className="rounded border border-line bg-surface p-4 space-y-1">
      <p className="font-mono text-xs uppercase tracking-widest mb-3" style={{ color: "var(--color-cyan)" }}>// IRPF estimado</p>
      {!r ? (
        <p className="font-mono text-xs text-ink-muted">{motivo ?? "Completá los datos para ver el cálculo."}</p>
      ) : r.exonerado ? (
        <>
          <p className="font-mono text-sm" style={{ color: "var(--color-accent)" }}>Exonerado por vivienda permanente — IRPF: {fmt(0)}</p>
          {Number(s.porcentaje) < 100 && <p className={aviso}>Vale solo para el {s.porcentaje}% de quien pide la devolución: las demás partes se evalúan por separado.</p>}
          <p className="font-mono text-xs text-ink border-l-2 border-accent pl-3 py-1">
            Se tramita como devolución ante la DGI: la retención se hace igual al vender y después se pide el crédito (T.O. 2023, Título 7, art. 38 lit. L).
          </p>
        </>
      ) : (
        <>
          {[
            [r.usaCatastro ? "Valor de venta considerado (valor real de Catastro)" : "Valor de venta considerado (precio)", fmt(r.valorVenta)],
            ...(s.criterio === "ficto" ? [
              ["Renta ficta (15%)", fmt(r.baseFicto)],
              ["Tasa IRPF (12%)", fmt(r.impFicto)],
            ] : [
              ...(sinUI ? [["Costo ya actualizado, según se ingresó", fmt(r.costoActualizado)]] : [
                [`UI de la compra: ${dmy(ui.compra!)}`, s.uiAdquisicion],
                [`UI de la venta: ${dmy(ui.venta!)}`, s.uiActual],
                ["Costo actualizado por UI", fmt(r.costoActualizado)],
              ]),
              ["ITP a cargo del vendedor (se resta)", fmt(r.itp)],
              ["Ganancia real", fmt(r.gananciaReal)],
              ["Tasa IRPF (12%)", fmt(r.impReal)],
            ]),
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
          {r.usaCatastro && <p className={aviso}>El precio es menor que el valor real de Catastro: se calcula sobre este último (art. 29).</p>}
          {r.faltaCatastro && <p className={aviso}>Falta el valor real de Catastro: no se comprobó que el precio no sea inferior a ese mínimo (art. 29).</p>}
          {s.criterio === "real" && r.faltaItp && <p className={aviso}>Falta el ITP a cargo del vendedor: no se restó (art. 29).</p>}
          {r.pendientes.length > 0 && (
            <div className="font-mono text-xs text-ink border-l-2 border-accent pl-3 py-1 space-y-1">
              <p>No se aplica la exoneración de vivienda permanente:</p>
              {r.pendientes.map(p => <p key={p}>{p}</p>)}
            </div>
          )}
        </>
      )}
      {sinUI && <p className={aviso}>{AVISO_ANTERIOR_UI}</p>}
      {motivoSinFicto(s) === AVISO_RURAL && (
        <p className={aviso}>
          {motivo !== AVISO_RURAL && <>{AVISO_RURAL} </>}
          <a className="underline" href="https://www.gub.uy/direccion-general-impositiva/tematica/irpf" target="_blank" rel="noreferrer">Página de IRPF de la DGI</a>
        </p>
      )}
      {s.heredadoODonado && (
        <p className={aviso}>Inmueble heredado, donado o adquirido sin precio: la fecha y el valor de adquisición requieren verificación antes de usar este resultado (T.O. 2023, Título 7, arts. 29 y 36).</p>
      )}
    </div>
  );
}
