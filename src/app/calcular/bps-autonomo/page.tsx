"use client";
import { useState, useMemo } from "react";
import Link from "next/link";
import { fmt } from "@/lib/calc";

const inp = "w-full rounded border border-line bg-paper px-3 py-2 font-mono text-sm text-ink focus:outline-none focus:border-accent focus:shadow-[0_0_0_1px_rgba(var(--accent-c),0.2)] transition-all";
const lbl = "block font-mono text-xs uppercase tracking-wide text-ink-muted mb-1";

// Fictos BPS autónomo en múltiplos de BPC (aproximados, verificar en bps.gub.uy)
const CATEGORIAS = [
  { label: "Cat. 1 — Ingreso ≤ 1 BPC", ficto: 1 },
  { label: "Cat. 2 — Ingreso 1–2 BPC", ficto: 1.5 },
  { label: "Cat. 3 — Ingreso 2–3 BPC", ficto: 2 },
  { label: "Cat. 4 — Ingreso 3–5 BPC", ficto: 3 },
  { label: "Cat. 5 — Ingreso 5–8 BPC", ficto: 5 },
  { label: "Cat. 6 — Ingreso 8–12 BPC", ficto: 8 },
  { label: "Cat. 7 — Ingreso 12–18 BPC", ficto: 12 },
  { label: "Cat. 8 — Ingreso 18–25 BPC", ficto: 18 },
  { label: "Cat. 9 — Ingreso > 25 BPC", ficto: 25 },
  { label: "Ficto real (ingreso declarado)", ficto: 0 },
];

const FONASA_CATS = [
  { label: "Sin hijos ni cónyuge a cargo", tasa: 3.0 },
  { label: "Con hijos a cargo", tasa: 4.5 },
  { label: "Con cónyuge sin cobertura", tasa: 4.5 },
  { label: "Con hijos y cónyuge a cargo", tasa: 6.0 },
];

export default function BpsAutonomoPage() {
  const [catIdx, setCatIdx] = useState(0);
  const [ingresoReal, setIngresoReal] = useState("");
  const [bpc, setBpc] = useState("6864");
  const [fonasaIdx, setFonasaIdx] = useState(0);

  const r = useMemo(() => {
    const bpcN = parseFloat(bpc) || 6864;
    const cat = CATEGORIAS[catIdx];
    const fonasa = FONASA_CATS[fonasaIdx];

    let base: number;
    if (cat.ficto === 0) {
      base = parseFloat(ingresoReal) || 0;
    } else {
      base = cat.ficto * bpcN;
    }
    if (!base) return null;

    const jubilacion = base * 0.15;
    const fonasaM = base * (fonasa.tasa / 100);
    const frl = base * 0.001;
    const total = jubilacion + fonasaM + frl;

    return { base, jubilacion, fonasaM, frl, total, fonasaTasa: fonasa.tasa };
  }, [catIdx, ingresoReal, bpc, fonasaIdx]);

  const cat = CATEGORIAS[catIdx];

  return (
    <div className="mx-auto max-w-reading space-y-6">
      <div className="relative pl-4 border-l-2 border-accent">
        <Link href="/calcular" className="font-mono text-xs text-ink-muted hover:text-accent transition-colors">← calculadoras</Link>
        <h1 className="font-mono text-2xl font-bold mt-1" style={{ color: "var(--color-accent)", textShadow: "0 0 12px rgba(var(--accent-c),0.4)" }}>
          BPS autónomo
        </h1>
        <p className="font-mono text-xs text-ink-muted mt-0.5">Aportes del trabajador no dependiente — jubilación + FONASA + FRL</p>
      </div>

      <div className="rounded border border-line bg-surface p-4 space-y-4">
        <p className="font-mono text-xs uppercase tracking-widest" style={{ color: "var(--color-cyan)" }}>// datos</p>
        <div>
          <label htmlFor="bps-autonomo-1" className={lbl}>BPC vigente ($)</label>
          <input id="bps-autonomo-1" className={inp} type="number" min="0" value={bpc} onChange={e => setBpc(e.target.value)} />
        </div>
        <div>
          <label htmlFor="bps-autonomo-2" className={lbl}>Categoría de ficto</label>
          <select id="bps-autonomo-2" className={inp} value={catIdx} onChange={e => setCatIdx(Number(e.target.value))}>
            {CATEGORIAS.map((c, i) => <option key={i} value={i}>{c.label}</option>)}
          </select>
        </div>
        {cat.ficto === 0 && (
          <div>
            <label htmlFor="bps-autonomo-3" className={lbl}>Ingreso declarado mensual ($)</label>
            <input id="bps-autonomo-3" className={inp} type="number" min="0" placeholder="0" value={ingresoReal} onChange={e => setIngresoReal(e.target.value)} />
          </div>
        )}
        <div>
          <label htmlFor="bps-autonomo-4" className={lbl}>Categoría FONASA</label>
          <select id="bps-autonomo-4" className={inp} value={fonasaIdx} onChange={e => setFonasaIdx(Number(e.target.value))}>
            {FONASA_CATS.map((f, i) => <option key={i} value={i}>{f.label} ({f.tasa}%)</option>)}
          </select>
        </div>
      </div>

      <div className="rounded border border-line bg-surface p-4 space-y-1">
        <p className="font-mono text-xs uppercase tracking-widest mb-3" style={{ color: "var(--color-cyan)" }}>// aportes mensuales</p>
        {!r ? (
          <p className="font-mono text-xs text-ink-muted">Seleccioná categoría e ingresá los datos.</p>
        ) : (
          <>
            {[
              ["Base de cálculo (ficto)", fmt(r.base)],
              ["Jubilación (15%)", fmt(r.jubilacion)],
              [`FONASA (${r.fonasaTasa}%)`, fmt(r.fonasaM)],
              ["FRL (0.1%)", fmt(r.frl)],
            ].map(([l, v]) => (
              <div key={l} className="flex justify-between items-baseline py-1.5 border-b border-line last:border-0">
                <span className="font-mono text-xs text-ink-muted">{l}</span>
                <span className="font-mono text-sm text-ink">{v}</span>
              </div>
            ))}
            <div className="flex justify-between items-baseline py-2 mt-1 border-t-2 border-accent">
              <span className="font-mono text-xs uppercase tracking-widest font-bold" style={{ color: "var(--color-accent)" }}>Total aportes</span>
              <span className="font-mono text-xl font-bold" style={{ color: "var(--color-accent)", textShadow: "0 0 10px rgba(var(--accent-c),0.3)" }}>{fmt(r.total)}</span>
            </div>
          </>
        )}
      </div>
      <p className="font-mono text-xs text-ink-muted border-l border-line pl-3">
        Fictos orientativos. Verificar categoría y montos actualizados en bps.gub.uy/autonomos.
      </p>
    </div>
  );
}
