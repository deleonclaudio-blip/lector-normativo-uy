"use client";
import { useState } from "react";
import Link from "next/link";
import { fmt } from "@/lib/calc";

const inp = "w-full rounded border border-line bg-paper px-3 py-2 font-mono text-sm text-ink focus:outline-none focus:border-accent focus:shadow-[0_0_0_1px_rgba(var(--accent-c),0.2)] transition-all";
const lbl = "block font-mono text-xs uppercase tracking-wide text-ink-muted mb-1";

// Tabla oficial del BPS: Industria y Comercio, empresas unipersonales sin dependientes, vigencia enero 2026
// (bps.gub.uy/6665/industria-y-comercio.html, consultada en diciembre de 2026). Montos mensuales en pesos.
// Columnas de "total": SS 1, SS 15, SS 16, SS 17, SS 2/28/29/30 y no beneficiario del SNS (SS 9/99).
const CATEGORIAS: Array<{ cat: string; bfc: number; gravado: number; totales: [number, number, number, number, number, number] }> = [
  { cat: "1.a", bfc: 11, gravado: 20328, totales: [9502, 8833, 10394, 9725, 5143, 4594] },
  { cat: "2.a", bfc: 15, gravado: 27719, totales: [11173, 10504, 12065, 11396, 6814, 6265] },
  { cat: "3.a", bfc: 20, gravado: 36959, totales: [13261, 12592, 14153, 13484, 8902, 8353] },
  { cat: "4.a", bfc: 25, gravado: 46199, totales: [15349, 14680, 16241, 15572, 10990, 10441] },
  { cat: "5.a", bfc: 30, gravado: 55439, totales: [17437, 16768, 18329, 17660, 13078, 12529] },
  { cat: "6.a", bfc: 36, gravado: 66527, totales: [19944, 19275, 20836, 20167, 15585, 15036] },
  { cat: "7.a", bfc: 42, gravado: 77614, totales: [22449, 21780, 23341, 22672, 18090, 17541] },
  { cat: "8.a", bfc: 48, gravado: 88702, totales: [24955, 24286, 25847, 25178, 20596, 20047] },
  { cat: "9.a", bfc: 54, gravado: 99790, totales: [27461, 26792, 28353, 27684, 23102, 22553] },
  { cat: "10.a", bfc: 60, gravado: 110878, totales: [29967, 29298, 30859, 30190, 25608, 25059] },
];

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
  const c = CATEGORIAS[catIdx];
  const total = c.totales[sitIdx];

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
        <div>
          <label htmlFor="bps-cat" className={lbl}>Categoría de aportación</label>
          <select id="bps-cat" className={inp} value={catIdx} onChange={(e) => setCatIdx(Number(e.target.value))}>
            {CATEGORIAS.map((x, i) => (
              <option key={x.cat} value={i}>{x.cat} categoría — {x.bfc} BFC ({fmt(x.gravado)} gravados)</option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="bps-sit" className={lbl}>Situación ante el FONASA</label>
          <select id="bps-sit" className={inp} value={sitIdx} onChange={(e) => setSitIdx(Number(e.target.value))}>
            {SITUACIONES.map((x, i) => <option key={x} value={i}>{x}</option>)}
          </select>
        </div>
      </div>

      <div className="rounded border border-line bg-surface p-4 space-y-1">
        <p className="font-mono text-xs uppercase tracking-widest mb-3" style={{ color: "var(--color-cyan)" }}>// aporte mensual</p>
        <div className="flex justify-between items-baseline py-1.5 border-b border-line">
          <span className="font-mono text-xs text-ink-muted">Monto gravado ({c.bfc} BFC)</span>
          <span className="font-mono text-sm text-ink">{fmt(c.gravado)}</span>
        </div>
        <div className="flex justify-between items-baseline py-2 mt-1 border-t-2 border-accent">
          <span className="font-mono text-xs uppercase tracking-widest font-bold" style={{ color: "var(--color-accent)" }}>Total a pagar</span>
          <span className="font-mono text-xl font-bold" style={{ color: "var(--color-accent)" }}>{fmt(total)}</span>
        </div>
      </div>
      <p className="font-mono text-xs text-ink-muted border-l border-line pl-3">
        Montos de la tabla oficial del BPS (Industria y Comercio, empresas unipersonales sin dependientes, vigencia enero de 2026),
        consultada en diciembre de 2026. Incluyen aporte jubilatorio, FONASA y FRL. Cambian cada enero con la BFC: verificar en
        bps.gub.uy. Otras afiliaciones (profesionales universitarios, rural, construcción) tienen otras tablas.
      </p>
    </div>
  );
}
