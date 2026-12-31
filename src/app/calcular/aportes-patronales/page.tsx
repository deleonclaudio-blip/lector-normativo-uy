"use client";
import { useState } from "react";
import Link from "next/link";
import { AvisoEscalas, CampoBpc, CampoTope, CamposAportes, NOTA_TOPE, useAportes, useBpc, useTopeJub } from "@/components/Valores";
import { fmt, irpfDependienteMensual, pos } from "@/lib/calc";
import { fmtValor } from "@/lib/valores";

const inp = "w-full rounded border border-line bg-paper px-3 py-2 font-mono text-sm text-ink focus:outline-none focus:border-accent focus:shadow-[0_0_0_1px_rgba(var(--accent-c),0.2)] transition-all";
const lbl = "block font-mono text-xs uppercase tracking-wide text-ink-muted mb-1";

const pct = (x: number) => `${(x * 100).toLocaleString("es-UY", { maximumFractionDigits: 3 })}%`;

// Situación familiar para el FONASA personal (la tasa sale de la tabla del BPS según el sueldo)
const FONASA_CATS = [
  { label: "Sin cónyuge ni hijos a cargo", conyuge: false, hijos: false },
  { label: "Con hijos a cargo", conyuge: false, hijos: true },
  { label: "Con cónyuge a cargo, sin hijos", conyuge: true, hijos: false },
  { label: "Con cónyuge e hijos a cargo", conyuge: true, hijos: true },
];

export default function AportesPatronalesPage() {
  const [salario, setSalario] = useState("");
  const b = useBpc();
  const a = useAportes(b.fecha);
  const t = a.tasas;
  const [bse, setBse] = useState(""); // la fija la póliza de cada empresa: no hay una tasa oficial por sector
  const [fonasaIdx, setFonasaIdx] = useState(0);
  const tope = useTopeJub(b.fecha, pos(salario) || 0);
  const [verDetalle, setVerDetalle] = useState(false);

  const calcular = () => {
    const S = pos(salario) || 0;
    const bpcN = b.bpc;
    const tasaBse = pos(bse) / 100;
    const baseJub = tope.base;
    if (!S || !bpcN || !t || !(tasaBse >= 0) || baseJub === null) return null;

    const fonasa = FONASA_CATS[fonasaIdx];

    // Aportes patronales (% sobre salario nominal)
    const jubilacionP = baseJub * t.jubilatorioPatronal; // los demás, sobre el salario entero
    const fonasaP = S * t.fonasaPatronal;
    const frlP = S * t.frlPatronal;
    const fonGarantia = S * t.garantia; // Fondo de garantía de créditos laborales
    const bseP = S * tasaBse; // BSE accidentes
    const totalPatronal = jubilacionP + fonasaP + frlP + fonGarantia + bseP;

    // Aportes del trabajador (a título informativo)
    const jubilacionT = baseJub * t.jubilatorio;
    const tasaFonasa = t.fonasaPersonal(S, bpcN, fonasa.conyuge, fonasa.hijos);
    const fonasaT = S * tasaFonasa;
    const frlT = S * t.frl;
    // IRPF: escala menos 14% u 8% de los aportes personales (sin deducción por hijos: no se pide la cantidad)
    const irpf = irpfDependienteMensual({ nominal: S, bpc: bpcN, aportesPersonales: jubilacionT + fonasaT + frlT }).irpf;
    const totalDescuentos = jubilacionT + fonasaT + frlT + irpf;
    const liquido = S - totalDescuentos;

    // Costo total empleador
    const costoTotal = S + totalPatronal;

    return {
      S, t,
      patronal: { jubilacionP, fonasaP, frlP, fonGarantia, bseP, total: totalPatronal },
      trabajador: { jubilacionT, fonasaT, frlT, irpf, total: totalDescuentos, liquido },
      costoTotal,
      tasaBse,
      tasaFonasa,
    };
  };
  const r = calcular();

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
          <CampoBpc id="aportes-patronales-2" b={b} />
        </div>
        <CamposAportes id="aportes-patronales-tasas" a={a} />
        <CampoTope id="aportes-patronales-5" t={tope} />
        <AvisoEscalas fecha={b.fecha} />
        <div>
          <label htmlFor="aportes-patronales-3" className={lbl}>Tasa del seguro de accidentes, BSE (%)</label>
          <input id="aportes-patronales-3" className={inp} type="number" min="0" max="100" step="any" value={bse} onChange={e => setBse(e.target.value)} />
          <p className="font-mono text-xs text-ink-muted mt-1">Está en la póliza de la empresa. Escribí 0 para ver el costo sin el seguro.</p>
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
          <p className="font-mono text-xs text-ink-muted">{!b.bpc ? "Falta la BPC: completala para calcular." : !t ? "Faltan las tasas de aportes: completalas para calcular." : tope.base === null ? "Falta el tope jubilatorio: completalo para calcular." : "Ingresá el salario y la tasa del BSE para calcular."}</p>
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
                    [`Jubilación (${pct(r.t.jubilatorioPatronal)}${tope.topeado ? ` sobre el tope de $ ${fmtValor(tope.tope)}` : ""})`, r.patronal.jubilacionP],
                    [`FONASA patronal (${pct(r.t.fonasaPatronal)})`, r.patronal.fonasaP],
                    [`BSE accidentes (${pct(r.tasaBse)})`, r.patronal.bseP],
                    [`FRL patronal (${pct(r.t.frlPatronal)})`, r.patronal.frlP],
                    [`Fondo garantía (${pct(r.t.garantia)})`, r.patronal.fonGarantia],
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
                    [`Jubilación (${pct(r.t.jubilatorio)}${tope.topeado ? ` sobre el tope de $ ${fmtValor(tope.tope)}` : ""})`, r.trabajador.jubilacionT],
                    [`FONASA trabajador (${pct(r.tasaFonasa)})`, r.trabajador.fonasaT],
                    [`FRL trabajador (${pct(r.t.frl)})`, r.trabajador.frlT],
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
      <p className="nota-calc">
        La tasa del BSE depende de la actividad y de la póliza (bse.com.uy). {NOTA_TOPE}
        No incluye el complemento de cuota mutual (CCM), que se suma cuando los aportes no cubren la cuota.
      </p>
    </div>
  );
}
