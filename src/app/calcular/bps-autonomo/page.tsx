"use client";
import { useState } from "react";
import Link from "next/link";
import { CampoFecha, fechaCorta, Fuente, useFechaCalculo } from "@/components/Valores";
import { fmt, pos } from "@/lib/calc";
import { UNIPERSONAL, valorEn } from "@/lib/valores";

const inp = "w-full rounded border border-line bg-paper px-3 py-2 font-mono text-sm text-ink focus:outline-none focus:border-accent focus:shadow-[0_0_0_1px_rgba(var(--accent-c),0.2)] transition-all";
const lbl = "block font-mono text-xs uppercase tracking-wide text-ink-muted mb-1";

// Orden de las columnas de la tabla (lib/valores.ts)
const SITUACIONES = [
  "Sin cónyuge, con hijos (SS 1)",
  "Sin cónyuge ni hijos (SS 15)",
  "Con cónyuge e hijos (SS 16)",
  "Con cónyuge, sin hijos (SS 17)",
  "Ya aporta al FONASA por un empleo dependiente (SS 2, 28, 29 y 30)",
  "No beneficiario del SNS (SS 9 o 99)",
];

export default function BpsAutonomoPage() {
  const [catIdx, setCatIdx] = useState(1);
  const [sitIdx, setSitIdx] = useState(1);
  const [fecha, setFecha] = useFechaCalculo();
  const [escrito, setEscrito] = useState({ fecha: "", total: "" });
  const tabla = valorEn(UNIPERSONAL, fecha);
  const c = tabla?.valor[catIdx];
  const manual = escrito.fecha === fecha ? escrito.total : ""; // lo escrito vale solo para esa fecha
  const total = c ? c.totales[sitIdx] : pos(manual) || 0;

  return (
    <div className="mx-auto max-w-reading space-y-6">
      <div className="relative pl-4 border-l-2 border-accent">
        <Link href="/calcular" className="font-mono text-xs text-ink-muted hover:text-accent transition-colors">← calculadoras</Link>
        <h1 className="font-mono text-2xl font-bold mt-1" style={{ color: "var(--color-accent)" }}>
          BPS unipersonal
        </h1>
        <p className="font-mono text-xs text-ink-muted mt-0.5">Aporte mensual de una empresa unipersonal sin dependientes — Industria y Comercio</p>
      </div>

      <div className="rounded border border-line bg-surface p-4 space-y-4">
        <p className="font-mono text-xs uppercase tracking-widest" style={{ color: "var(--color-cyan)" }}>// datos</p>
        <CampoFecha id="bps-fecha" label="Mes de cargo (cualquier día)" fecha={fecha} setFecha={setFecha} />
        {fecha && !tabla && (
          <div>
            <p role="status" className="font-mono text-xs text-ink border-l-2 border-accent pl-3 mb-3">
              Falta la tabla del BPS para el {fechaCorta(fecha)}: no hay una revisada. Buscá tu categoría y situación en{" "}
              <a href="https://www.bps.gub.uy/6665/industria-y-comercio.html" target="_blank" rel="noreferrer" className="underline hover:text-accent">bps.gub.uy</a> y escribí el total.
            </p>
            <label htmlFor="bps-manual" className={lbl}>Total según la tabla del BPS ($)</label>
            <input id="bps-manual" className={inp} type="number" min="0" value={manual} onChange={(e) => setEscrito({ fecha, total: e.target.value })} />
          </div>
        )}
        {tabla && <><div>
          <label htmlFor="bps-cat" className={lbl}>Categoría de aportación</label>
          <select id="bps-cat" className={inp} value={catIdx} onChange={(e) => setCatIdx(Number(e.target.value))}>
            {tabla.valor.map((x, i) => (
              <option key={x.cat} value={i}>{x.cat} categoría — {x.bfc} BFC ({fmt(x.gravado)} gravados)</option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="bps-sit" className={lbl}>Situación ante el FONASA</label>
          <select id="bps-sit" className={inp} value={sitIdx} onChange={(e) => setSitIdx(Number(e.target.value))}>
            {SITUACIONES.map((x, i) => <option key={x} value={i}>{x}</option>)}
          </select>
        </div></>}
      </div>

      <div className="rounded border border-line bg-surface p-4 space-y-1">
        <p className="font-mono text-xs uppercase tracking-widest mb-3" style={{ color: "var(--color-cyan)" }}>// aporte mensual</p>
        {c && <div className="flex justify-between items-baseline py-1.5 border-b border-line">
          <span className="font-mono text-xs text-ink-muted">Monto gravado ({c.bfc} BFC)</span>
          <span className="font-mono text-sm text-ink">{fmt(c.gravado)}</span>
        </div>}
        {!total ? <p className="font-mono text-xs text-ink-muted">Falta el valor para esa fecha: completalo para ver el aporte.</p> : <div className="flex justify-between items-baseline py-2 mt-1 border-t-2 border-accent">
          <span className="font-mono text-xs uppercase tracking-widest font-bold" style={{ color: "var(--color-accent)" }}>Total a pagar</span>
          <span className="font-mono text-xl font-bold" style={{ color: "var(--color-accent)" }}>{fmt(total)}</span>
        </div>}
      </div>
      <p className="nota-calc">
        Montos de la tabla oficial del BPS (Industria y Comercio, empresas unipersonales sin dependientes){tabla && <>: <Fuente v={tabla} /></>}. Incluyen aporte jubilatorio, FONASA y FRL. Cambian cada enero con la BFC: verificar en
        bps.gub.uy. Otras afiliaciones (profesionales universitarios, rural, construcción) tienen otras tablas.
      </p>
    </div>
  );
}
