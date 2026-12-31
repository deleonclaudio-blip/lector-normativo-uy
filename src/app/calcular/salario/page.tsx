"use client";
import { useState } from "react";
import Link from "next/link";
import { fmtValor } from "@/lib/valores";
import { AvisoEscalas, CampoBpc, CampoTope, CamposAportes, NOTA_TOPE, useAportes, useBpc, useTopeJub, type TasasResueltas } from "@/components/Valores";
import { fmt, irpfDependienteMensual, pos } from "@/lib/calc";

interface Inputs {
  salario: string;
  conyuge: boolean;
  hijos: string;
}

const pct = (x: number) => `${(x * 100).toLocaleString("es-UY", { maximumFractionDigits: 3 })}%`;

/** `baseJub`: sueldo sobre el que corren los aportes jubilatorios; null si falta el tope de la fecha. */
function calc(i: Inputs, bpc: number, t: TasasResueltas | null, baseJub: number | null) {
  const sal = pos(i.salario) || 0;
  const hijos = Math.max(0, parseInt(i.hijos) || 0);
  if (!sal || !bpc || !t || baseJub === null) return null;

  // Aportes personales: jubilatorio, FONASA según tabla del BPS y FRL
  const bpsJub = baseJub * t.jubilatorio;
  const tasaFonasa = t.fonasaPersonal(sal, bpc, i.conyuge, hijos > 0);
  const bpsFonasa = sal * tasaFonasa;
  const bpsFrl = sal * t.frl;
  const bpsTotal = bpsJub + bpsFonasa + bpsFrl;

  // IRPF: escala sobre el nominal (más 6% si supera 10 BPC), menos 14% u 8% de las deducciones
  const ir = irpfDependienteMensual({ nominal: sal, bpc, aportesPersonales: bpsTotal, hijos });
  const liquido = sal - bpsTotal - ir.irpf;

  // Costo empleador (aproximado): jubilatorio, FONASA, FRL y fondo de garantía; sin seguro de accidentes (BSE)
  const bpsPatronal = baseJub * t.jubilatorioPatronal + sal * (t.fonasaPatronal + t.frlPatronal + t.garantia);
  const tasaPatronal = bpsPatronal / sal;
  const costoTotal = sal + bpsPatronal;

  return { t, tasaPatronal, bpsJub, bpsFonasa, tasaFonasa, bpsFrl, bpsTotal, ir, irpf: ir.irpf, liquido, bpsPatronal, costoTotal };
}

const inp = "w-full rounded border border-line bg-paper px-3 py-2 font-mono text-sm text-ink focus:outline-none focus:border-accent focus:shadow-[0_0_0_1px_rgba(var(--accent-c),0.2)] transition-all";
const lbl = "block font-mono text-xs uppercase tracking-wide text-ink-muted mb-1";

export default function SalarioPage() {
  const [s, setS] = useState<Inputs>({ salario: "", conyuge: false, hijos: "0" });
  const b = useBpc();
  const a = useAportes(b.fecha);
  const tope = useTopeJub(b.fecha, pos(s.salario) || 0);
  const r = calc(s, b.bpc, a.tasas, tope.base);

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
          <CampoBpc id="salario-3" b={b} />
        </div>
        <CamposAportes id="salario-aportes" a={a} />
        <CampoTope id="salario-tope" t={tope} />
        <AvisoEscalas fecha={b.fecha} />
        <label className="flex items-center gap-2 cursor-pointer">
          <input type="checkbox" checked={s.conyuge} onChange={e => setS(p => ({ ...p, conyuge: e.target.checked }))} className="accent-accent" />
          <span className="font-mono text-xs text-ink-muted">Cónyuge o concubino a cargo en FONASA (sin cobertura propia)</span>
        </label>
      </div>

      <div className="rounded border border-line bg-surface p-4 space-y-1">
        <p className="font-mono text-xs uppercase tracking-widest mb-3" style={{ color: "var(--color-cyan)" }}>// desglose</p>
        {!r ? (
          <p className="font-mono text-xs text-ink-muted">{!b.bpc ? "Falta la BPC: completala para ver el cálculo." : !a.tasas ? "Faltan las tasas de aportes: completalas para ver el cálculo." : tope.base === null ? "Falta el tope jubilatorio: completalo para ver el cálculo." : "Completá el salario para ver el cálculo."}</p>
        ) : (
          <>
            {[
              ["Salario nominal", fmt(pos(s.salario) || 0)],
              [`BPS jubilación (${pct(r.t.jubilatorio)}${tope.topeado ? ` sobre el tope de $ ${fmtValor(tope.tope)}` : ""})`, `−${fmt(r.bpsJub)}`],
              [`BPS FONASA (${pct(r.tasaFonasa)})`, `−${fmt(r.bpsFonasa)}`],
              [`BPS FRL (${pct(r.t.frl)})`, `−${fmt(r.bpsFrl)}`],
              ["Total BPS trabajador", `−${fmt(r.bpsTotal)}`],
              [r.ir.base > (pos(s.salario) || 0) ? "Renta para la escala (nominal + 6%)" : "Renta para la escala", fmt(r.ir.base)],
              ["IRPF según escala", fmt(r.ir.impuestoEscala)],
              [`Deducciones (${fmt(r.ir.deducciones)}) × ${Math.round(r.ir.tasaDeduccion * 100)}%`, `−${fmt(Math.min(r.ir.impuestoEscala, r.ir.deducciones * r.ir.tasaDeduccion))}`],
              ["IRPF a retener", `−${fmt(r.irpf)}`],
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
                ["Salario nominal", fmt(pos(s.salario) || 0)],
                [`Aportes patronales (${pct(r.tasaPatronal)}, sin BSE)`, fmt(r.bpsPatronal)],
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
      <p className="nota-calc">
        Escala y deducciones del IRPF según el T.O. 2023 de la DGI (Título 7, arts. 48 y 49) y el Decreto 148/007 (art. 60), verificadas
        en diciembre de 2026. Es la retención mensual estimada: no incluye aguinaldo ni salario vacacional,
        Fondo de Solidaridad ni deducción por vivienda. La liquidación anual puede dar otro resultado. {NOTA_TOPE}
      </p>
    </div>
  );
}
