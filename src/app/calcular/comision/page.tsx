"use client";
import { useState, useMemo } from "react";
import Link from "next/link";
import { fmt } from "@/lib/calc";

interface Inputs { precio: string; tipo: "venta" | "arrendamiento"; pct: string; }

function calc(i: Inputs) {
  const p = parseFloat(i.precio) || 0;
  const pct = parseFloat(i.pct) / 100 || (i.tipo === "venta" ? 0.03 : 0.05);
  if (!p) return null;

  // Venta: comisión usual 3% vendedor + 3% comprador
  // Arrendamiento: 1 mes de alquiler (≈ 8.33%) vendedor + 1 mes comprador, o sobre el primer año
  const comisionTotal = p * pct;
  const comisionMitad = comisionTotal / 2;
  const iva = comisionTotal * 0.22;
  const totalConIva = comisionTotal + iva;

  return { comisionTotal, comisionMitad, iva, totalConIva };
}

const inp = "w-full rounded border border-line bg-paper px-3 py-2 font-mono text-sm text-ink focus:outline-none focus:border-accent focus:shadow-[0_0_0_1px_rgba(var(--accent-c),0.2)] transition-all";
const lbl = "block font-mono text-xs uppercase tracking-wide text-ink-muted mb-1";

export default function ComisionPage() {
  const [s, setS] = useState<Inputs>({ precio: "", tipo: "venta", pct: "3" });
  const r = useMemo(() => calc(s), [s]);

  function setTipo(tipo: "venta" | "arrendamiento") {
    setS(p => ({ ...p, tipo, pct: tipo === "venta" ? "3" : "5" }));
  }

  return (
    <div className="mx-auto max-w-reading space-y-6">
      <div className="relative pl-4 border-l-2 border-accent">
        <Link href="/calcular" className="font-mono text-xs text-ink-muted hover:text-accent transition-colors">← calculadoras</Link>
        <h1 className="font-mono text-2xl font-bold mt-1" style={{ color: "var(--color-accent)", textShadow: "0 0 12px rgba(var(--accent-c),0.4)" }}>
          Comisión inmobiliaria
        </h1>
      </div>

      <div className="rounded border border-line bg-surface p-4 space-y-4">
        <p className="font-mono text-xs uppercase tracking-widest" style={{ color: "var(--color-cyan)" }}>// datos</p>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="comision-1" className={lbl}>Tipo de operación</label>
            <select id="comision-1" className={inp} value={s.tipo} onChange={e => setTipo(e.target.value as "venta" | "arrendamiento")}>
              <option value="venta">Compraventa</option>
              <option value="arrendamiento">Arrendamiento</option>
            </select>
          </div>
          <div>
            <label htmlFor="comision-2" className={lbl}>{s.tipo === "venta" ? "Precio de venta ($)" : "Alquiler mensual ($)"}</label>
            <input id="comision-2" className={inp} type="number" min="0" placeholder="0" value={s.precio} onChange={e => setS(p => ({ ...p, precio: e.target.value }))} />
          </div>
          <div>
            <label htmlFor="comision-3" className={lbl}>
              {s.tipo === "venta" ? "Comisión por parte (%)" : "Comisión (% sobre primer año)"}
            </label>
            <input id="comision-3" className={inp} type="number" min="0" max="20" step="0.5" placeholder={s.tipo === "venta" ? "3" : "5"} value={s.pct} onChange={e => setS(p => ({ ...p, pct: e.target.value }))} />
          </div>
        </div>
      </div>

      <div className="rounded border border-line bg-surface p-4 space-y-1">
        <p className="font-mono text-xs uppercase tracking-widest mb-3" style={{ color: "var(--color-cyan)" }}>// comisión</p>
        {!r ? (
          <p className="font-mono text-xs text-ink-muted">Completá los datos para ver el cálculo.</p>
        ) : (
          <>
            {[
              ["Comisión total (sin IVA)", fmt(r.comisionTotal)],
              ["A cargo de cada parte", fmt(r.comisionMitad)],
              ["IVA (22%)", fmt(r.iva)],
            ].map(([l, v]) => (
              <div key={l} className="flex justify-between items-baseline py-1.5 border-b border-line last:border-0">
                <span className="font-mono text-xs text-ink-muted">{l}</span>
                <span className="font-mono text-sm text-ink">{v}</span>
              </div>
            ))}
            <div className="flex justify-between items-baseline py-2 mt-1 border-t-2 border-accent">
              <span className="font-mono text-xs uppercase tracking-widest font-bold" style={{ color: "var(--color-accent)" }}>Total con IVA</span>
              <span className="font-mono text-xl font-bold" style={{ color: "var(--color-accent)", textShadow: "0 0 10px rgba(var(--accent-c),0.3)" }}>{fmt(r.totalConIva)}</span>
            </div>
          </>
        )}
      </div>
      <p className="font-mono text-xs text-ink-muted border-l border-line pl-3">
        Comisión habitual: 3% por parte en ventas. En arrendamientos varía según plazo y acuerdo. Verificar con la inmobiliaria.
      </p>
    </div>
  );
}
