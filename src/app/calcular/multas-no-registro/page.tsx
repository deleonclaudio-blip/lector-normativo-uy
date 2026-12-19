"use client";
import { useState, useMemo } from "react";
import Link from "next/link";
import { fmt } from "@/lib/calc";

interface Inputs {
  salario: string;
  meses: string;
  bpc: string;
}

function calc(i: Inputs) {
  const sal = parseFloat(i.salario) || 0;
  const mes = Math.max(0, parseInt(i.meses) || 0);
  const bpc = parseFloat(i.bpc) || 6864;
  if (!sal || !mes) return null;

  // Ley 18.099 art. 5: multa = 5 BPC por mes de trabajo no registrado
  // + BPS e impuestos adeudados (orientativo: ~30% del salario por mes)
  const multaBpc = 5 * bpc * mes;
  const aportesBps = sal * 0.125 * mes; // aporte patronal aproximado
  const total = multaBpc + aportesBps;

  return { multaBpc, aportesBps, total, mes };
}

const inp = "w-full rounded border border-line bg-paper px-3 py-2 font-mono text-sm text-ink focus:outline-none focus:border-accent focus:shadow-[0_0_0_1px_rgba(var(--accent-c),0.2)] transition-all";
const lbl = "block font-mono text-xs uppercase tracking-wide text-ink-muted mb-1";

export default function MultasPage() {
  const [s, setS] = useState<Inputs>({ salario: "", meses: "", bpc: "6864" });
  const r = useMemo(() => calc(s), [s]);

  return (
    <div className="mx-auto max-w-reading space-y-6">
      <div className="relative pl-4 border-l-2 border-accent">
        <Link href="/calcular" className="font-mono text-xs text-ink-muted hover:text-accent transition-colors">← calculadoras</Link>
        <h1 className="font-mono text-2xl font-bold mt-1" style={{ color: "var(--color-accent)", textShadow: "0 0 12px rgba(var(--accent-c),0.4)" }}>
          Multas trabajo no registrado
        </h1>
        <p className="font-mono text-xs text-ink-muted mt-0.5">Ley 18.099 art. 5</p>
      </div>

      <div className="rounded border border-line bg-surface p-4 space-y-4">
        <p className="font-mono text-xs uppercase tracking-widest" style={{ color: "var(--color-cyan)" }}>// datos</p>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="multas-no-registro-1" className={lbl}>Salario mensual del trabajador ($)</label>
            <input id="multas-no-registro-1" className={inp} type="number" min="0" placeholder="0" value={s.salario} onChange={e => setS(p => ({ ...p, salario: e.target.value }))} />
          </div>
          <div>
            <label htmlFor="multas-no-registro-2" className={lbl}>Meses de trabajo no registrado</label>
            <input id="multas-no-registro-2" className={inp} type="number" min="0" placeholder="0" value={s.meses} onChange={e => setS(p => ({ ...p, meses: e.target.value }))} />
          </div>
          <div>
            <label htmlFor="multas-no-registro-3" className={lbl}>BPC vigente ($)</label>
            <input id="multas-no-registro-3" className={inp} type="number" min="0" placeholder="6864" value={s.bpc} onChange={e => setS(p => ({ ...p, bpc: e.target.value }))} />
          </div>
        </div>
      </div>

      <div className="rounded border border-line bg-surface p-4 space-y-1">
        <p className="font-mono text-xs uppercase tracking-widest mb-3" style={{ color: "var(--color-cyan)" }}>// multa estimada</p>
        {!r ? (
          <p className="font-mono text-xs text-ink-muted">Completá los datos para ver el cálculo.</p>
        ) : (
          <>
            {[
              [`Multa art. 5 (5 BPC × ${r.mes} meses)`, fmt(r.multaBpc)],
              ["Aportes BPS patronales estimados", fmt(r.aportesBps)],
            ].map(([l, v]) => (
              <div key={l} className="flex justify-between items-baseline py-1.5 border-b border-line last:border-0">
                <span className="font-mono text-xs text-ink-muted">{l}</span>
                <span className="font-mono text-sm text-ink">{v}</span>
              </div>
            ))}
            <div className="flex justify-between items-baseline py-2 mt-1 border-t-2 border-accent">
              <span className="font-mono text-xs uppercase tracking-widest font-bold" style={{ color: "var(--color-accent)" }}>Total estimado</span>
              <span className="font-mono text-xl font-bold" style={{ color: "var(--color-accent)", textShadow: "0 0 10px rgba(var(--accent-c),0.3)" }}>{fmt(r.total)}</span>
            </div>
          </>
        )}
      </div>
      <p className="font-mono text-xs text-ink-muted border-l border-line pl-3">
        Incluye multa fija de 5 BPC/mes (art. 5 Ley 18.099) + estimación de aportes patronales BPS adeudados. No incluye recargos ni multas adicionales del MTSS.
      </p>
    </div>
  );
}
