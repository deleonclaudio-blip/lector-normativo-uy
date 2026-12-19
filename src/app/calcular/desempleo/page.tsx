"use client";
import { useState, useMemo } from "react";
import Link from "next/link";
import { fmt } from "@/lib/calc";

const inp = "w-full rounded border border-line bg-paper px-3 py-2 font-mono text-sm text-ink focus:outline-none focus:border-accent focus:shadow-[0_0_0_1px_rgba(var(--accent-c),0.2)] transition-all";
const lbl = "block font-mono text-xs uppercase tracking-wide text-ink-muted mb-1";

export default function DesempleoPage() {
  const [s1, setS1] = useState("");
  const [s2, setS2] = useState("");
  const [s3, setS3] = useState("");
  const [s4, setS4] = useState("");
  const [s5, setS5] = useState("");
  const [s6, setS6] = useState("");
  const [bpc, setBpc] = useState("6864");
  const [smn, setSmn] = useState("25383");

  const r = useMemo(() => {
    const vals = [s1, s2, s3, s4, s5, s6].map(v => parseFloat(v) || 0);
    const ingresados = vals.filter(v => v > 0);
    if (ingresados.length === 0) return null;

    const bpcN = parseFloat(bpc) || 6864;
    const smnN = parseFloat(smn) || 25383;
    const tope = 6 * bpcN;

    const promedio = vals.reduce((a, b) => a + b, 0) / 6;
    const base = Math.min(promedio, tope);

    const mes1a3 = Math.max(base * 0.50, smnN);
    const mes4a6 = Math.max(base * 0.40, smnN);

    return { promedio, base, tope, mes1a3, mes4a6, smnN };
  }, [s1, s2, s3, s4, s5, s6, bpc, smn]);

  const salInputs = [
    ["Mes 1 (más reciente)", s1, setS1],
    ["Mes 2", s2, setS2],
    ["Mes 3", s3, setS3],
    ["Mes 4", s4, setS4],
    ["Mes 5", s5, setS5],
    ["Mes 6", s6, setS6],
  ] as [string, string, (v: string) => void][];

  return (
    <div className="mx-auto max-w-reading space-y-6">
      <div className="relative pl-4 border-l-2 border-accent">
        <Link href="/calcular" className="font-mono text-xs text-ink-muted hover:text-accent transition-colors">← calculadoras</Link>
        <h1 className="font-mono text-2xl font-bold mt-1" style={{ color: "var(--color-accent)", textShadow: "0 0 12px rgba(var(--accent-c),0.4)" }}>
          Subsidio por desempleo
        </h1>
        <p className="font-mono text-xs text-ink-muted mt-0.5">BPS Ley 15.180 — 50% promedio últimos 6 meses (tope 6 BPC)</p>
      </div>

      <div className="rounded border border-line bg-surface p-4 space-y-4">
        <p className="font-mono text-xs uppercase tracking-widest" style={{ color: "var(--color-cyan)" }}>// salarios nominales</p>
        <div className="grid gap-3 sm:grid-cols-2">
          {salInputs.map(([label, val, setter]) => (
            <div key={label}>
              <label htmlFor="desempleo-1" className={lbl}>{label} ($)</label>
              <input id="desempleo-1" className={inp} type="number" min="0" placeholder="0" value={val} onChange={e => setter(e.target.value)} />
            </div>
          ))}
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="desempleo-2" className={lbl}>BPC vigente ($)</label>
            <input id="desempleo-2" className={inp} type="number" min="0" value={bpc} onChange={e => setBpc(e.target.value)} />
          </div>
          <div>
            <label htmlFor="desempleo-3" className={lbl}>Salario mínimo nacional ($)</label>
            <input id="desempleo-3" className={inp} type="number" min="0" value={smn} onChange={e => setSmn(e.target.value)} />
          </div>
        </div>
      </div>

      <div className="rounded border border-line bg-surface p-4 space-y-1">
        <p className="font-mono text-xs uppercase tracking-widest mb-3" style={{ color: "var(--color-cyan)" }}>// subsidio estimado</p>
        {!r ? (
          <p className="font-mono text-xs text-ink-muted">Ingresá al menos un salario.</p>
        ) : (
          <>
            {[
              ["Promedio 6 meses", fmt(r.promedio)],
              ["Tope (6 BPC)", fmt(r.tope)],
              ["Base de cálculo", fmt(r.base)],
            ].map(([l, v]) => (
              <div key={l} className="flex justify-between items-baseline py-1.5 border-b border-line">
                <span className="font-mono text-xs text-ink-muted">{l}</span>
                <span className="font-mono text-sm text-ink">{v}</span>
              </div>
            ))}
            <div className="mt-3 space-y-2">
              <div className="flex justify-between items-baseline py-2 rounded px-3" style={{ background: "rgba(var(--accent-c),0.05)", border: "1px solid rgba(var(--accent-c),0.2)" }}>
                <span className="font-mono text-xs" style={{ color: "var(--color-accent)" }}>Meses 1–3 (50%)</span>
                <span className="font-mono text-lg font-bold" style={{ color: "var(--color-accent)" }}>{fmt(r.mes1a3)}</span>
              </div>
              <div className="flex justify-between items-baseline py-2 rounded px-3" style={{ background: "rgba(var(--cyan-c),0.05)", border: "1px solid rgba(var(--cyan-c),0.2)" }}>
                <span className="font-mono text-xs" style={{ color: "var(--color-cyan)" }}>Meses 4–6 (40%)</span>
                <span className="font-mono text-lg font-bold" style={{ color: "var(--color-cyan)" }}>{fmt(r.mes4a6)}</span>
              </div>
            </div>
          </>
        )}
      </div>
      <p className="font-mono text-xs text-ink-muted border-l border-line pl-3">
        Ley 15.180. Mínimo: SMN. Duración estándar: 6 meses. Verificar condiciones de acceso y topes actualizados en bps.gub.uy.
      </p>
    </div>
  );
}
