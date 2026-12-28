"use client";
import { useState, useMemo } from "react";
import { BPC, TOPE_JUB, fmtValor, paraInput } from "@/lib/valores";
import Link from "next/link";
import { fmt, fmtN, irpfDependienteMensual, tasaFonasaPersonal, pos } from "@/lib/calc";

const inp = "w-full rounded border border-line bg-paper px-3 py-2 font-mono text-sm text-ink focus:outline-none focus:border-accent focus:shadow-[0_0_0_1px_rgba(var(--accent-c),0.2)] transition-all";
const lbl = "block font-mono text-xs uppercase tracking-wide text-ink-muted mb-1";

// Tasas BSE accidentes de trabajo por sector (aproximadas)
const SECTORES = [
  { label: "Comercio / servicios", bse: 0.3 },
  { label: "Industria manufacturera", bse: 1.5 },
  { label: "Construcción", bse: 5.0 },
  { label: "Agro / forestal", bse: 2.0 },
  { label: "Transporte / logística", bse: 2.5 },
  { label: "Salud", bse: 1.0 },
];

// Situación familiar para el FONASA personal (la tasa sale de la tabla del BPS según el sueldo)
const FONASA_CATS = [
  { label: "Sin cónyuge ni hijos a cargo", conyuge: false, hijos: false },
  { label: "Con hijos a cargo", conyuge: false, hijos: true },
  { label: "Con cónyuge a cargo, sin hijos", conyuge: true, hijos: false },
  { label: "Con cónyuge e hijos a cargo", conyuge: true, hijos: true },
];

