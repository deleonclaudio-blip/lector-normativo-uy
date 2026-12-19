"use client";
import { useState, useMemo } from "react";
import Link from "next/link";
import { fmt } from "@/lib/calc";

interface Inputs {
  inmuebles: string;
  vehiculos: string;
  otros: string;
  pasivos: string;
  mni: string;
}

function calc(i: Inputs) {
  const inm = parseFloat(i.inmuebles) || 0;
  const veh = parseFloat(i.vehiculos) || 0;
  const otr = parseFloat(i.otros) || 0;
  const pas = parseFloat(i.pasivos) || 0;

  const activo = inm + veh + otr;
  if (!activo) return null;

  const patrimonioNeto = Math.max(0, activo - pas);

  // MNI: lo fija el Poder Ejecutivo para cada ejercicio; se ingresa a mano
  const mni = Math.max(0, parseFloat(i.mni) || 0);
  const baseImponible = Math.max(0, patrimonioNeto - mni);

  // T.O. 2023, Título 14, art. 53 lit. A: las franjas bajan 0,10% por año desde 2016 hasta un piso de 0,10%;
  // con esa regla, desde el ejercicio 2024 todas las franjas quedan en 0,10%
  const impuesto = baseImponible * 0.001;

  return { activo, patrimonioNeto, mni, baseImponible, impuesto };
}

const inp = "w-full rounded border border-line bg-paper px-3 py-2 font-mono text-sm text-ink focus:outline-none focus:border-accent focus:shadow-[0_0_0_1px_rgba(var(--accent-c),0.2)] transition-all";
const lbl = "block font-mono text-xs uppercase tracking-wide text-ink-muted mb-1";

export default function PatrimonioPage() {
  const [s, setS] = useState<Inputs>({ inmuebles: "", vehiculos: "", otros: "", pasivos: "", mni: "" });
  const r = useMemo(() => calc(s), [s]);

  return (
    <div className="mx-auto max-w-reading space-y-6">
      <div className="relative pl-4 border-l-2 border-accent">
        <Link href="/calcular" className="font-mono text-xs text-ink-muted hover:text-accent transition-colors">← calculadoras</Link>
        <h1 className="font-mono text-2xl font-bold mt-1" style={{ color: "var(--color-accent)", textShadow: "0 0 12px rgba(var(--accent-c),0.4)" }}>
          Impuesto al Patrimonio
        </h1>
        <p className="font-mono text-xs text-ink-muted mt-0.5">Persona física — Título 14 T.O.</p>
      </div>

      <div className="rounded border border-line bg-surface p-4 space-y-4">
        <p className="font-mono text-xs uppercase tracking-widest" style={{ color: "var(--color-cyan)" }}>// activos (valor real)</p>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="patrimonio-1" className={lbl}>Inmuebles ($)</label>
            <input id="patrimonio-1" className={inp} type="number" min="0" placeholder="0" value={s.inmuebles} onChange={e => setS(p => ({ ...p, inmuebles: e.target.value }))} />
          </div>
          <div>
            <label htmlFor="patrimonio-2" className={lbl}>Vehículos ($)</label>
            <input id="patrimonio-2" className={inp} type="number" min="0" placeholder="0" value={s.vehiculos} onChange={e => setS(p => ({ ...p, vehiculos: e.target.value }))} />
          </div>
          <div>
            <label htmlFor="patrimonio-3" className={lbl}>Otros activos ($)</label>
            <input id="patrimonio-3" className={inp} type="number" min="0" placeholder="0" value={s.otros} onChange={e => setS(p => ({ ...p, otros: e.target.value }))} />
          </div>
          <div>
            <label htmlFor="patrimonio-4" className={lbl}>Pasivos deducibles ($)</label>
            <input id="patrimonio-4" className={inp} type="number" min="0" placeholder="0" value={s.pasivos} onChange={e => setS(p => ({ ...p, pasivos: e.target.value }))} />
          </div>
          <div>
            <label htmlFor="patrimonio-5" className={lbl}>Mínimo no imponible del ejercicio ($)</label>
            <input id="patrimonio-5" className={inp} type="number" min="0" placeholder="según decreto del año" value={s.mni} onChange={e => setS(p => ({ ...p, mni: e.target.value }))} />
          </div>
        </div>
      </div>

      <div className="rounded border border-line bg-surface p-4 space-y-1">
        <p className="font-mono text-xs uppercase tracking-widest mb-3" style={{ color: "var(--color-cyan)" }}>// impuesto estimado</p>
        {!r ? (
          <p className="font-mono text-xs text-ink-muted">Completá los activos para ver el cálculo.</p>
        ) : (
          <>
            {[
              ["Activo total", fmt(r.activo)],
              ["Pasivos deducibles", `−${fmt(parseFloat(s.pasivos) || 0)}`],
              ["Patrimonio neto", fmt(r.patrimonioNeto)],
              ["Mínimo no imponible", `−${fmt(r.mni)}`],
              ["Base imponible", fmt(r.baseImponible)],
            ].map(([l, v]) => (
              <div key={l} className="flex justify-between items-baseline py-1.5 border-b border-line last:border-0">
                <span className="font-mono text-xs text-ink-muted">{l}</span>
                <span className="font-mono text-sm text-ink">{v}</span>
              </div>
            ))}
            <div className="flex justify-between items-baseline py-2 mt-1 border-t-2 border-accent">
              <span className="font-mono text-xs uppercase tracking-widest font-bold" style={{ color: "var(--color-accent)" }}>Impuesto anual</span>
              <span className="font-mono text-xl font-bold" style={{ color: "var(--color-accent)", textShadow: "0 0 10px rgba(var(--accent-c),0.3)" }}>{fmt(r.impuesto)}</span>
            </div>
          </>
        )}
      </div>
      <p className="font-mono text-xs text-ink-muted border-l border-line pl-3">
        Tasa según el T.O. 2023 de la DGI, Título 14, art. 53 lit. A (verificado en IMPO en diciembre de 2026): las franjas bajan
        0,10% por año desde 2016, con un piso de 0,10%, así que desde 2024 la tasa es 0,10% en todas. El mínimo no imponible lo fija
        un decreto cada año: ingresalo desde la DGI. No incluye valuaciones fiscales (valor real, fictos), exenciones ni núcleo familiar.
      </p>
    </div>
  );
}
