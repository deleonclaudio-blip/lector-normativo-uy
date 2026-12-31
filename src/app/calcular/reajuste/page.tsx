"use client";
import { useState, useMemo, useEffect } from "react";
import Link from "next/link";
import { DetalleIpc, FuenteIpc } from "@/components/DetalleIpc";
import { fmt, fmtN, hoyLocal, pos } from "@/lib/calc";
import { factorIpc, IPC, nombreMes } from "@/lib/ipc";

const inp = "w-full rounded border border-line bg-paper px-3 py-2 font-mono text-sm text-ink focus:outline-none focus:border-accent focus:shadow-[0_0_0_1px_rgba(var(--accent-c),0.2)] transition-all";
const lbl = "block font-mono text-xs uppercase tracking-wide text-ink-muted mb-1";

export default function ReajustePage() {
  const [modo, setModo] = useState<"ipc" | "ui">("ipc");
  const [monto, setMonto] = useState("");
  const [nacimiento, setNacimiento] = useState("");
  const [pago, setPago] = useState("");
  // la fecha de hoy se pone en el navegador: la página se genera de antemano
  useEffect(() => { const h = hoyLocal(); setPago(v => v || h); }, []);
  const [uiOrig, setUiOrig] = useState("");
  const [uiActual, setUiActual] = useState(""); // cambia todos los días: no se precarga

  const r = useMemo(() => {
    const M = pos(monto) || 0;
    if (!M) return null;
    if (modo === "ipc") {
      const ipc = factorIpc(nacimiento, pago);
      return ipc && { reajustado: M * ipc.factor, factor: ipc.factor, variacion: (ipc.factor - 1) * 100, ipc };
    } else {
      const uo = pos(uiOrig);
      const ua = pos(uiActual);
      if (!uo || !ua) return null;
      const factor = ua / uo;
      return { reajustado: M * factor, variacion: (factor - 1) * 100, factor, ipc: null };
    }
  }, [modo, monto, nacimiento, pago, uiOrig, uiActual]);

  return (
    <div className="mx-auto max-w-reading space-y-6">
      <div className="relative pl-4 border-l-2 border-accent">
        <Link href="/calcular" className="font-mono text-xs text-ink-muted hover:text-accent transition-colors">← calculadoras</Link>
        <h1 className="font-mono text-2xl font-bold mt-1" style={{ color: "var(--color-accent)", textShadow: "0 0 12px rgba(var(--accent-c),0.4)" }}>
          Reajuste histórico
        </h1>
        <p className="font-mono text-xs text-ink-muted mt-0.5">Actualización de montos por IPC o por UI</p>
      </div>

      <div className="rounded border border-line bg-surface p-4 space-y-4">
        <p className="font-mono text-xs uppercase tracking-widest" style={{ color: "var(--color-cyan)" }}>// datos</p>

        <div>
          <label className={lbl}>Criterio de reajuste</label>
          <div className="flex gap-3">
            {(["ipc", "ui"] as const).map(m => (
              <button
                key={m}
                onClick={() => setModo(m)}
                className="flex-1 rounded border py-2 font-mono text-sm transition-all"
                style={{
                  borderColor: modo === m ? "var(--color-accent)" : "var(--color-line, #333)",
                  color: modo === m ? "var(--color-accent)" : "var(--color-ink-muted)",
                  background: modo === m ? "rgba(var(--accent-c),0.05)" : "transparent",
                }}
              >
                {m === "ipc" ? "Por IPC (D.L. 14.500)" : "Por UI"}
              </button>
            ))}
          </div>
        </div>

        <div>
          <label htmlFor="reajuste-1" className={lbl}>Monto original ($)</label>
          <input id="reajuste-1" className={inp} type="number" min="0" placeholder="0" value={monto} onChange={e => setMonto(e.target.value)} />
        </div>

        {modo === "ipc" ? (
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="reajuste-2" className={lbl}>Nacimiento o exigibilidad</label>
              <input id="reajuste-2" className={inp} type="date" min={`${IPC.primerMes}-01`} value={nacimiento} onChange={e => setNacimiento(e.target.value)} />
              <p className="font-mono text-xs text-ink-muted mt-1">La exigibilidad, si es una obligación convencional sujeta a plazo o condición (art. 1).</p>
            </div>
            <div>
              <label htmlFor="reajuste-3" className={lbl}>Fecha de pago</label>
              <input id="reajuste-3" className={inp} type="date" value={pago} onChange={e => setPago(e.target.value)} />
              <p className="font-mono text-xs text-ink-muted mt-1">Se usa el índice del mes anterior. Último disponible: {nombreMes(IPC.ultimoMes)}.</p>
            </div>
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="reajuste-4" className={lbl}>UI a la fecha original ($)</label>
              <input id="reajuste-4" className={inp} type="number" min="0" step="any" value={uiOrig} onChange={e => setUiOrig(e.target.value)} />
            </div>
            <div>
              <label htmlFor="reajuste-5" className={lbl}>UI actual ($)</label>
              <input id="reajuste-5" className={inp} type="number" min="0" step="any" value={uiActual} onChange={e => setUiActual(e.target.value)} />
            </div>
          </div>
        )}
      </div>

      <div className="rounded border border-line bg-surface p-4 space-y-1">
        <p className="font-mono text-xs uppercase tracking-widest mb-3" style={{ color: "var(--color-cyan)" }}>// resultado</p>
        {!r ? (
          <p className="font-mono text-xs text-ink-muted">{modo === "ui" ? "Completá el monto y los dos valores de la UI para ver el reajuste." : "Completá los datos para ver el reajuste."}</p>
        ) : (
          <>
            {[
              ["Monto original", fmt(pos(monto) || 0)],
              ...(r.ipc ? [] : [
                ["Factor de reajuste", `×${fmtN(r.factor, 4)}`],
                ["Variación", `${fmtN(r.variacion, 2)}%`],
              ]),
            ].map(([l, v]) => (
              <div key={l} className="flex justify-between items-baseline py-1.5 border-b border-line last:border-0">
                <span className="font-mono text-xs text-ink-muted">{l}</span>
                <span className="font-mono text-sm text-ink">{v}</span>
              </div>
            ))}
            {r.ipc && <DetalleIpc a={r.ipc} />}
            <div className="flex justify-between items-baseline py-2 mt-1 border-t-2 border-accent">
              <span className="font-mono text-xs uppercase tracking-widest font-bold" style={{ color: "var(--color-accent)" }}>Monto reajustado</span>
              <span className="font-mono text-xl font-bold" style={{ color: "var(--color-accent)", textShadow: "0 0 10px rgba(var(--accent-c),0.3)" }}>{fmt(r.reajustado)}</span>
            </div>
          </>
        )}
      </div>
      <p className="nota-calc">
        {modo === "ipc" ? (
          <>
            Decreto-Ley 14.500 art. 2: se compara el IPC del mes de nacimiento o exigibilidad con el del mes anterior a la extinción de la obligación; si todavía no se publicó, con el último publicado. No incluye intereses. No se aplica si las partes pactaron otro índice o la ley fija un régimen especial (art. 3). <FuenteIpc />
          </>
        ) : (
          <>El reajuste por UI no es el del Decreto-Ley 14.500: corresponde si se pactó o lo dispone una norma. Valores de la UI: bcu.gub.uy/estadisticas/series-estadisticas</>
        )}
      </p>
    </div>
  );
}
