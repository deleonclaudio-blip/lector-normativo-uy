"use client";
import { useState, useMemo } from "react";
import Link from "next/link";
import { fmt, irpfCat2 } from "@/lib/calc";

interface Inputs {
  ingresosBimestre: string;
  retencionesAcumuladas: string;
  hijos: string;
  bpc: string;
}

function calc(i: Inputs) {
  const ing = parseFloat(i.ingresosBimestre) || 0;
  const ret = parseFloat(i.retencionesAcumuladas) || 0;
  const hijos = Math.max(0, parseInt(i.hijos) || 0);
  const bpc = parseFloat(i.bpc) || 6864;
  if (!ing) return null;

  // IRPF trabajo independiente - anticipo bimestral (DGI Formulario 1102)
  // Renta bruta bimestral
  const ingresoMensual = ing / 2;

  // Gastos fictos: 30% de los ingresos
  const gastosFictos = ing * 0.30;
  const rentaNeta = ing - gastosFictos;
  const rentaNetaMensual = rentaNeta / 2;

  // Aportes BPS: 15% jubilación + 3% FONASA sobre fictivo (aplica sobre salario ficto BPS)
  const bpsJub = rentaNeta * 0.15;
  const bpsFonasa = rentaNeta * 0.03;
  const bpsTotal = bpsJub + bpsFonasa;

  // Base IRPF mensual (anualizar para tramos, luego bimestralizar)
  // Se trabaja mensualmente para aplicar tramos
  const baseIrpfMensual = Math.max(0, rentaNetaMensual - bpsJub / 2 - bpsFonasa / 2);
  const dedHijosMensual = hijos * (13 * bpc / 12);
  const baseNetaMensual = Math.max(0, baseIrpfMensual - dedHijosMensual);

  const irpfMensual = irpfCat2(baseNetaMensual, bpc);
  const irpfBimestral = irpfMensual * 2;

  const anticipoBruto = irpfBimestral + bpsTotal;
  const anticipo = Math.max(0, anticipoBruto - ret);

  return { gastosFictos, rentaNeta, bpsJub, bpsFonasa, bpsTotal, irpfBimestral, anticipoBruto, anticipo };
}

const inp = "w-full rounded border border-line bg-paper px-3 py-2 font-mono text-sm text-ink focus:outline-none focus:border-accent focus:shadow-[0_0_0_1px_rgba(var(--accent-c),0.2)] transition-all";
const lbl = "block font-mono text-xs uppercase tracking-wide text-ink-muted mb-1";

export default function IrpfIndependientePage() {
  const [s, setS] = useState<Inputs>({ ingresosBimestre: "", retencionesAcumuladas: "0", hijos: "0", bpc: "6864" });
  const r = useMemo(() => calc(s), [s]);

  return (
    <div className="mx-auto max-w-reading space-y-6">
      <div className="relative pl-4 border-l-2 border-accent">
        <Link href="/calcular" className="font-mono text-xs text-ink-muted hover:text-accent transition-colors">← calculadoras</Link>
        <h1 className="font-mono text-2xl font-bold mt-1" style={{ color: "var(--color-accent)", textShadow: "0 0 12px rgba(var(--accent-c),0.4)" }}>
          IRPF trabajo independiente
        </h1>
        <p className="font-mono text-xs text-ink-muted mt-0.5">Anticipo bimestral — Form. 1102</p>
      </div>

      <div className="rounded border border-line bg-surface p-4 space-y-4">
        <p className="font-mono text-xs uppercase tracking-widest" style={{ color: "var(--color-cyan)" }}>// datos</p>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="irpf-independiente-1" className={lbl}>Ingresos brutos del bimestre ($)</label>
            <input id="irpf-independiente-1" className={inp} type="number" min="0" placeholder="0" value={s.ingresosBimestre} onChange={e => setS(p => ({ ...p, ingresosBimestre: e.target.value }))} />
          </div>
          <div>
            <label htmlFor="irpf-independiente-2" className={lbl}>Retenciones ya acumuladas ($)</label>
            <input id="irpf-independiente-2" className={inp} type="number" min="0" placeholder="0" value={s.retencionesAcumuladas} onChange={e => setS(p => ({ ...p, retencionesAcumuladas: e.target.value }))} />
          </div>
          <div>
            <label htmlFor="irpf-independiente-3" className={lbl}>Hijos menores a cargo</label>
            <input id="irpf-independiente-3" className={inp} type="number" min="0" placeholder="0" value={s.hijos} onChange={e => setS(p => ({ ...p, hijos: e.target.value }))} />
          </div>
          <div>
            <label htmlFor="irpf-independiente-4" className={lbl}>BPC vigente ($)</label>
            <input id="irpf-independiente-4" className={inp} type="number" min="0" placeholder="6864" value={s.bpc} onChange={e => setS(p => ({ ...p, bpc: e.target.value }))} />
          </div>
        </div>
      </div>

      <div className="rounded border border-line bg-surface p-4 space-y-1">
        <p className="font-mono text-xs uppercase tracking-widest mb-3" style={{ color: "var(--color-cyan)" }}>// anticipo</p>
        {!r ? (
          <p className="font-mono text-xs text-ink-muted">Completá los ingresos para ver el cálculo.</p>
        ) : (
          <>
            {[
              ["Gastos fictos (30%)", fmt(r.gastosFictos)],
              ["Renta neta", fmt(r.rentaNeta)],
              ["BPS jubilación (15%)", fmt(r.bpsJub)],
              ["BPS FONASA (3%)", fmt(r.bpsFonasa)],
              ["IRPF Cat. II (bimestral)", fmt(r.irpfBimestral)],
              ["Subtotal antes de retenciones", fmt(r.anticipoBruto)],
            ].map(([l, v]) => (
              <div key={l} className="flex justify-between items-baseline py-1.5 border-b border-line last:border-0">
                <span className="font-mono text-xs text-ink-muted">{l}</span>
                <span className="font-mono text-sm text-ink">{v}</span>
              </div>
            ))}
            <div className="flex justify-between items-baseline py-2 mt-1 border-t-2 border-accent">
              <span className="font-mono text-xs uppercase tracking-widest font-bold" style={{ color: "var(--color-accent)" }}>Anticipo a pagar</span>
              <span className="font-mono text-xl font-bold" style={{ color: "var(--color-accent)", textShadow: "0 0 10px rgba(var(--accent-c),0.3)" }}>{fmt(r.anticipo)}</span>
            </div>
          </>
        )}
      </div>
      <p className="font-mono text-xs text-ink-muted border-l border-line pl-3">Cálculo simplificado con gastos fictos 30%. Verificar con DGI Form. 1102 y los aportes BPS vigentes para tu categoría.</p>
    </div>
  );
}
