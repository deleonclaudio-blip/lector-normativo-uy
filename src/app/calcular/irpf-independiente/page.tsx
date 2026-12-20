"use client";
import { useState, useMemo } from "react";
import { BPC, paraInput } from "@/lib/valores";
import Link from "next/link";
import { deduccionHijosMensual, fmt, irpfCat2, tasaDeducciones, pos } from "@/lib/calc";

interface Inputs {
  ingresosMes: string;
  aportesMes: string;
  retencionesMes: string;
  hijos: string;
  bpc: string;
}

function calc(i: Inputs) {
  const ing = pos(i.ingresosMes) || 0;
  const aportes = Math.max(0, pos(i.aportesMes) || 0);
  const ret = Math.max(0, pos(i.retencionesMes) || 0);
  const hijos = Math.max(0, parseInt(i.hijos) || 0);
  const bpc = pos(i.bpc) || BPC();
  if (!ing) return null;

  // Renta computable: ingresos menos 30% de gastos fictos (T.O. 2023, Título 7, art. 45)
  const gastosFictos = ing * 0.30;
  const rentaComputable = ing - gastosFictos;

  // Anticipo mensual (Decreto 148/007 art. 60): escala mensualizada (art. 48) menos 14% u 8% de las deducciones (art. 49)
  const impuestoEscala = irpfCat2(rentaComputable, bpc);
  const deducciones = aportes + deduccionHijosMensual(hijos, 0, bpc);
  const tasaDeduccion = tasaDeducciones(ing, bpc);
  const irpf = Math.max(0, impuestoEscala - deducciones * tasaDeduccion);
  const anticipo = Math.max(0, irpf - ret);

  return { gastosFictos, rentaComputable, impuestoEscala, deducciones, tasaDeduccion, irpf, anticipo };
}

const inp = "w-full rounded border border-line bg-paper px-3 py-2 font-mono text-sm text-ink focus:outline-none focus:border-accent focus:shadow-[0_0_0_1px_rgba(var(--accent-c),0.2)] transition-all";
const lbl = "block font-mono text-xs uppercase tracking-wide text-ink-muted mb-1";

export default function IrpfIndependientePage() {
  const [s, setS] = useState<Inputs>({ ingresosMes: "", aportesMes: "", retencionesMes: "0", hijos: "0", bpc: paraInput(BPC()) });
  const r = useMemo(() => calc(s), [s]);

  return (
    <div className="mx-auto max-w-reading space-y-6">
      <div className="relative pl-4 border-l-2 border-accent">
        <Link href="/calcular" className="font-mono text-xs text-ink-muted hover:text-accent transition-colors">← calculadoras</Link>
        <h1 className="font-mono text-2xl font-bold mt-1" style={{ color: "var(--color-accent)", textShadow: "0 0 12px rgba(var(--accent-c),0.4)" }}>
          IRPF trabajo independiente
        </h1>
        <p className="font-mono text-xs text-ink-muted mt-0.5">Anticipo mensual estimado — servicios personales fuera de la relación de dependencia</p>
      </div>

      <div className="rounded border border-line bg-surface p-4 space-y-4">
        <p className="font-mono text-xs uppercase tracking-widest" style={{ color: "var(--color-cyan)" }}>// datos</p>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="irpf-independiente-1" className={lbl}>Ingresos facturados del mes ($)</label>
            <input id="irpf-independiente-1" className={inp} type="number" min="0" placeholder="0" value={s.ingresosMes} onChange={e => setS(p => ({ ...p, ingresosMes: e.target.value }))} />
          </div>
          <div>
            <label htmlFor="irpf-independiente-5" className={lbl}>Aportes jubilatorios y FONASA pagados en el mes ($)</label>
            <input id="irpf-independiente-5" className={inp} type="number" min="0" placeholder="0" value={s.aportesMes} onChange={e => setS(p => ({ ...p, aportesMes: e.target.value }))} />
          </div>
          <div>
            <label htmlFor="irpf-independiente-2" className={lbl}>Retenciones de IRPF que te hicieron en el mes ($)</label>
            <input id="irpf-independiente-2" className={inp} type="number" min="0" placeholder="0" value={s.retencionesMes} onChange={e => setS(p => ({ ...p, retencionesMes: e.target.value }))} />
          </div>
          <div>
            <label htmlFor="irpf-independiente-3" className={lbl}>Hijos menores a cargo</label>
            <input id="irpf-independiente-3" className={inp} type="number" min="0" placeholder="0" value={s.hijos} onChange={e => setS(p => ({ ...p, hijos: e.target.value }))} />
          </div>
          <div>
            <label htmlFor="irpf-independiente-4" className={lbl}>BPC vigente ($)</label>
            <input id="irpf-independiente-4" className={inp} type="number" min="0" placeholder={paraInput(BPC())} value={s.bpc} onChange={e => setS(p => ({ ...p, bpc: e.target.value }))} />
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
              ["Gastos fictos (30%)", `−${fmt(r.gastosFictos)}`],
              ["Renta computable", fmt(r.rentaComputable)],
              ["IRPF según escala", fmt(r.impuestoEscala)],
              [`Deducciones (${fmt(r.deducciones)}) × ${Math.round(r.tasaDeduccion * 100)}%`, `−${fmt(Math.min(r.impuestoEscala, r.deducciones * r.tasaDeduccion))}`],
              ["IRPF del mes", fmt(r.irpf)],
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
      <p className="font-mono text-xs text-ink-muted border-l border-line pl-3">Según el T.O. 2023 de la DGI (Título 7, arts. 45, 48 y 49) y el Decreto 148/007 (art. 60), verificados en IMPO en diciembre
        de 2026. Los aportes a la seguridad social se pagan aparte (Caja Profesional o BPS) y aquí solo se descuentan como deducción.
        Si también tenés sueldo, la escala se aplica a la suma de ambas rentas en la liquidación anual: este cálculo puede quedarse corto.</p>
    </div>
  );
}
