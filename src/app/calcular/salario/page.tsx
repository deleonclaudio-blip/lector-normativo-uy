"use client";
import { useState, useMemo } from "react";
import Link from "next/link";
import { fmt, irpfCat2 } from "@/lib/calc";

interface Inputs {
  salario: string;
  conyuge: boolean;
  hijos: string;
  bpc: string;
}

function calc(i: Inputs) {
  const sal = parseFloat(i.salario) || 0;
  const bpc = parseFloat(i.bpc) || 6864;
  const hijos = Math.max(0, parseInt(i.hijos) || 0);
  if (!sal) return null;

  // BPS trabajador
  const bpsJub = sal * 0.15;
  const bpsFonasa = sal * (i.conyuge ? 0.045 : 0.03) + sal * Math.min(hijos * 0.015, 0.015);
  const bpsFrl = sal * 0.00025;
  const bpsTotal = bpsJub + bpsFonasa + bpsFrl;

  // IRPF Categoría II
  // Base imponible = salario + ficto patronal (7.5%) - aporte jubilatorio (15%) - FONASA (3%)
  const fictoPatronal = sal * 0.075;
  const baseIrpf = Math.max(0, sal + fictoPatronal - bpsJub - bpsFonasa);
  const dedHijos = hijos * (13 * bpc / 12); // 13 BPC/año por hijo
  const baseIrpfNeta = Math.max(0, baseIrpf - dedHijos);
  const irpf = irpfCat2(baseIrpfNeta, bpc);

  const liquido = sal - bpsTotal - irpf;

  // Costo empleador
  const bpsPatronal = sal * 0.125; // jubilación 7.5% + FONASA 5% + otros ~1.25%
  const costoTotal = sal + bpsPatronal;

  return { bpsJub, bpsFonasa, bpsFrl, bpsTotal, fictoPatronal, baseIrpfNeta, irpf, liquido, bpsPatronal, costoTotal };
}

const inp = "w-full rounded border border-line bg-paper px-3 py-2 font-mono text-sm text-ink focus:outline-none focus:border-accent focus:shadow-[0_0_0_1px_rgba(var(--accent-c),0.2)] transition-all";
const lbl = "block font-mono text-xs uppercase tracking-wide text-ink-muted mb-1";

export default function SalarioPage() {
  const [s, setS] = useState<Inputs>({ salario: "", conyuge: false, hijos: "0", bpc: "6864" });
  const r = useMemo(() => calc(s), [s]);

  return (
    <div className="mx-auto max-w-reading space-y-6">
      <div className="relative pl-4 border-l-2 border-accent">
        <Link href="/calcular" className="font-mono text-xs text-ink-muted hover:text-accent transition-colors">← calculadoras</Link>
        <h1 className="font-mono text-2xl font-bold mt-1" style={{ color: "var(--color-accent)", textShadow: "0 0 12px rgba(var(--accent-c),0.4)" }}>
          Salario líquido
        </h1>
        <p className="font-mono text-xs text-ink-muted mt-0.5">BPS + IRPF Cat. II</p>
      </div>

      <div className="rounded border border-line bg-surface p-4 space-y-4">
        <p className="font-mono text-xs uppercase tracking-widest" style={{ color: "var(--color-cyan)" }}>// datos</p>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="salario-1" className={lbl}>Salario nominal mensual ($)</label>
            <input id="salario-1" className={inp} type="number" min="0" placeholder="0" value={s.salario} onChange={e => setS(p => ({ ...p, salario: e.target.value }))} />
          </div>
          <div>
            <label htmlFor="salario-2" className={lbl}>Hijos menores a cargo</label>
            <input id="salario-2" className={inp} type="number" min="0" max="20" placeholder="0" value={s.hijos} onChange={e => setS(p => ({ ...p, hijos: e.target.value }))} />
          </div>
          <div>
            <label htmlFor="salario-3" className={lbl}>BPC vigente ($)</label>
            <input id="salario-3" className={inp} type="number" min="0" placeholder="6864" value={s.bpc} onChange={e => setS(p => ({ ...p, bpc: e.target.value }))} />
          </div>
        </div>
        <label className="flex items-center gap-2 cursor-pointer">
          <input type="checkbox" checked={s.conyuge} onChange={e => setS(p => ({ ...p, conyuge: e.target.checked }))} className="accent-accent" />
          <span className="font-mono text-xs text-ink-muted">Tiene cónyuge/concubino como beneficiario FONASA</span>
        </label>
      </div>

      <div className="rounded border border-line bg-surface p-4 space-y-1">
        <p className="font-mono text-xs uppercase tracking-widest mb-3" style={{ color: "var(--color-cyan)" }}>// desglose</p>
        {!r ? (
          <p className="font-mono text-xs text-ink-muted">Completá el salario para ver el cálculo.</p>
        ) : (
          <>
            {[
              ["Salario nominal", fmt(parseFloat(s.salario) || 0)],
              ["BPS jubilación (15%)", `−${fmt(r.bpsJub)}`],
              ["BPS FONASA", `−${fmt(r.bpsFonasa)}`],
              ["BPS FRL (0.025%)", `−${fmt(r.bpsFrl)}`],
              ["Total BPS trabajador", `−${fmt(r.bpsTotal)}`],
              ["Base IRPF neta", fmt(r.baseIrpfNeta)],
              ["IRPF Cat. II", `−${fmt(r.irpf)}`],
            ].map(([l, v]) => (
              <div key={l} className="flex justify-between items-baseline py-1.5 border-b border-line last:border-0">
                <span className="font-mono text-xs text-ink-muted">{l}</span>
                <span className="font-mono text-sm text-ink">{v}</span>
              </div>
            ))}
            <div className="flex justify-between items-baseline py-2 mt-1 border-t-2 border-accent">
              <span className="font-mono text-xs uppercase tracking-widest font-bold" style={{ color: "var(--color-accent)" }}>Líquido</span>
              <span className="font-mono text-xl font-bold" style={{ color: "var(--color-accent)", textShadow: "0 0 10px rgba(var(--accent-c),0.3)" }}>{fmt(r.liquido)}</span>
            </div>
            <div className="mt-4 pt-3 border-t border-line space-y-1">
              <p className="font-mono text-xs uppercase tracking-widest mb-2" style={{ color: "var(--color-cyan)" }}>// costo empleador</p>
              {[
                ["Salario nominal", fmt(parseFloat(s.salario) || 0)],
                ["BPS patronal (~12.5%)", fmt(r.bpsPatronal)],
              ].map(([l, v]) => (
                <div key={l} className="flex justify-between items-baseline py-1.5 border-b border-line last:border-0">
                  <span className="font-mono text-xs text-ink-muted">{l}</span>
                  <span className="font-mono text-sm text-ink">{v}</span>
                </div>
              ))}
              <div className="flex justify-between items-baseline py-1.5">
                <span className="font-mono text-xs text-ink-muted">Costo total empleador</span>
                <span className="font-mono text-sm font-bold" style={{ color: "var(--color-cyan)" }}>{fmt(r.costoTotal)}</span>
              </div>
            </div>
          </>
        )}
      </div>
      <p className="font-mono text-xs text-ink-muted border-l border-line pl-3">Tramos IRPF 2024. Verificar actualizaciones DGI y BPS.</p>
    </div>
  );
}
