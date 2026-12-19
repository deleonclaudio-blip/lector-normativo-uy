"use client";
import { useState, useMemo } from "react";
import Link from "next/link";
import { fmt, fmtN } from "@/lib/calc";

const inp = "w-full rounded border border-line bg-paper px-3 py-2 font-mono text-sm text-ink focus:outline-none focus:border-accent focus:shadow-[0_0_0_1px_rgba(var(--accent-c),0.2)] transition-all";
const lbl = "block font-mono text-xs uppercase tracking-wide text-ink-muted mb-1";

// Ley 20.021 (2022): modifica la porción legítima del Código Civil
// 1 hijo: libre disposición = 1/2
// 2 hijos: libre disposición = 1/3
// 3+ hijos: libre disposición = 1/4
// Sin descendientes, con cónyuge/conviviente: libre = 1/2
// Sin herederos forzosos: libre = total
function libreDisposicion(hijos: number, conyuge: boolean): [number, string] {
  if (hijos === 1) return [1 / 2, "1/2 (un descendiente — Ley 20.021 art. 889)"];
  if (hijos === 2) return [1 / 3, "1/3 (dos descendientes — Ley 20.021 art. 889)"];
  if (hijos >= 3) return [1 / 4, "1/4 (tres o más descendientes — Ley 20.021 art. 889)"];
  if (conyuge) return [1 / 2, "1/2 (sin descendientes, con cónyuge/conviviente)"];
  return [1, "Total (sin herederos forzosos — no hay legítima)"];
}

export default function DonacionInoficiosaPage() {
  const [patrimonio, setPatrimonio] = useState("");
  const [donacion, setDonacion] = useState("");
  const [hijos, setHijos] = useState("0");
  const [conyuge, setConyuge] = useState(false);

  const r = useMemo(() => {
    const p = parseFloat(patrimonio);
    const d = parseFloat(donacion);
    const h = parseInt(hijos) || 0;
    if (!p || p <= 0 || !d || d <= 0) return null;

    const [frac, nota] = libreDisposicion(h, conyuge);
    const libreBase = p * frac;
    // La donación reduce la libre disponible del patrimonio futuro
    // La inoficiosidad se calcula sobre: si la donación > porción disponible del patrimonio
    const disponible = libreBase;
    const inoficiosa = Math.max(0, d - disponible);
    const legitima = p - disponible;
    const pctLD = frac * 100;

    return { legitima, disponible, inoficiosa, nota, pctLD, frac };
  }, [patrimonio, donacion, hijos, conyuge]);

  return (
    <div className="mx-auto max-w-reading space-y-6">
      <div className="relative pl-4 border-l-2 border-accent">
        <Link href="/calcular" className="font-mono text-xs text-ink-muted hover:text-accent transition-colors">← calculadoras</Link>
        <h1 className="font-mono text-2xl font-bold mt-1" style={{ color: "var(--color-accent)", textShadow: "0 0 12px rgba(var(--accent-c),0.4)" }}>
          Donación inoficiosa
        </h1>
        <p className="font-mono text-xs text-ink-muted mt-0.5">Ley 20.021 (2022) — modifica art. 889 Código Civil</p>
      </div>

      <div className="rounded border border-line bg-surface p-4 space-y-4">
        <p className="font-mono text-xs uppercase tracking-widest" style={{ color: "var(--color-cyan)" }}>// datos del donante</p>
        <div>
          <label htmlFor="donacion-inoficiosa-1" className={lbl}>Patrimonio neto del donante ($)</label>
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
              <input type="checkbox" checked={conyuge} onChange={e => setConyuge(e.target.checked)}
                className="w-4 h-4 rounded border-line accent-current" style={{ accentColor: "var(--color-accent)" }} />
              <span className="font-mono text-xs text-ink-muted uppercase tracking-wide">Tiene cónyuge / conviviente</span>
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
        Ley 20.021 (2022) modificó el art. 889 CC. La inoficiosidad no anula la donación de pleno derecho: requiere acción judicial de reducción. Consultar escribano o abogado.
      </p>
    </div>
  );
}
