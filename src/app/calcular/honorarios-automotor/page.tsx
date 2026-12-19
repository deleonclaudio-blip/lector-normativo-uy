"use client";
import { useState, useMemo } from "react";
import Link from "next/link";
import { fmt, fmtN } from "@/lib/calc";

const inp = "w-full rounded border border-line bg-paper px-3 py-2 font-mono text-sm text-ink focus:outline-none focus:border-accent focus:shadow-[0_0_0_1px_rgba(var(--accent-c),0.2)] transition-all";
const lbl = "block font-mono text-xs uppercase tracking-wide text-ink-muted mb-1";

// Arancel orientativo AEU / UECPU para compraventa de automotores
// Escala progresiva sobre valor del vehículo
function calcHonorarios(valor: number, bpc: number): { base: number; pct: number; honorario: number; minimo: number } {
  // Escala orientativa en BPC:
  // Hasta 10 BPC de valor: honorario mínimo 1 BPC
  // 10–50 BPC: 10% del valor
  // 50–200 BPC: 8% del valor
  // Más de 200 BPC: 6% del valor
  // Mínimo: 1 BPC
  const minimo = 1 * bpc;
  let pct: number;
  if (valor <= 10 * bpc) pct = 0.10;
  else if (valor <= 50 * bpc) pct = 0.10;
  else if (valor <= 200 * bpc) pct = 0.08;
  else pct = 0.06;

  const base = Math.max(valor * pct, minimo);
  return { base, pct, honorario: base, minimo };
}

export default function HonorariosAutomotorPage() {
  const [valor, setValor] = useState("");
  const [bpc, setBpc] = useState("6864");
  const [conIVA, setConIVA] = useState(true);

  const r = useMemo(() => {
    const v = parseFloat(valor);
    const bpcN = parseFloat(bpc) || 6864;
    if (!v || v <= 0) return null;

    const { honorario, pct, minimo } = calcHonorarios(v, bpcN);
    const iva = conIVA ? honorario * 0.22 : 0;
    const total = honorario + iva;
    const esc = honorario * 0.001; // Escriña (timbre): 1‰ aprox. orientativo

    return { honorario, pct, minimo, iva, total, esc };
  }, [valor, bpc, conIVA]);

  return (
    <div className="mx-auto max-w-reading space-y-6">
      <div className="relative pl-4 border-l-2 border-accent">
        <Link href="/calcular" className="font-mono text-xs text-ink-muted hover:text-accent transition-colors">← calculadoras</Link>
        <h1 className="font-mono text-2xl font-bold mt-1" style={{ color: "var(--color-accent)", textShadow: "0 0 12px rgba(var(--accent-c),0.4)" }}>
          Honorarios compraventa automotor
        </h1>
        <p className="font-mono text-xs text-ink-muted mt-0.5">Arancel orientativo AEU — escala por valor del vehículo</p>
      </div>

      <div className="rounded border border-line bg-surface p-4 space-y-4">
        <p className="font-mono text-xs uppercase tracking-widest" style={{ color: "var(--color-cyan)" }}>// datos</p>
        <div>
          <label htmlFor="honorarios-automotor-1" className={lbl}>Valor del vehículo ($)</label>
          <input id="honorarios-automotor-1" className={inp} type="number" min="0" placeholder="0" value={valor} onChange={e => setValor(e.target.value)} />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="honorarios-automotor-2" className={lbl}>BPC vigente ($)</label>
            <input id="honorarios-automotor-2" className={inp} type="number" min="0" value={bpc} onChange={e => setBpc(e.target.value)} />
          </div>
          <div className="flex items-end pb-0.5">
            <label className="flex items-center gap-2 cursor-pointer">
              <input type="checkbox" checked={conIVA} onChange={e => setConIVA(e.target.checked)}
                className="w-4 h-4" style={{ accentColor: "var(--color-accent)" }} />
              <span className="font-mono text-xs text-ink-muted uppercase tracking-wide">Incluir IVA 22%</span>
            </label>
          </div>
        </div>
      </div>

      <div className="rounded border border-line bg-surface p-4 space-y-1">
        <p className="font-mono text-xs uppercase tracking-widest mb-3" style={{ color: "var(--color-cyan)" }}>// honorarios estimados</p>
        {!r ? (
          <p className="font-mono text-xs text-ink-muted">Ingresá el valor del vehículo.</p>
        ) : (
          <>
            {[
              ["Tasa aplicada", `${fmtN(r.pct * 100, 0)}% del valor`],
              ["Mínimo (1 BPC)", fmt(r.minimo)],
              ["Honorario base", fmt(r.honorario)],
              ...(r.iva > 0 ? [["IVA 22%", fmt(r.iva)]] : []),
            ].map(([l, v]) => (
              <div key={l as string} className="flex justify-between items-baseline py-1.5 border-b border-line">
                <span className="font-mono text-xs text-ink-muted">{l as string}</span>
                <span className="font-mono text-sm text-ink">{v as string}</span>
              </div>
            ))}
            <div className="mt-3 flex justify-between items-baseline py-2 rounded px-3" style={{ background: "rgba(var(--accent-c),0.05)", border: "1px solid rgba(var(--accent-c),0.2)" }}>
              <span className="font-mono text-xs" style={{ color: "var(--color-accent)" }}>Total a abonar</span>
              <span className="font-mono text-lg font-bold" style={{ color: "var(--color-accent)" }}>{fmt(r.total)}</span>
            </div>
          </>
        )}
      </div>

      <p className="font-mono text-xs text-ink-muted border-l border-line pl-3">
        Escala orientativa. El arancel final lo fija el escribano actuante conforme a las tablas vigentes de la AEU y el UECPU. Consultar escribano para valores exactos.
      </p>
    </div>
  );
}
