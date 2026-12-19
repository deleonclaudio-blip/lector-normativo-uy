"use client";
import { useState, useMemo } from "react";
import Link from "next/link";
import { fmt } from "@/lib/calc";

// Basado en aranceles TAF (Tribunal de Apelaciones en lo Civil) y práctica habitual
// Porcentajes orientativos sobre el quantum
const MATERIAS = [
  { id: "civil_patrimonial", label: "Civil patrimonial", pctMin: 0.08, pctSug: 0.12, pctMax: 0.20 },
  { id: "laboral", label: "Laboral", pctMin: 0.10, pctSug: 0.15, pctMax: 0.25 },
  { id: "familiar", label: "Familia / sucesiones", pctMin: 0.08, pctSug: 0.12, pctMax: 0.18 },
  { id: "penal", label: "Penal (defensa)", pctMin: 0.06, pctSug: 0.10, pctMax: 0.20 },
  { id: "contencioso", label: "Contencioso administrativo", pctMin: 0.08, pctSug: 0.12, pctMax: 0.20 },
  { id: "concursal", label: "Concursal", pctMin: 0.05, pctSug: 0.08, pctMax: 0.15 },
];

const ETAPAS = [
  { id: "primera", label: "Primera instancia", factor: 1.0 },
  { id: "apelacion", label: "Apelación", factor: 0.5 },
  { id: "casacion", label: "Casación / SCJ", factor: 0.4 },
  { id: "ejecucion", label: "Ejecución de sentencia", factor: 0.5 },
];

interface Inputs { materia: string; etapa: string; quantum: string; bpc: string; }

function calc(i: Inputs) {
  const q = parseFloat(i.quantum) || 0;
  const bpc = parseFloat(i.bpc) || 6864;
  const mat = MATERIAS.find(m => m.id === i.materia) ?? MATERIAS[0];
  const etapa = ETAPAS.find(e => e.id === i.etapa) ?? ETAPAS[0];
  if (!q) return null;

  // Mínimo en BPC (orientativo: 10 BPC por etapa)
  const minBpc = 10 * bpc * etapa.factor;

  const minHon = Math.max(minBpc, q * mat.pctMin * etapa.factor);
  const sugHon = Math.max(minBpc, q * mat.pctSug * etapa.factor);
  const maxHon = Math.max(minBpc, q * mat.pctMax * etapa.factor);
  const iva = sugHon * 0.22;

  return { minHon, sugHon, maxHon, iva, sugConIva: sugHon + iva };
}

const inp = "w-full rounded border border-line bg-paper px-3 py-2 font-mono text-sm text-ink focus:outline-none focus:border-accent focus:shadow-[0_0_0_1px_rgba(var(--accent-c),0.2)] transition-all";
const lbl = "block font-mono text-xs uppercase tracking-wide text-ink-muted mb-1";

export default function HonorariosPage() {
  const [s, setS] = useState<Inputs>({ materia: "civil_patrimonial", etapa: "primera", quantum: "", bpc: "6864" });
  const r = useMemo(() => calc(s), [s]);

  return (
    <div className="mx-auto max-w-reading space-y-6">
      <div className="relative pl-4 border-l-2 border-accent">
        <Link href="/calcular" className="font-mono text-xs text-ink-muted hover:text-accent transition-colors">← calculadoras</Link>
        <h1 className="font-mono text-2xl font-bold mt-1" style={{ color: "var(--color-accent)", textShadow: "0 0 12px rgba(var(--accent-c),0.4)" }}>
          Honorarios profesionales
        </h1>
        <p className="font-mono text-xs text-ink-muted mt-0.5">Escala arancelaria orientativa</p>
      </div>

      <div className="rounded border border-line bg-surface p-4 space-y-4">
        <p className="font-mono text-xs uppercase tracking-widest" style={{ color: "var(--color-cyan)" }}>// datos</p>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="honorarios-1" className={lbl}>Materia</label>
            <select id="honorarios-1" className={inp} value={s.materia} onChange={e => setS(p => ({ ...p, materia: e.target.value }))}>
              {MATERIAS.map(m => <option key={m.id} value={m.id}>{m.label}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="honorarios-2" className={lbl}>Etapa procesal</label>
            <select id="honorarios-2" className={inp} value={s.etapa} onChange={e => setS(p => ({ ...p, etapa: e.target.value }))}>
              {ETAPAS.map(e => <option key={e.id} value={e.id}>{e.label}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="honorarios-3" className={lbl}>Quantum / monto reclamado ($)</label>
            <input id="honorarios-3" className={inp} type="number" min="0" placeholder="0" value={s.quantum} onChange={e => setS(p => ({ ...p, quantum: e.target.value }))} />
          </div>
          <div>
            <label htmlFor="honorarios-4" className={lbl}>BPC vigente ($)</label>
            <input id="honorarios-4" className={inp} type="number" min="0" placeholder="6864" value={s.bpc} onChange={e => setS(p => ({ ...p, bpc: e.target.value }))} />
          </div>
        </div>
      </div>

      <div className="rounded border border-line bg-surface p-4 space-y-1">
        <p className="font-mono text-xs uppercase tracking-widest mb-3" style={{ color: "var(--color-cyan)" }}>// rango honorarios</p>
        {!r ? (
          <p className="font-mono text-xs text-ink-muted">Ingresá el quantum para ver el rango.</p>
        ) : (
          <>
            {[
              ["Mínimo", fmt(r.minHon)],
              ["Sugerido", fmt(r.sugHon)],
              ["Máximo", fmt(r.maxHon)],
              ["IVA (22%) sobre sugerido", fmt(r.iva)],
            ].map(([l, v]) => (
              <div key={l} className="flex justify-between items-baseline py-1.5 border-b border-line last:border-0">
                <span className="font-mono text-xs text-ink-muted">{l}</span>
                <span className="font-mono text-sm text-ink">{v}</span>
              </div>
            ))}
            <div className="flex justify-between items-baseline py-2 mt-1 border-t-2 border-accent">
              <span className="font-mono text-xs uppercase tracking-widest font-bold" style={{ color: "var(--color-accent)" }}>Sugerido + IVA</span>
              <span className="font-mono text-xl font-bold" style={{ color: "var(--color-accent)", textShadow: "0 0 10px rgba(var(--accent-c),0.3)" }}>{fmt(r.sugConIva)}</span>
            </div>
          </>
        )}
      </div>
      <p className="font-mono text-xs text-ink-muted border-l border-line pl-3">
        Escala orientativa. Los aranceles del Colegio de Abogados del Uruguay son la referencia vinculante. Los porcentajes varían por laudo y categoría.
      </p>
    </div>
  );
}
