"use client";
import { useState, useMemo } from "react";
import Link from "next/link";
import { fmt, fmtN } from "@/lib/calc";

const inp = "w-full rounded border border-line bg-paper px-3 py-2 font-mono text-sm text-ink focus:outline-none focus:border-accent focus:shadow-[0_0_0_1px_rgba(var(--accent-c),0.2)] transition-all";
const lbl = "block font-mono text-xs uppercase tracking-wide text-ink-muted mb-1";

// IPC anual de referencia (INE) — verificar valores en ine.gub.uy
const IPC_REF = [
  { label: "2019 (8,79%)", value: "8.79" },
  { label: "2020 (9,41%)", value: "9.41" },
  { label: "2021 (7,96%)", value: "7.96" },
  { label: "2022 (9,13%)", value: "9.13" },
  { label: "2023 (5,11%)", value: "5.11" },
  { label: "2024 (5,66%)", value: "5.66" },
  { label: "Ingresar variación manual", value: "" },
];

export default function ReajustePage() {
  const [modo, setModo] = useState<"ipc" | "ui">("ipc");
  const [monto, setMonto] = useState("");
  const [variacion, setVariacion] = useState("");
  const [uiOrig, setUiOrig] = useState("");
  const [uiActual, setUiActual] = useState("6.30"); // UI diciembre 2024 aprox.
  const [presetIpc, setPresetIpc] = useState("");

  function handlePreset(v: string) {
    setPresetIpc(v);
    if (v) setVariacion(v);
  }

  const r = useMemo(() => {
    const M = parseFloat(monto) || 0;
    if (!M) return null;
    if (modo === "ipc") {
      const pct = parseFloat(variacion);
      if (isNaN(pct)) return null;
      const factor = 1 + pct / 100;
      return { reajustado: M * factor, variacion: pct, factor };
    } else {
      const uo = parseFloat(uiOrig);
      const ua = parseFloat(uiActual);
      if (!uo || !ua) return null;
      const factor = ua / uo;
      return { reajustado: M * factor, variacion: (factor - 1) * 100, factor };
    }
  }, [modo, monto, variacion, uiOrig, uiActual]);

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
                {m === "ipc" ? "Por IPC" : "Por UI"}
              </button>
            ))}
          </div>
        </div>

        <div>
          <label htmlFor="reajuste-1" className={lbl}>Monto original ($)</label>
          <input id="reajuste-1" className={inp} type="number" min="0" placeholder="0" value={monto} onChange={e => setMonto(e.target.value)} />
        </div>

        {modo === "ipc" ? (
          <>
            <div>
              <label htmlFor="reajuste-2" className={lbl}>IPC acumulado de referencia</label>
              <select id="reajuste-2" className={inp} value={presetIpc} onChange={e => handlePreset(e.target.value)}>
                <option value="">— elegir año o ingresar manual —</option>
                {IPC_REF.map(r => <option key={r.label} value={r.value}>{r.label}</option>)}
              </select>
            </div>
            <div>
              <label htmlFor="reajuste-3" className={lbl}>Variación IPC acumulada (%)</label>
              <input id="reajuste-3" className={inp} type="number" step="0.01" placeholder="0.00" value={variacion} onChange={e => { setPresetIpc(""); setVariacion(e.target.value); }} />
            </div>
          </>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="reajuste-4" className={lbl}>UI a la fecha original ($)</label>
              <input id="reajuste-4" className={inp} type="number" step="0.01" placeholder="0.00" value={uiOrig} onChange={e => setUiOrig(e.target.value)} />
            </div>
            <div>
              <label htmlFor="reajuste-5" className={lbl}>UI actual ($)</label>
              <input id="reajuste-5" className={inp} type="number" step="0.01" placeholder="6.30" value={uiActual} onChange={e => setUiActual(e.target.value)} />
            </div>
          </div>
        )}
      </div>

      <div className="rounded border border-line bg-surface p-4 space-y-1">
        <p className="font-mono text-xs uppercase tracking-widest mb-3" style={{ color: "var(--color-cyan)" }}>// resultado</p>
        {!r ? (
          <p className="font-mono text-xs text-ink-muted">Completá los datos para ver el reajuste.</p>
        ) : (
          <>
            {[
              ["Monto original", fmt(parseFloat(monto) || 0)],
              ["Factor de reajuste", `×${fmtN(r.factor, 4)}`],
              ["Variación", `+${fmtN(r.variacion, 2)}%`],
            ].map(([l, v]) => (
              <div key={l} className="flex justify-between items-baseline py-1.5 border-b border-line last:border-0">
                <span className="font-mono text-xs text-ink-muted">{l}</span>
                <span className="font-mono text-sm text-ink">{v}</span>
              </div>
            ))}
            <div className="flex justify-between items-baseline py-2 mt-1 border-t-2 border-accent">
              <span className="font-mono text-xs uppercase tracking-widest font-bold" style={{ color: "var(--color-accent)" }}>Monto reajustado</span>
              <span className="font-mono text-xl font-bold" style={{ color: "var(--color-accent)", textShadow: "0 0 10px rgba(var(--accent-c),0.3)" }}>{fmt(r.reajustado)}</span>
            </div>
          </>
        )}
      </div>
      <p className="font-mono text-xs text-ink-muted border-l border-line pl-3">
        IPC: obtener variación acumulada en ine.gub.uy · Valores UI: bcu.gub.uy/estadisticas/series-estadisticas
      </p>
    </div>
  );
}