export default function AportesPatronalesPage() {
  const [salario, setSalario] = useState("");
  const [bpc, setBpc] = useState(paraInput(BPC()));
  const [tope, setTope] = useState(paraInput(TOPE_JUB()));
  const [sectorIdx, setSectorIdx] = useState(0);
  const [fonasaIdx, setFonasaIdx] = useState(0);
  // régimen de transición (no incorporados al mixto): aportes jubilatorios sobre todo el sueldo (Manual de materia gravada del BPS, cap. I)
  const [transicion, setTransicion] = useState(false);
  const [verDetalle, setVerDetalle] = useState(false);

  const r = useMemo(() => {
    const S = pos(salario) || 0;
    const bpcN = pos(bpc) || BPC();
    const topeN = transicion ? Infinity : pos(tope) || TOPE_JUB();
    if (!S) return null;

    const sector = SECTORES[sectorIdx];
    const fonasa = FONASA_CATS[fonasaIdx];

    const topeado = S > topeN;
    // Jubilatorio patronal: 7,5% (Ley 18.083, art. 87) hasta el tope (Decreto 399/995, art. 48: el mismo nivel C).
    // Los demás aportes patronales, sobre el salario entero.
    const jubilacionP = Math.min(S, topeN) * 0.075;
    const fonasaP = S * 0.05;            // 5%
    const frlP = S * 0.001;              // 0,10% FRL desde 2019 (Ley 19.689, art. 17)
    const fonGarantia = S * 0.00025;     // 0.025% Fondo garantía créditos laborales
    const bseP = S * (sector.bse / 100); // BSE accidentes (variable por sector)
    const totalPatronal = jubilacionP + fonasaP + frlP + fonGarantia + bseP;

    // Aportes del trabajador (a título informativo)
    const jubilacionT = Math.min(S, topeN) * 0.15; // 15% hasta el tope (Ley 16.713, art. 7; Ley 20.130, art. 22)
    const tasaFonasa = tasaFonasaPersonal(S, bpcN, fonasa.conyuge, fonasa.hijos);
    const fonasaT = S * tasaFonasa;
    const frlT = S * 0.001;              // 0.1% FRL
    // IRPF: escala menos 14% u 8% de los aportes personales (sin deducción por hijos: no se pide la cantidad)
    const irpf = irpfDependienteMensual({ nominal: S, bpc: bpcN, aportesPersonales: jubilacionT + fonasaT + frlT }).irpf;
    const totalDescuentos = jubilacionT + fonasaT + frlT + irpf;
    const liquido = S - totalDescuentos;

    // Costo total empleador
    const costoTotal = S + totalPatronal;

    return {
      S, bpcN, topeN, topeado,
      patronal: { jubilacionP, fonasaP, frlP, fonGarantia, bseP, total: totalPatronal },
      trabajador: { jubilacionT, fonasaT, frlT, irpf, total: totalDescuentos, liquido },
      costoTotal,
      sector,
      fonasa: { ...fonasa, tasa: Math.round(tasaFonasa * 1000) / 10 },
    };
  }, [salario, bpc, tope, transicion, sectorIdx, fonasaIdx]);

  return (
    <div className="mx-auto max-w-reading space-y-6">
      <div className="relative pl-4 border-l-2 border-accent">
        <Link href="/calcular" className="font-mono text-xs text-ink-muted hover:text-accent transition-colors">← calculadoras</Link>
        <h1 className="font-mono text-2xl font-bold mt-1" style={{ color: "var(--color-accent)", textShadow: "0 0 12px rgba(var(--accent-c),0.4)" }}>
          Aportes patronales
        </h1>
        <p className="font-mono text-xs text-ink-muted mt-0.5">Costo total empleador — BPS, FONASA, BSE, FRL</p>
      </div>

      <div className="rounded border border-line bg-surface p-4 space-y-4">
        <p className="font-mono text-xs uppercase tracking-widest" style={{ color: "var(--color-cyan)" }}>// datos</p>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="aportes-patronales-1" className={lbl}>Salario nominal mensual ($)</label>
            <input id="aportes-patronales-1" className={inp} type="number" min="0" placeholder="0" value={salario} onChange={e => setSalario(e.target.value)} />
          </div>
          <div>
            <label htmlFor="aportes-patronales-2" className={lbl}>BPC vigente ($)</label>
            <input id="aportes-patronales-2" className={inp} type="number" min="0" placeholder={paraInput(BPC())} value={bpc} onChange={e => setBpc(e.target.value)} />
          </div>
        </div>
        <div>
          <label htmlFor="aportes-patronales-5" className={lbl}>Tope de los aportes jubilatorios ($)</label>
          <input id="aportes-patronales-5" className={inp} type="number" min="0" placeholder={paraInput(TOPE_JUB())} value={tope} onChange={e => setTope(e.target.value)} disabled={transicion} />
          <label className="mt-2 flex items-center gap-2 font-mono text-xs text-ink-muted">
            <input type="checkbox" checked={transicion} onChange={e => setTransicion(e.target.checked)} />
            Régimen de transición (no incorporado al régimen mixto): sin tope
          </label>
        </div>
        <div>
          <label htmlFor="aportes-patronales-3" className={lbl}>Sector de actividad (tasa BSE)</label>
          <select id="aportes-patronales-3" className={inp} value={sectorIdx} onChange={e => setSectorIdx(Number(e.target.value))}>
            {SECTORES.map((s, i) => <option key={i} value={i}>{s.label} ({s.bse}%)</option>)}
          </select>
        </div>
        <div>
          <label htmlFor="aportes-patronales-4" className={lbl}>Categoría FONASA del trabajador</label>
          <select id="aportes-patronales-4" className={inp} value={fonasaIdx} onChange={e => setFonasaIdx(Number(e.target.value))}>
            {FONASA_CATS.map((f, i) => <option key={i} value={i}>{f.label}</option>)}
          </select>
        </div>
      </div>

      <div className="rounded border border-line bg-surface p-4 space-y-1">
        <p className="font-mono text-xs uppercase tracking-widest mb-3" style={{ color: "var(--color-cyan)" }}>// resumen</p>
        {!r ? (
          <p className="font-mono text-xs text-ink-muted">Ingresá el salario para calcular.</p>
        ) : (
          <>
            {[
              ["Salario nominal", fmt(r.S)],
              ["Aportes patronales (total)", fmt(r.patronal.total)],
              ["Salario líquido del trabajador", fmt(r.trabajador.liquido)],
            ].map(([l, v]) => (
              <div key={l} className="flex justify-between items-baseline py-1.5 border-b border-line last:border-0">
                <span className="font-mono text-xs text-ink-muted">{l}</span>
                <span className="font-mono text-sm text-ink">{v}</span>
              </div>
            ))}
            <div className="flex justify-between items-baseline py-2 mt-1 border-t-2 border-accent">
              <span className="font-mono text-xs uppercase tracking-widest font-bold" style={{ color: "var(--color-accent)" }}>Costo total empleador</span>
              <span className="font-mono text-xl font-bold" style={{ color: "var(--color-accent)", textShadow: "0 0 10px rgba(var(--accent-c),0.3)" }}>{fmt(r.costoTotal)}</span>
            </div>

            <button
              onClick={() => setVerDetalle(!verDetalle)}
              className="mt-3 font-mono text-xs text-ink-muted hover:text-accent transition-colors"
            >
              {verDetalle ? "▲ ocultar detalle" : "▼ ver detalle completo"}
            </button>

            {verDetalle && r && (
              <div className="mt-3 space-y-4">
                <div>
                  <p className="font-mono text-xs uppercase tracking-widest mb-2" style={{ color: "var(--color-cyan)" }}>// aportes patronales</p>
                  {[
                    [r.topeado ? `Jubilación (7,5% sobre el tope de $ ${fmtValor(r.topeN)})` : `Jubilación (7,5%)`, r.patronal.jubilacionP],
                    [`FONASA patronal (5%)`, r.patronal.fonasaP],
                    [`BSE accidentes (${r.sector.bse}%)`, r.patronal.bseP],
                    [`FRL patronal (0,10%)`, r.patronal.frlP],
                    [`Fondo de garantía de créditos laborales (0,025%)`, r.patronal.fonGarantia],
                  ].map(([l, v]) => (
                    <div key={l as string} className="flex justify-between items-baseline py-1 border-b border-line last:border-0">
                      <span className="font-mono text-xs text-ink-muted">{l as string}</span>
                      <span className="font-mono text-xs text-ink">{fmt(v as number)}</span>
                    </div>
                  ))}
                </div>
                <div>
                  <p className="font-mono text-xs uppercase tracking-widest mb-2" style={{ color: "var(--color-cyan)" }}>// descuentos del trabajador</p>
                  {[
                    [r.topeado ? `Jubilación (15% sobre el tope de $ ${fmtValor(r.topeN)})` : `Jubilación (15%)`, r.trabajador.jubilacionT],
                    [`FONASA trabajador (${r.fonasa.tasa}%)`, r.trabajador.fonasaT],
                    [`FRL trabajador (0,10%)`, r.trabajador.frlT],
                    [`IRPF estimado (sin deducción por hijos)`, r.trabajador.irpf],
                  ].map(([l, v]) => (
                    <div key={l as string} className="flex justify-between items-baseline py-1 border-b border-line last:border-0">
                      <span className="font-mono text-xs text-ink-muted">{l as string}</span>
                      <span className="font-mono text-xs text-ink">{fmt(v as number)}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </>
        )}
      </div>
      <p className="font-mono text-xs text-ink-muted border-l border-line pl-3">
        Los aportes jubilatorios se calculan hasta el tope: el patronal del 7,5% (Decreto 399/995, art. 48) y el personal del 15%
        (nivel C de la Ley 16.713, art. 7, o nivel B de la Ley 20.130, art. 22; valor del BPS: bps.gub.uy, «Valores actuales»);
        lo que supera el tope es ahorro voluntario del trabajador. Quienes quedaron en el régimen de transición aportan sin tope.
        FONASA, FRL y Fondo de Garantía, sobre el salario entero (Manual de materia gravada del BPS, ed. diciembre 2024).
        No incluye el complemento de cuota mutual (CCM), que se suma cuando los aportes no cubren la cuota. FRL 0,10% de cada parte desde 2019. Tasas BSE aproximadas según sector;
        verificar con BSE (bse.com.uy).
      </p>
    </div>
  );
}
