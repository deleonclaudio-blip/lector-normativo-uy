"use client";
import { useState, useMemo } from "react";
import Link from "next/link";
import { fmt } from "@/lib/calc";

interface Inputs { patrimonio: string; hijos: string; conyuge: boolean; }

function calc(i: Inputs) {
  const pat = parseFloat(i.patrimonio) || 0;
  const hijos = Math.max(0, parseInt(i.hijos) || 0);
  if (!pat) return null;

  // Código Civil art. 889 y ss.
  // Legítima = 1/2 del patrimonio hereditario cuando hay legitimarios
  // Con cónyuge e hijos: legítima conyugal + legítima descendientes
  // Porción disponible: 1/2 del acervo

  const legitimaTotal = pat * 0.5;
  const disponible = pat * 0.5;

  let cuotaConyuge = 0;
  let cuotaHijoPorCabeza = 0;

  if (i.conyuge && hijos > 0) {
    // Cónyuge concurre con hijos: cuota del cónyuge = cuota de un hijo (art. 1024 CC)
    const partes = hijos + 1; // hijos + cónyuge
    cuotaConyuge = legitimaTotal / partes;
    cuotaHijoPorCabeza = legitimaTotal / partes;
  } else if (i.conyuge && hijos === 0) {
    cuotaConyuge = legitimaTotal;
  } else if (hijos > 0) {
    cuotaHijoPorCabeza = legitimaTotal / hijos;
  }

  return { legitimaTotal, disponible, cuotaConyuge, cuotaHijoPorCabeza, hijos, tieneConyuge: i.conyuge };
}

const inp = "w-full rounded border border-line bg-paper px-3 py-2 font-mono text-sm text-ink focus:outline-none focus:border-accent focus:shadow-[0_0_0_1px_rgba(var(--accent-c),0.2)] transition-all";
const lbl = "block font-mono text-xs uppercase tracking-wide text-ink-muted mb-1";

export default function SucesionPage() {
  const [s, setS] = useState<Inputs>({ patrimonio: "", hijos: "1", conyuge: false });
  const r = useMemo(() => calc(s), [s]);

  return (
    <div className="mx-auto max-w-reading space-y-6">
      <div className="relative pl-4 border-l-2 border-accent">
        <Link href="/calcular" className="font-mono text-xs text-ink-muted hover:text-accent transition-colors">← calculadoras</Link>
        <h1 className="font-mono text-2xl font-bold mt-1" style={{ color: "var(--color-accent)", textShadow: "0 0 12px rgba(var(--accent-c),0.4)" }}>
          Sucesión
        </h1>
        <p className="font-mono text-xs text-ink-muted mt-0.5">Legítima y porción disponible — Código Civil art. 889</p>
      </div>

      <div className="rounded border border-line bg-surface p-4 space-y-4">
        <p className="font-mono text-xs uppercase tracking-widest" style={{ color: "var(--color-cyan)" }}>// datos</p>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="sucesion-1" className={lbl}>Patrimonio hereditario ($)</label>
            <input id="sucesion-1" className={inp} type="number" min="0" placeholder="0" value={s.patrimonio} onChange={e => setS(p => ({ ...p, patrimonio: e.target.value }))} />
          </div>
          <div>
            <label htmlFor="sucesion-2" className={lbl}>Número de hijos</label>
            <input id="sucesion-2" className={inp} type="number" min="0" placeholder="0" value={s.hijos} onChange={e => setS(p => ({ ...p, hijos: e.target.value }))} />
          </div>
        </div>
        <label className="flex items-center gap-2 cursor-pointer">
          <input type="checkbox" checked={s.conyuge} onChange={e => setS(p => ({ ...p, conyuge: e.target.checked }))} className="accent-accent" />
          <span className="font-mono text-xs text-ink-muted">Hay cónyuge/concubino supérstite</span>
        </label>
      </div>

      <div className="rounded border border-line bg-surface p-4 space-y-1">
        <p className="font-mono text-xs uppercase tracking-widest mb-3" style={{ color: "var(--color-cyan)" }}>// partición</p>
        {!r ? (
          <p className="font-mono text-xs text-ink-muted">Completá el patrimonio para ver el cálculo.</p>
        ) : (
          <>
            {[
              ["Patrimonio hereditario", fmt(parseFloat(s.patrimonio) || 0)],
              ["Legítima total (1/2)", fmt(r.legitimaTotal)],
              r.tieneConyuge && r.cuotaConyuge > 0 && ["Cuota del cónyuge (en legítima)", fmt(r.cuotaConyuge)],
              r.hijos > 0 && r.cuotaHijoPorCabeza > 0 && [`Cuota por hijo (${r.hijos} hijos)`, fmt(r.cuotaHijoPorCabeza)],
              ["Porción disponible (1/2)", fmt(r.disponible)],
            ].filter((x): x is string[] => !!x).map(([l, v]) => (
              <div key={l as string} className="flex justify-between items-baseline py-1.5 border-b border-line last:border-0">
                <span className="font-mono text-xs text-ink-muted">{l as string}</span>
                <span className="font-mono text-sm text-ink">{v as string}</span>
              </div>
            ))}
          </>
        )}
      </div>
      <p className="font-mono text-xs text-ink-muted border-l border-line pl-3">
        Legítima = 1/2 del acervo hereditario. Cuando concurren cónyuge e hijos, el cónyuge recibe una cuota igual a la de un hijo (art. 1024 CC). No incluye gananciales ni deudas de la herencia.
      </p>
    </div>
  );
}
