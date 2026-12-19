"use client";
import { useState, useMemo } from "react";
import Link from "next/link";
import { fmt, fmtN } from "@/lib/calc";

const inp = "w-full rounded border border-line bg-paper px-3 py-2 font-mono text-sm text-ink focus:outline-none focus:border-accent focus:shadow-[0_0_0_1px_rgba(var(--accent-c),0.2)] transition-all";
const lbl = "block font-mono text-xs uppercase tracking-wide text-ink-muted mb-1";

// Código Civil art. 887: porción legitimaria 1/2, 2/3 o 3/4 según haya 1, 2 o 3+ hijos;
// sin descendientes, la mitad para los ascendientes. El cónyuge no es legitimario (art. 885).
function libreDisposicion(hijos: number, ascendientes: boolean): [number, string] {
  if (hijos === 1) return [1 / 2, "1/2 (un hijo, art. 887)"];
  if (hijos === 2) return [1 / 3, "1/3 (dos hijos, art. 887)"];
  if (hijos >= 3) return [1 / 4, "1/4 (tres o más hijos, art. 887)"];
  if (ascendientes) return [1 / 2, "1/2 (ascendientes, art. 887)"];
  return [1, "Total (sin legitimarios)"];
}

export default function DonacionInoficiosaPage() {
  const [patrimonio, setPatrimonio] = useState("");
  const [donacion, setDonacion] = useState("");
  const [hijos, setHijos] = useState("0");
  const [ascendientes, setAscendientes] = useState(false);

  const r = useMemo(() => {
    const p = parseFloat(patrimonio);
    const d = parseFloat(donacion);
    const h = parseInt(hijos) || 0;
    if (!p || p <= 0 || !d || d <= 0) return null;

    const [frac, nota] = libreDisposicion(h, ascendientes);
    // Art. 889: al líquido hereditario se suma imaginariamente el valor de las donaciones
    const acervo = p + d;
    const disponible = acervo * frac;
    const legitima = acervo - disponible;
    const inoficiosa = Math.max(0, d - disponible);
    const pctLD = frac * 100;

    return { acervo, legitima, disponible, inoficiosa, nota, pctLD, frac };
  }, [patrimonio, donacion, hijos, ascendientes]);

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
          <input id="donacion-inoficiosa-1" className={inp} type="number" min="0" placeholder="0" value={patrimonio} onChange={e => setPatrimonio(e.target.value)} />
        </div>
        <div>
          <label htmlFor="donacion-inoficiosa-2" className={lbl}>Valor de la donación ($)</label>
          <input id="donacion-inoficiosa-2" className={inp} type="number" min="0" placeholder="0" value={donacion} onChange={e => setDonacion(e.target.value)} />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="donacion-inoficiosa-3" className={lbl}>Número de hijos / descendientes</label>
            <input id="donacion-inoficiosa-3" className={inp} type="number" min="0" max="20" placeholder="0" value={hijos} onChange={e => setHijos(e.target.value)} />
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
          <p className="font-mono text-xs text-ink-muted">Ingresá patrimonio y donación.</p>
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

      <p className="font-mono text-xs text-ink-muted border-l border-line pl-3">
        Código Civil. Art. 887: porción legitimaria de 1/2, 2/3 o 3/4 según haya uno, dos o tres o más hijos; sin descendientes, la mitad para los ascendientes. El cónyuge no es legitimario (art. 885). Art. 889: la porción se calcula sobre el líquido hereditario más el valor de las donaciones (acervo imaginario, art. 1108 y ss.). Art. 890: antes de reducir donaciones se reducen las disposiciones testamentarias. Supone una sola donación y ningún legado. La inoficiosidad no anula la donación de pleno derecho: requiere acción de reducción.
      </p>
    </div>
  );
}
