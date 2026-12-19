"use client";
import { useState, useMemo } from "react";
import Link from "next/link";
import { fmt, fmtN } from "@/lib/calc";

const inp = "w-full rounded border border-line bg-paper px-3 py-2 font-mono text-sm text-ink focus:outline-none focus:border-accent focus:shadow-[0_0_0_1px_rgba(var(--accent-c),0.2)] transition-all";
const lbl = "block font-mono text-xs uppercase tracking-wide text-ink-muted mb-1";

// Tabla orientativa (no verificada en fuente oficial): porcentaje del valor total asignado al usufructo según edad del usufructuario
function pctUsufructo(edad: number): number {
  if (edad <= 20) return 0.90;
  if (edad <= 30) return 0.80;
  if (edad <= 40) return 0.70;
  if (edad <= 50) return 0.60;
  if (edad <= 60) return 0.50;
  if (edad <= 70) return 0.40;
  if (edad <= 80) return 0.30;
  return 0.20;
}

export default function UsufructoPage() {
  const [tipo, setTipo] = useState<"vitalicio" | "temporal">("vitalicio");
  const [valor, setValor] = useState("");
  const [edad, setEdad] = useState("");
  const [anos, setAnos] = useState("");

  const r = useMemo(() => {
    const v = parseFloat(valor);
    if (!v || v <= 0) return null;

    let pct: number;
    if (tipo === "vitalicio") {
      const e = parseInt(edad);
      if (!e || e < 1 || e > 120) return null;
      pct = pctUsufructo(e);
    } else {
      const n = parseInt(anos);
      if (!n || n < 1) return null;
      pct = Math.min(n / 90, 0.90);
    }

    const usufructo = v * pct;
    const nuda = v - usufructo;
    const uso = usufructo * 0.60;

    return { pct, usufructo, nuda, uso };
  }, [tipo, valor, edad, anos]);

  return (
    <div className="mx-auto max-w-reading space-y-6">
      <div className="relative pl-4 border-l-2 border-accent">
        <Link href="/calcular" className="font-mono text-xs text-ink-muted hover:text-accent transition-colors">← calculadoras</Link>
        <h1 className="font-mono text-2xl font-bold mt-1" style={{ color: "var(--color-accent)", textShadow: "0 0 12px rgba(var(--accent-c),0.4)" }}>
          Usufructo / Nuda propiedad
        </h1>
        <p className="font-mono text-xs text-ink-muted mt-0.5">Tabla fiscal uruguaya — art. 500 CC y DGI/ITP</p>
      </div>

      <div className="rounded border border-line bg-surface p-4 space-y-4">
        <p className="font-mono text-xs uppercase tracking-widest" style={{ color: "var(--color-cyan)" }}>// parámetros</p>

        <div>
          <label className={lbl}>Tipo de usufructo</label>
          <div className="flex gap-3">
            {(["vitalicio", "temporal"] as const).map(t => (
              <button key={t} onClick={() => setTipo(t)}
                className={`px-4 py-2 rounded border font-mono text-xs uppercase tracking-wide transition-all ${tipo === t ? "border-accent text-accent bg-accent/5" : "border-line text-ink-muted hover:border-accent/50"}`}>
                {t}
              </button>
            ))}
          </div>
        </div>

        <div>
          <label htmlFor="usufructo-1" className={lbl}>Valor total del bien ($)</label>
          <input id="usufructo-1" className={inp} type="number" min="0" placeholder="0" value={valor} onChange={e => setValor(e.target.value)} />
        </div>

        {tipo === "vitalicio" ? (
          <div>
            <label htmlFor="usufructo-2" className={lbl}>Edad del usufructuario (años)</label>
            <input id="usufructo-2" className={inp} type="number" min="1" max="120" placeholder="45" value={edad} onChange={e => setEdad(e.target.value)} />
          </div>
        ) : (
          <div>
            <label htmlFor="usufructo-3" className={lbl}>Duración del usufructo (años)</label>
            <input id="usufructo-3" className={inp} type="number" min="1" placeholder="10" value={anos} onChange={e => setAnos(e.target.value)} />
          </div>
        )}
      </div>

      <div className="rounded border border-line bg-surface p-4 space-y-1">
        <p className="font-mono text-xs uppercase tracking-widest mb-3" style={{ color: "var(--color-cyan)" }}>// valuación</p>
        {!r ? (
          <p className="font-mono text-xs text-ink-muted">Completá los datos para calcular.</p>
        ) : (
          <>
            <div className="flex justify-between items-baseline py-1.5 border-b border-line">
              <span className="font-mono text-xs text-ink-muted">Porcentaje usufructo</span>
              <span className="font-mono text-sm text-ink">{fmtN(r.pct * 100, 0)}%</span>
            </div>
            <div className="mt-3 space-y-2">
              <div className="flex justify-between items-baseline py-2 rounded px-3" style={{ background: "rgba(var(--accent-c),0.05)", border: "1px solid rgba(var(--accent-c),0.2)" }}>
                <span className="font-mono text-xs" style={{ color: "var(--color-accent)" }}>Valor del usufructo</span>
                <span className="font-mono text-lg font-bold" style={{ color: "var(--color-accent)" }}>{fmt(r.usufructo)}</span>
              </div>
              <div className="flex justify-between items-baseline py-2 rounded px-3" style={{ background: "rgba(var(--cyan-c),0.05)", border: "1px solid rgba(var(--cyan-c),0.2)" }}>
                <span className="font-mono text-xs" style={{ color: "var(--color-cyan)" }}>Nuda propiedad</span>
                <span className="font-mono text-lg font-bold" style={{ color: "var(--color-cyan)" }}>{fmt(r.nuda)}</span>
              </div>
              <div className="flex justify-between items-baseline py-2 rounded px-3 border border-line">
                <span className="font-mono text-xs text-ink-muted">Uso y habitación (60% usufructo)</span>
                <span className="font-mono text-sm font-semibold text-ink">{fmt(r.uso)}</span>
              </div>
            </div>
          </>
        )}
      </div>

      <p className="font-mono text-xs text-ink-muted border-l border-line pl-3">
        Tabla orientativa NO verificada en fuente oficial. Para el ITP, el valor de la nuda propiedad, el usufructo y el uso y habitación se calcula con las normas del Impuesto al Patrimonio (Título 19 art. 5 T.O. 2023), cuya tabla por edad está en la reglamentación; contrastar estos porcentajes con ella antes de usarlos.
      </p>
    </div>
  );
}
