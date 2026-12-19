"use client";
import { useState, useMemo } from "react";
import Link from "next/link";
import { fmt } from "@/lib/calc";

interface Inputs { patrimonio: string; hijos: string; conyuge: boolean; ascendientes: boolean; }

function fraccionLegitimaria(n: number): [number, string] {
  if (n <= 0) return [0, "—"];
  if (n === 1) return [1 / 2, "1/2"];
  if (n === 2) return [2 / 3, "2/3"];
  return [3 / 4, "3/4"];
}

function calc(i: Inputs) {
  const pat = parseFloat(i.patrimonio) || 0;
  const hijos = Math.max(0, parseInt(i.hijos) || 0);
  if (!pat) return null;

  if (hijos > 0) {
    // Art. 887: 1 hijo 1/2, 2 hijos 2/3, 3 o más 3/4. Art. 881: el cónyuge con derecho
    // a porción conyugal se cuenta entre los hijos y recibe la legítima rigorosa de un hijo.
    const n = hijos + (i.conyuge ? 1 : 0);
    const [f, fTxt] = fraccionLegitimaria(n);
    const porcion = pat * f;
    const cuota = porcion / n;
    return { modo: "desc" as const, porcion, fTxt, cuotaHijo: cuota, pc: i.conyuge ? cuota : 0, legAsc: 0, disponible: pat - porcion, hijos };
  }
  // Sin descendientes: ascendientes, legítima de la mitad (art. 887); porción conyugal, un cuarto (art. 881)
  const legAsc = i.ascendientes ? pat / 2 : 0;
  const pc = i.conyuge ? pat / 4 : 0;
  return { modo: "sin" as const, porcion: legAsc, fTxt: i.ascendientes ? "1/2" : "—", cuotaHijo: 0, pc, legAsc, disponible: Math.max(0, pat - legAsc - pc), hijos };
}

const inp = "w-full rounded border border-line bg-paper px-3 py-2 font-mono text-sm text-ink focus:outline-none focus:border-accent focus:shadow-[0_0_0_1px_rgba(var(--accent-c),0.2)] transition-all";
const lbl = "block font-mono text-xs uppercase tracking-wide text-ink-muted mb-1";

export default function SucesionPage() {
  const [s, setS] = useState<Inputs>({ patrimonio: "", hijos: "1", conyuge: false, ascendientes: false });
  const r = useMemo(() => calc(s), [s]);

  return (
    <div className="mx-auto max-w-reading space-y-6">
      <div className="relative pl-4 border-l-2 border-accent">
        <Link href="/calcular" className="font-mono text-xs text-ink-muted hover:text-accent transition-colors">← calculadoras</Link>
        <h1 className="font-mono text-2xl font-bold mt-1" style={{ color: "var(--color-accent)", textShadow: "0 0 12px rgba(var(--accent-c),0.4)" }}>
          Sucesión
        </h1>
        <p className="font-mono text-xs text-ink-muted mt-0.5">Legítimas, porción conyugal y porción disponible — Código Civil arts. 874-887</p>
      </div>

      <div className="rounded border border-line bg-surface p-4 space-y-4">
        <p className="font-mono text-xs uppercase tracking-widest" style={{ color: "var(--color-cyan)" }}>// datos</p>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="sucesion-1" className={lbl}>Acervo líquido ($)</label>
            <input id="sucesion-1" className={inp} type="number" min="0" placeholder="0" value={s.patrimonio} onChange={e => setS(p => ({ ...p, patrimonio: e.target.value }))} />
          </div>
          <div>
            <label htmlFor="sucesion-2" className={lbl}>Número de hijos</label>
            <input id="sucesion-2" className={inp} type="number" min="0" placeholder="0" value={s.hijos} onChange={e => setS(p => ({ ...p, hijos: e.target.value }))} />
          </div>
        </div>
        <label className="flex items-center gap-2 cursor-pointer">
          <input type="checkbox" checked={s.conyuge} onChange={e => setS(p => ({ ...p, conyuge: e.target.checked }))} className="accent-accent" />
          <span className="font-mono text-xs text-ink-muted">Cónyuge supérstite con derecho a porción conyugal (carece de lo necesario, art. 874)</span>
        </label>
        {(parseInt(s.hijos) || 0) === 0 && (
          <label className="flex items-center gap-2 cursor-pointer">
            <input type="checkbox" checked={s.ascendientes} onChange={e => setS(p => ({ ...p, ascendientes: e.target.checked }))} className="accent-accent" />
            <span className="font-mono text-xs text-ink-muted">Hay ascendientes</span>
          </label>
        )}
      </div>

      <div className="rounded border border-line bg-surface p-4 space-y-1">
        <p className="font-mono text-xs uppercase tracking-widest mb-3" style={{ color: "var(--color-cyan)" }}>// partición</p>
        {!r ? (
          <p className="font-mono text-xs text-ink-muted">Completá el patrimonio para ver el cálculo.</p>
        ) : (
          <>
            {[
              ["Acervo líquido", fmt(parseFloat(s.patrimonio) || 0)],
              r.modo === "desc" && [`Porción legitimaria (${r.fTxt})`, fmt(r.porcion)],
              r.modo === "desc" && [`Legítima rigorosa por hijo (${r.hijos})`, fmt(r.cuotaHijo)],
              r.modo === "sin" && r.legAsc > 0 && ["Legítima de los ascendientes (1/2)", fmt(r.legAsc)],
              r.pc > 0 && [r.modo === "desc" ? "Porción conyugal (= legítima de un hijo)" : "Porción conyugal (1/4)", fmt(r.pc)],
              ["Porción disponible", fmt(r.disponible)],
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
        Código Civil. Art. 887: con un hijo la porción legitimaria es la mitad; con dos, dos tercios; con tres o más, tres cuartos, dividida por partes iguales; sin descendientes, la mitad para los ascendientes. El cónyuge no es legitimario (art. 885): tiene porción conyugal sólo si carece de lo necesario (art. 874); con descendientes se lo cuenta entre los hijos y recibe la legítima rigorosa de uno; en los demás órdenes, la cuarta parte (art. 881). A ella se imputan sus bienes y su mitad de gananciales (arts. 878-879). Partir del acervo líquido, una vez liquidada la sociedad conyugal y pagadas las deudas. No calcula mejoras, colaciones, derecho real de habitación (art. 881-1) ni sucesión intestada.
      </p>
    </div>
  );
}
