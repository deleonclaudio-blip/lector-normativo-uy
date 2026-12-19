"use client";
import { useState, useMemo } from "react";
import Link from "next/link";
import { fmt } from "@/lib/calc";

const inp = "w-full rounded border border-line bg-paper px-3 py-2 font-mono text-sm text-ink focus:outline-none focus:border-accent focus:shadow-[0_0_0_1px_rgba(var(--accent-c),0.2)] transition-all";
const lbl = "block font-mono text-xs uppercase tracking-wide text-ink-muted mb-1";

export default function GanancialePage() {
  const [activosComunes, setActivosComunes] = useState("");
  const [deudas, setDeudas] = useState("");
  const [bienPropioA, setBienPropioA] = useState("");
  const [bienPropioB, setBienPropioB] = useState("");

  const r = useMemo(() => {
    const A = parseFloat(activosComunes) || 0;
    const D = parseFloat(deudas) || 0;
    const bpA = parseFloat(bienPropioA) || 0;
    const bpB = parseFloat(bienPropioB) || 0;

    if (!A) return null;

    const activoNeto = A - D;
    const gananciales = Math.max(0, activoNeto);
    const cuota = gananciales / 2;

    return { A, D, bpA, bpB, activoNeto, gananciales, cuota };
  }, [activosComunes, deudas, bienPropioA, bienPropioB]);

  return (
    <div className="mx-auto max-w-reading space-y-6">
      <div className="relative pl-4 border-l-2 border-accent">
        <Link href="/calcular" className="font-mono text-xs text-ink-muted hover:text-accent transition-colors">← calculadoras</Link>
        <h1 className="font-mono text-2xl font-bold mt-1" style={{ color: "var(--color-accent)", textShadow: "0 0 12px rgba(var(--accent-c),0.4)" }}>
          Liquidación de gananciales
        </h1>
        <p className="font-mono text-xs text-ink-muted mt-0.5">Sociedad conyugal — Código Civil arts. 1938 y ss.</p>
      </div>

      <div className="rounded border border-line bg-surface p-4 space-y-4">
        <p className="font-mono text-xs uppercase tracking-widest" style={{ color: "var(--color-cyan)" }}>// masa ganancial</p>
        <div>
          <label htmlFor="gananciales-1" className={lbl}>Activos gananciales (adquiridos durante el matrimonio) ($)</label>
          <input id="gananciales-1" className={inp} type="number" min="0" placeholder="0" value={activosComunes} onChange={e => setActivosComunes(e.target.value)} />
        </div>
        <div>
          <label htmlFor="gananciales-2" className={lbl}>Deudas y cargas gananciales ($)</label>
          <input id="gananciales-2" className={inp} type="number" min="0" placeholder="0" value={deudas} onChange={e => setDeudas(e.target.value)} />
        </div>
      </div>

      <div className="rounded border border-line bg-surface p-4 space-y-4">
        <p className="font-mono text-xs uppercase tracking-widest" style={{ color: "var(--color-cyan)" }}>// bienes propios (excluidos de la masa)</p>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="gananciales-3" className={lbl}>Bienes propios del cónyuge A ($)</label>
            <input id="gananciales-3" className={inp} type="number" min="0" placeholder="0" value={bienPropioA} onChange={e => setBienPropioA(e.target.value)} />
          </div>
          <div>
            <label htmlFor="gananciales-4" className={lbl}>Bienes propios del cónyuge B ($)</label>
            <input id="gananciales-4" className={inp} type="number" min="0" placeholder="0" value={bienPropioB} onChange={e => setBienPropioB(e.target.value)} />
          </div>
        </div>
        <p className="font-mono text-xs text-ink-muted">Bienes propios: preexistentes al matrimonio, recibidos por herencia o donación durante el matrimonio.</p>
      </div>

      <div className="rounded border border-line bg-surface p-4 space-y-1">
        <p className="font-mono text-xs uppercase tracking-widest mb-3" style={{ color: "var(--color-cyan)" }}>// liquidación</p>
        {!r ? (
          <p className="font-mono text-xs text-ink-muted">Ingresá los activos gananciales.</p>
        ) : (
          <>
            {[
              ["Activos gananciales", fmt(r.A)],
              ["Deudas gananciales", r.D ? `(${fmt(r.D)})` : "$0"],
              ["Masa ganancial neta", fmt(r.gananciales)],
            ].map(([l, v]) => (
              <div key={l} className="flex justify-between items-baseline py-1.5 border-b border-line last:border-0">
                <span className="font-mono text-xs text-ink-muted">{l}</span>
                <span className="font-mono text-sm text-ink">{v}</span>
              </div>
            ))}
            <div className="mt-4 grid grid-cols-2 gap-3">
              {[
                { label: "Cuota cónyuge A", val: r.cuota + r.bpA, ganancial: r.cuota, propio: r.bpA },
                { label: "Cuota cónyuge B", val: r.cuota + r.bpB, ganancial: r.cuota, propio: r.bpB },
              ].map(({ label, val, ganancial, propio }) => (
                <div key={label} className="rounded p-4" style={{ background: "rgba(var(--accent-c),0.05)", border: "1px solid rgba(var(--accent-c),0.2)" }}>
                  <p className="font-mono text-xs mb-1" style={{ color: "var(--color-accent)" }}>{label}</p>
                  <p className="font-mono text-xl font-bold" style={{ color: "var(--color-accent)" }}>{fmt(val)}</p>
                  <p className="font-mono text-xs text-ink-muted mt-1">
                    Gananciales: {fmt(ganancial)}
                    {propio > 0 ? ` + propios: ${fmt(propio)}` : ""}
                  </p>
                </div>
              ))}
            </div>
          </>
        )}
      </div>
      <p className="font-mono text-xs text-ink-muted border-l border-line pl-3">
        Código Civil, sociedad legal de bienes (arts. 1938 y ss.; gananciales, art. 1955). Aplica al régimen legal supletorio; la separación de bienes requiere capitulaciones o separación judicial.
      </p>
    </div>
  );
}
