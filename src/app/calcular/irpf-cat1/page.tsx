"use client";
import { useState, useMemo } from "react";
import Link from "next/link";
import { fmt, fmtN } from "@/lib/calc";

const inp = "w-full rounded border border-line bg-paper px-3 py-2 font-mono text-sm text-ink focus:outline-none focus:border-accent focus:shadow-[0_0_0_1px_rgba(var(--accent-c),0.2)] transition-all";
const lbl = "block font-mono text-xs uppercase tracking-wide text-ink-muted mb-1";

interface TipoRenta {
  label: string;
  tasa: number;
  base: "bruto" | "neto";
  nota: string;
}

const TIPOS: TipoRenta[] = [
  { label: "Dividendos (empresa IRAE)", tasa: 7, base: "bruto", nota: "Art. 27 Título 7 TUFDGI. Tasa 7% sobre utilidades distribuidas." },
  { label: "Intereses — depósitos bancarios (> 1 año)", tasa: 7, base: "bruto", nota: "Ley 18.083 art. 3. Exonerados depósitos < 1 año en MN sin cláusula de ajuste." },
  { label: "Intereses — otros (obligaciones, préstamos)", tasa: 12, base: "bruto", nota: "Art. 25 Título 7 TUFDGI." },
  { label: "Incremento patrimonial — inmuebles", tasa: 12, base: "bruto", nota: "Art. 20 Título 7. Base: precio venta − costo actualizado. Ver también calculadora IRPF inmueble." },
  { label: "Incremento patrimonial — otros bienes", tasa: 12, base: "bruto", nota: "Art. 20 Título 7. Base: precio venta − costo actualizado por UI." },
  { label: "Rentas del exterior (capital mobiliario)", tasa: 12, base: "bruto", nota: "Art. 25 Título 7. Aplica a intereses, dividendos y similares del exterior." },
];

export default function IrpfCat1Page() {
  const [tipoIdx, setTipoIdx] = useState(0);
  const [monto, setMonto] = useState("");

  const tipo = TIPOS[tipoIdx];

  const r = useMemo(() => {
    const M = parseFloat(monto) || 0;
    if (!M) return null;
    const retencion = M * (tipo.tasa / 100);
    const neto = M - retencion;
    return { retencion, neto, tasa: tipo.tasa };
  }, [monto, tipoIdx, tipo]);

  return (
    <div className="mx-auto max-w-reading space-y-6">
      <div className="relative pl-4 border-l-2 border-accent">
        <Link href="/calcular" className="font-mono text-xs text-ink-muted hover:text-accent transition-colors">← calculadoras</Link>
        <h1 className="font-mono text-2xl font-bold mt-1" style={{ color: "var(--color-accent)", textShadow: "0 0 12px rgba(var(--accent-c),0.4)" }}>
          IRPF Categoría I
        </h1>
        <p className="font-mono text-xs text-ink-muted mt-0.5">Rentas de capital — dividendos, intereses, incrementos patrimoniales</p>
      </div>

      <div className="rounded border border-line bg-surface p-4 space-y-4">
        <p className="font-mono text-xs uppercase tracking-widest" style={{ color: "var(--color-cyan)" }}>// datos</p>

        <div>
          <label htmlFor="irpf-cat1-1" className={lbl}>Tipo de renta</label>
          <select id="irpf-cat1-1" className={inp} value={tipoIdx} onChange={e => setTipoIdx(Number(e.target.value))}>
            {TIPOS.map((t, i) => <option key={i} value={i}>{t.label} ({t.tasa}%)</option>)}
          </select>
        </div>

        <div
          className="rounded p-3"
          style={{ background: "rgba(var(--cyan-c),0.04)", border: "1px solid rgba(var(--cyan-c),0.15)" }}
        >
          <p className="font-mono text-xs text-ink-muted leading-relaxed">{tipo.nota}</p>
        </div>

        <div>
          <label htmlFor="irpf-cat1-2" className={lbl}>Monto bruto ($)</label>
          <input id="irpf-cat1-2" className={inp} type="number" min="0" placeholder="0" value={monto} onChange={e => setMonto(e.target.value)} />
        </div>
      </div>

      <div className="rounded border border-line bg-surface p-4 space-y-1">
        <p className="font-mono text-xs uppercase tracking-widest mb-3" style={{ color: "var(--color-cyan)" }}>// resultado</p>
        {!r ? (
          <p className="font-mono text-xs text-ink-muted">Ingresá el monto para calcular.</p>
        ) : (
          <>
            {[
              ["Monto bruto", fmt(parseFloat(monto) || 0)],
              [`IRPF Cat. I (${r.tasa}%)`, fmt(r.retencion)],
            ].map(([l, v]) => (
              <div key={l} className="flex justify-between items-baseline py-1.5 border-b border-line last:border-0">
                <span className="font-mono text-xs text-ink-muted">{l}</span>
                <span className="font-mono text-sm text-ink">{v}</span>
              </div>
            ))}
            <div className="flex justify-between items-baseline py-2 mt-1 border-t-2 border-accent">
              <span className="font-mono text-xs uppercase tracking-widest font-bold" style={{ color: "var(--color-accent)" }}>Neto a percibir</span>
              <span className="font-mono text-xl font-bold" style={{ color: "var(--color-accent)", textShadow: "0 0 10px rgba(var(--accent-c),0.3)" }}>{fmt(r.neto)}</span>
            </div>
          </>
        )}
      </div>
      <p className="font-mono text-xs text-ink-muted border-l border-line pl-3">
        Título 7 TUFDGI (Texto Ordenado de Leyes de Dominio y Rentas de Capital). Verificar exoneraciones aplicables.
      </p>
    </div>
  );
}
