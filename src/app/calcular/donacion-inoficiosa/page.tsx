"use client";
import { useState, useMemo } from "react";
import Link from "next/link";
import { fmt, fmtN } from "@/lib/calc";
import { calcularDonacion } from "@/lib/donacion";

const inp = "w-full rounded border border-line bg-paper px-3 py-2 font-mono text-sm text-ink focus:outline-none focus:border-accent focus:shadow-[0_0_0_1px_rgba(var(--accent-c),0.2)] transition-all";
const lbl = "block font-mono text-xs uppercase tracking-wide text-ink-muted mb-1";

export default function DonacionInoficiosaPage() {
  const [patrimonio, setPatrimonio] = useState("");
  const [donacion, setDonacion] = useState("");
  const [hijos, setHijos] = useState("");
  const [ascendientes, setAscendientes] = useState(false);

  const r = useMemo(() => calcularDonacion({ patrimonio, donacion, hijos, ascendientes }), [patrimonio, donacion, hijos, ascendientes]);

  return (
    <div className="mx-auto max-w-reading space-y-6">
      <div className="relative pl-4 border-l-2 border-accent">
        <Link href="/calcular" className="font-mono text-xs text-ink-muted hover:text-accent transition-colors">← calculadoras</Link>
        <h1 className="font-mono text-2xl font-bold mt-1" style={{ color: "var(--color-accent)", textShadow: "0 0 12px rgba(var(--accent-c),0.4)" }}>
          Donación inoficiosa
        </h1>
        <p className="font-mono text-xs text-ink-muted mt-0.5">Código Civil arts. 887, 889 y 890</p>
      </div>

      <div className="rounded border border-line bg-surface p-4 space-y-4">
        <p className="font-mono text-xs uppercase tracking-widest" style={{ color: "var(--color-cyan)" }}>// datos del donante</p>
        <div>
          <label htmlFor="donacion-inoficiosa-1" className={lbl}>Líquido hereditario, sin la donación ($)</label>
          <input id="donacion-inoficiosa-1" className={inp} type="number" min="0" value={patrimonio} onChange={e => setPatrimonio(e.target.value)} />
          <p className="font-mono text-xs text-ink-muted mt-1">Bienes que quedaron a la muerte del donante menos las deudas. Si no quedó nada, poné 0.</p>
        </div>
        <div>
          <label htmlFor="donacion-inoficiosa-2" className={lbl}>Valor de la donación ($)</label>
          <input id="donacion-inoficiosa-2" className={inp} type="number" min="0" value={donacion} onChange={e => setDonacion(e.target.value)} />
          <p className="font-mono text-xs text-ink-muted mt-1">El que tenía al donarse, en UR (art. 1108), pasado a pesos de la misma fecha que el líquido.</p>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="donacion-inoficiosa-3" className={lbl}>Número de hijos / descendientes</label>
            <input id="donacion-inoficiosa-3" className={inp} type="number" min="0" max="20" value={hijos} onChange={e => setHijos(e.target.value)} />
          </div>
          <div className="flex items-end pb-0.5">
            <label className="flex items-center gap-2 cursor-pointer">
              <input type="checkbox" checked={ascendientes} onChange={e => setAscendientes(e.target.checked)}
                className="w-4 h-4 rounded border-line accent-current" style={{ accentColor: "var(--color-accent)" }} />
              <span className="font-mono text-xs text-ink-muted uppercase tracking-wide">Sin hijos, con ascendientes</span>
            </label>
          </div>
        </div>
      </div>

      <div className="rounded border border-line bg-surface p-4 space-y-1">
        <p className="font-mono text-xs uppercase tracking-widest mb-3" style={{ color: "var(--color-cyan)" }}>// resultado</p>
        {!r ? (
          <p className="font-mono text-xs text-ink-muted">Completá el líquido hereditario (puede ser 0), la donación y el número de hijos (0 si no hay).</p>
        ) : (
          <>
            <div className="flex justify-between items-baseline py-1.5 border-b border-line">
              <span className="font-mono text-xs text-ink-muted">Acervo imaginario (líquido + donación)</span>
              <span className="font-mono text-sm text-ink">{fmt(r.acervo)}</span>
            </div>
            <div className="flex justify-between items-baseline py-1.5 border-b border-line">
              <span className="font-mono text-xs text-ink-muted">Porción libre de disposición</span>
              <span className="font-mono text-sm text-ink">{fmtN(r.pctLD, 1)}% — {r.nota}</span>
            </div>
            <div className="flex justify-between items-baseline py-1.5 border-b border-line">
              <span className="font-mono text-xs text-ink-muted">Porción disponible en $</span>
              <span className="font-mono text-sm text-ink">{fmt(r.disponible)}</span>
            </div>
            {r.legitima > 0 && (
              <div className="flex justify-between items-baseline py-1.5 border-b border-line">
                <span className="font-mono text-xs text-ink-muted">Legítima (protegida)</span>
                <span className="font-mono text-sm text-ink">{fmt(r.legitima)}</span>
              </div>
            )}
            <div className="mt-3">
              {r.inoficiosa > 0 ? (
                <div className="flex justify-between items-baseline py-2 rounded px-3" style={{ background: "rgba(239,68,68,0.08)", border: "1px solid rgba(239,68,68,0.3)" }}>
                  <span className="font-mono text-xs text-red-400">Porción inoficiosa (excede libre disposición)</span>
                  <span className="font-mono text-lg font-bold text-red-400">{fmt(r.inoficiosa)}</span>
                </div>
              ) : (
                <div className="flex justify-between items-baseline py-2 rounded px-3" style={{ background: "rgba(var(--accent-c),0.05)", border: "1px solid rgba(var(--accent-c),0.2)" }}>
                  <span className="font-mono text-xs" style={{ color: "var(--color-accent)" }}>Donación dentro de la porción disponible</span>
                  <span className="font-mono text-sm font-bold" style={{ color: "var(--color-accent)" }}>No es inoficiosa</span>
                </div>
              )}
            </div>
          </>
        )}
      </div>

      <p className="nota-calc">
        Código Civil. Art. 887: porción legitimaria de 1/2, 2/3 o 3/4 según haya uno, dos o tres o más hijos; sin descendientes, la mitad para los ascendientes. El cónyuge no es legitimario (art. 885). Art. 889: la porción se calcula sobre el líquido hereditario más el valor de las donaciones (acervo imaginario), estimadas en unidades reajustables al tiempo de la donación (art. 1108). Art. 890: antes de reducir donaciones se reducen las disposiciones testamentarias. Supone una sola donación y ningún legado. La inoficiosidad no anula la donación de pleno derecho: requiere acción de reducción de los herederos forzosos, con el cálculo de los bienes al tiempo de la muerte (art. 1639).
      </p>
    </div>
  );
}
