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

// Tasas del T.O. 2023 de la DGI, Título 7, art. 37 (texto verificado en IMPO, diciembre de 2026)
const TIPOS: TipoRenta[] = [
  { label: "Dividendos o utilidades de empresas contribuyentes de IRAE", tasa: 7, base: "bruto", nota: "T.O. 2023, Título 7, art. 37 lit. B." },
  { label: "Derechos de autor (obras literarias, artísticas o científicas)", tasa: 7, base: "bruto", nota: "T.O. 2023, Título 7, art. 37 lit. B." },
  { label: "Intereses de depósitos en pesos, tasa fija, a un año o menos", tasa: 5.5, base: "bruto", nota: "T.O. 2023, Título 7, art. 37 lit. A. Depósitos en instituciones de plaza y títulos de emisores residentes con cotización." },
  { label: "Intereses de depósitos en pesos, tasa fija, de 1 a 3 años", tasa: 2.5, base: "bruto", nota: "T.O. 2023, Título 7, art. 37 lit. A." },
  { label: "Intereses de depósitos en pesos, tasa fija, a más de 3 años", tasa: 0.5, base: "bruto", nota: "T.O. 2023, Título 7, art. 37 lit. A." },
  { label: "Intereses de depósitos en pesos reajustables (UI), a un año o menos", tasa: 10, base: "bruto", nota: "T.O. 2023, Título 7, art. 37 lit. A." },
  { label: "Intereses de depósitos en pesos reajustables (UI), de 1 a 3 años", tasa: 7, base: "bruto", nota: "T.O. 2023, Título 7, art. 37 lit. A." },
  { label: "Intereses de depósitos en pesos reajustables (UI), a más de 3 años", tasa: 5, base: "bruto", nota: "T.O. 2023, Título 7, art. 37 lit. A." },
  { label: "Intereses de depósitos en moneda extranjera, a un año o menos", tasa: 12, base: "bruto", nota: "T.O. 2023, Título 7, art. 37 lit. A." },
  { label: "Intereses de depósitos en moneda extranjera, a más de 3 años", tasa: 7, base: "bruto", nota: "T.O. 2023, Título 7, art. 37 lit. A. Para plazos de 1 a 3 años, consultar el artículo." },
  { label: "Otros intereses (préstamos entre particulares, etc.)", tasa: 12, base: "bruto", nota: "T.O. 2023, Título 7, art. 37 lit. B (restantes rentas)." },
  { label: "Incremento patrimonial — inmuebles", tasa: 12, base: "neto", nota: "Arts. 29 y 37. Base: precio menos costo fiscal actualizado (o ficto del 15%). Ver la calculadora de venta de inmueble." },
  { label: "Incremento patrimonial — otros bienes", tasa: 12, base: "neto", nota: "Art. 37 lit. B. Base: precio menos costo actualizado." },
  { label: "Rentas de capital del exterior (intereses, dividendos)", tasa: 12, base: "bruto", nota: "Art. 37 lit. B (restantes rentas)." },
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
        T.O. 2023 de la DGI, Título 7, art. 37 (verificado en IMPO, diciembre de 2026). Hay exoneraciones (art. 38): por ejemplo, intereses de títulos de deuda pública, y transmisiones de hasta 30.000 UI.
      </p>
    </div>
  );
}
