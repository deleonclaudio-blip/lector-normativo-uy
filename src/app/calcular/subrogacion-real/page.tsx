"use client";
import { useState, useMemo } from "react";
import Link from "next/link";
import { fmt, fmtN, pos } from "@/lib/calc";

const inp = "w-full rounded border border-line bg-paper px-3 py-2 font-mono text-sm text-ink focus:outline-none focus:border-accent focus:shadow-[0_0_0_1px_rgba(var(--accent-c),0.2)] transition-all";
const lbl = "block font-mono text-xs uppercase tracking-wide text-ink-muted mb-1";

export default function SubrogacionRealPage() {
  const [valorActual, setValorActual] = useState("");
  const [precioCompra, setPrecioCompra] = useState("");
  const [aportePropioA, setAportePropioA] = useState("");
  const [aportePropioB, setAportePropioB] = useState("");

  const r = useMemo(() => {
    const va = pos(valorActual);
    const pc = pos(precioCompra);
    const apA = pos(aportePropioA) || 0;
    const apB = pos(aportePropioB) || 0;
    if (!va || va <= 0 || !pc || pc <= 0) return null;
    if (apA + apB > pc) return { excede: true as const };

    const aporteGanancial = pc - apA - apB;
    const fracA = apA / pc;
    const fracB = apB / pc;
    const fracGanancial = Math.max(0, aporteGanancial) / pc;

    const creditoSubrogA = fracA * va;
    const creditoSubrogB = fracB * va;
    const valorGanancial = fracGanancial * va;
    const mitadGanancialCadaUno = valorGanancial / 2;

    return { excede: false as const, creditoSubrogA, creditoSubrogB, valorGanancial, mitadGanancialCadaUno, fracA, fracB, fracGanancial, aporteGanancial };
  }, [valorActual, precioCompra, aportePropioA, aportePropioB]);

  return (
    <div className="mx-auto max-w-reading space-y-6">
      <div className="relative pl-4 border-l-2 border-accent">
        <Link href="/calcular" className="font-mono text-xs text-ink-muted hover:text-accent transition-colors">← calculadoras</Link>
        <h1 className="font-mono text-2xl font-bold mt-1" style={{ color: "var(--color-accent)", textShadow: "0 0 12px rgba(var(--accent-c),0.4)" }}>
          Subrogación real — Sociedad conyugal
        </h1>
        <p className="font-mono text-xs text-ink-muted mt-0.5">Código Civil arts. 1955 y 1957 — fondos propios aplicados a la compra de un bien</p>
      </div>

      <div className="rounded border border-line bg-surface p-4 space-y-4">
        <p className="font-mono text-xs uppercase tracking-widest" style={{ color: "var(--color-cyan)" }}>// datos del bien</p>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="subrogacion-real-1" className={lbl}>Precio de compra original ($)</label>
            <input id="subrogacion-real-1" className={inp} type="number" min="0" placeholder="0" value={precioCompra} onChange={e => setPrecioCompra(e.target.value)} />
          </div>
          <div>
            <label htmlFor="subrogacion-real-2" className={lbl}>Valor actual del bien ($)</label>
            <input id="subrogacion-real-2" className={inp} type="number" min="0" placeholder="0" value={valorActual} onChange={e => setValorActual(e.target.value)} />
          </div>
        </div>
        <p className="font-mono text-xs uppercase tracking-widest" style={{ color: "var(--color-cyan)" }}>// fondos propios aportados</p>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="subrogacion-real-3" className={lbl}>Aporte propio cónyuge A ($)</label>
            <input id="subrogacion-real-3" className={inp} type="number" min="0" placeholder="0" value={aportePropioA} onChange={e => setAportePropioA(e.target.value)} />
          </div>
          <div>
            <label htmlFor="subrogacion-real-4" className={lbl}>Aporte propio cónyuge B ($)</label>
            <input id="subrogacion-real-4" className={inp} type="number" min="0" placeholder="0" value={aportePropioB} onChange={e => setAportePropioB(e.target.value)} />
          </div>
        </div>
      </div>

      <div className="rounded border border-line bg-surface p-4 space-y-1">
        <p className="font-mono text-xs uppercase tracking-widest mb-3" style={{ color: "var(--color-cyan)" }}>// liquidación de subrogación</p>
        {!r ? (
          <p className="font-mono text-xs text-ink-muted">Completá el precio de compra y el valor actual.</p>
        ) : r.excede ? (
          <p className="font-mono text-xs" style={{ color: "var(--color-accent)" }}>Los aportes propios suman más que el precio de compra: revisá los montos.</p>
        ) : (
          <>
            {[
              ["Aporte ganancial (fondos comunes)", fmt(r.aporteGanancial)],
              ["Fracción ganancial", `${fmtN(r.fracGanancial * 100, 2)}%`],
              ["Fracción propia A", `${fmtN(r.fracA * 100, 2)}%`],
              ["Fracción propia B", `${fmtN(r.fracB * 100, 2)}%`],
            ].map(([l, v]) => (
              <div key={l as string} className="flex justify-between items-baseline py-1.5 border-b border-line">
                <span className="font-mono text-xs text-ink-muted">{l as string}</span>
                <span className="font-mono text-sm text-ink">{v as string}</span>
              </div>
            ))}
            <div className="mt-3 space-y-2">
              {r.fracA > 0 && (
                <div className="flex justify-between items-baseline py-2 rounded px-3" style={{ background: "rgba(var(--accent-c),0.05)", border: "1px solid rgba(var(--accent-c),0.2)" }}>
                  <span className="font-mono text-xs" style={{ color: "var(--color-accent)" }}>Crédito subrogación A</span>
                  <span className="font-mono text-lg font-bold" style={{ color: "var(--color-accent)" }}>{fmt(r.creditoSubrogA)}</span>
                </div>
              )}
              {r.fracB > 0 && (
                <div className="flex justify-between items-baseline py-2 rounded px-3" style={{ background: "rgba(var(--cyan-c),0.05)", border: "1px solid rgba(var(--cyan-c),0.2)" }}>
                  <span className="font-mono text-xs" style={{ color: "var(--color-cyan)" }}>Crédito subrogación B</span>
                  <span className="font-mono text-lg font-bold" style={{ color: "var(--color-cyan)" }}>{fmt(r.creditoSubrogB)}</span>
                </div>
              )}
              <div className="flex justify-between items-baseline py-2 rounded px-3 border border-line">
                <span className="font-mono text-xs text-ink-muted">Valor ganancial c/u (50%)</span>
                <span className="font-mono text-sm font-semibold text-ink">{fmt(r.mitadGanancialCadaUno)}</span>
              </div>
            </div>
          </>
        )}
      </div>

      <p className="font-mono text-xs text-ink-muted border-l border-line pl-3">
        Código Civil: son gananciales los bienes adquiridos a título oneroso a costa del caudal común (art. 1955); no lo es el inmueble debidamente subrogado a otro propio (art. 1957). El reparto proporcional al valor actual que hace esta calculadora es un criterio de cálculo, no una regla legal verificada: la forma de liquidar el aporte propio (recompensa a valor nominal, actualizado o proporcional) debe contrastarse con la doctrina y jurisprudencia aplicables.
      </p>
    </div>
  );
}
