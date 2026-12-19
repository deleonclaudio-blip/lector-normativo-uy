"use client";
import { useState, useMemo } from "react";
import Link from "next/link";
import { fmt } from "@/lib/calc";

interface Inputs { precio: string; ui: string; }

function calc(i: Inputs) {
  const p = parseFloat(i.precio) || 0;
  const ui = parseFloat(i.ui) || 6.26;
  if (!p) return null;

  // ITP: 2% a cargo del vendedor + 2% a cargo del comprador (Ley 14.595 y mod.)
  const itpVendedor = p * 0.02;
  const itpComprador = p * 0.02;

  // Arancel notarial orientativo (Tabla del Colegio de Escribanos)
  // Aprox: 3% sobre precio con topes en UI
  const precioUI = p / ui;
  let arancelPct: number;
  if (precioUI <= 20000) arancelPct = 0.03;
  else if (precioUI <= 50000) arancelPct = 0.025;
  else arancelPct = 0.02;
  const arancelBruto = p * arancelPct;
  const arancelIva = arancelBruto * 0.22;
  const arancelTotal = arancelBruto + arancelIva;

  const totalVendedor = itpVendedor + arancelBruto / 2;
  const totalComprador = itpComprador + arancelBruto / 2 + arancelIva;

  return { itpVendedor, itpComprador, arancelBruto, arancelIva, arancelTotal, totalVendedor, totalComprador, precioUI: Math.round(precioUI) };
}

const inp = "w-full rounded border border-line bg-paper px-3 py-2 font-mono text-sm text-ink focus:outline-none focus:border-accent focus:shadow-[0_0_0_1px_rgba(var(--accent-c),0.2)] transition-all";
const lbl = "block font-mono text-xs uppercase tracking-wide text-ink-muted mb-1";

export default function ItpPage() {
  const [s, setS] = useState<Inputs>({ precio: "", ui: "6.26" });
  const r = useMemo(() => calc(s), [s]);

  return (
    <div className="mx-auto max-w-reading space-y-6">
      <div className="relative pl-4 border-l-2 border-accent">
        <Link href="/calcular" className="font-mono text-xs text-ink-muted hover:text-accent transition-colors">← calculadoras</Link>
        <h1 className="font-mono text-2xl font-bold mt-1" style={{ color: "var(--color-accent)", textShadow: "0 0 12px rgba(var(--accent-c),0.4)" }}>
          ITP compraventa
        </h1>
        <p className="font-mono text-xs text-ink-muted mt-0.5">Ley 14.595 — Impuesto a la Transmisión Patrimonial</p>
      </div>

      <div className="rounded border border-line bg-surface p-4 space-y-4">
        <p className="font-mono text-xs uppercase tracking-widest" style={{ color: "var(--color-cyan)" }}>// datos</p>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="itp-1" className={lbl}>Precio de venta ($)</label>
            <input id="itp-1" className={inp} type="number" min="0" placeholder="0" value={s.precio} onChange={e => setS(p => ({ ...p, precio: e.target.value }))} />
          </div>
          <div>
            <label htmlFor="itp-2" className={lbl}>Valor UI ($ por UI)</label>
            <input id="itp-2" className={inp} type="number" min="0" step="0.01" placeholder="6.26" value={s.ui} onChange={e => setS(p => ({ ...p, ui: e.target.value }))} />
          </div>
        </div>
      </div>

      <div className="rounded border border-line bg-surface p-4 space-y-1">
        <p className="font-mono text-xs uppercase tracking-widest mb-3" style={{ color: "var(--color-cyan)" }}>// desglose</p>
        {!r ? (
          <p className="font-mono text-xs text-ink-muted">Completá el precio para ver el cálculo.</p>
        ) : (
          <>
            <p className="font-mono text-xs text-ink-muted mb-2">Precio: {r.precioUI.toLocaleString("es-UY")} UI</p>
            {[
              ["ITP vendedor (2%)", fmt(r.itpVendedor)],
              ["ITP comprador (2%)", fmt(r.itpComprador)],
              ["Arancel notarial (bruto)", fmt(r.arancelBruto)],
              ["IVA arancel (22%)", fmt(r.arancelIva)],
            ].map(([l, v]) => (
              <div key={l} className="flex justify-between items-baseline py-1.5 border-b border-line last:border-0">
                <span className="font-mono text-xs text-ink-muted">{l}</span>
                <span className="font-mono text-sm text-ink">{v}</span>
              </div>
            ))}
            <div className="mt-3 pt-3 border-t border-line space-y-1">
              <p className="font-mono text-xs uppercase tracking-widest mb-2" style={{ color: "var(--color-cyan)" }}>// resumen por parte</p>
              {[
                ["A cargo del vendedor", fmt(r.totalVendedor)],
                ["A cargo del comprador", fmt(r.totalComprador)],
              ].map(([l, v]) => (
                <div key={l} className="flex justify-between items-baseline py-1.5 border-b border-line last:border-0">
                  <span className="font-mono text-xs text-ink-muted">{l}</span>
                  <span className="font-mono text-sm font-semibold" style={{ color: "var(--color-accent)" }}>{v}</span>
                </div>
              ))}
            </div>
          </>
        )}
      </div>
      <p className="font-mono text-xs text-ink-muted border-l border-line pl-3">
        ITP: 2% vendedor + 2% comprador sobre el precio real o valor catastral si es mayor. Arancel notarial según Tabla del Colegio de Escribanos del Uruguay.
      </p>
    </div>
  );
}
