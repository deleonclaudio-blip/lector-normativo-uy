"use client";
import { useState, useMemo } from "react";
import Link from "next/link";
import { fmt } from "@/lib/calc";

type Acto = "compraventa" | "herencia-recta" | "herencia-otra" | "gratuito";

const ACTOS: Record<Acto, string> = {
  compraventa: "Compraventa u otra enajenación onerosa",
  "herencia-recta": "Herencia o legado en línea recta (3%)",
  "herencia-otra": "Herencia o legado, otros herederos (4%)",
  gratuito: "Donación u otro negocio gratuito (4%)",
};

interface Inputs { acto: Acto; valorReal: string; precio: string; honorario: string; }

function calc(i: Inputs) {
  const vr = parseFloat(i.valorReal) || 0;
  const precio = parseFloat(i.precio) || 0;
  if (!vr) return null;
  const oneroso = i.acto === "compraventa";
  // Monto imponible: valor real actualizado; si supera el precio, el precio (T19 art. 5 A)
  const base = oneroso && precio > 0 ? Math.min(vr, precio) : vr;
  const usaPrecio = oneroso && precio > 0 && precio < vr;
  const filas: Array<[string, number]> = oneroso
    ? [["ITP enajenante (2%)", base * 0.02], ["ITP adquirente (2%)", base * 0.02]]
    : [[i.acto === "herencia-recta" ? "ITP herederos en línea recta (3%)" : i.acto === "gratuito" ? "ITP beneficiario (4%)" : "ITP herederos (4%)", base * (i.acto === "herencia-recta" ? 0.03 : 0.04)]];
  const itp = filas.reduce((a, [, v]) => a + v, 0);
  const hPct = Math.max(0, parseFloat(i.honorario) || 0) / 100;
  const honorario = hPct && precio ? precio * hPct : 0;
  const ivaHon = honorario * 0.22;
  return { base, usaPrecio, filas, itp, honorario, ivaHon };
}

const inp = "w-full rounded border border-line bg-paper px-3 py-2 font-mono text-sm text-ink focus:outline-none focus:border-accent focus:shadow-[0_0_0_1px_rgba(var(--accent-c),0.2)] transition-all";
const lbl = "block font-mono text-xs uppercase tracking-wide text-ink-muted mb-1";

export default function ItpPage() {
  const [s, setS] = useState<Inputs>({ acto: "compraventa", valorReal: "", precio: "", honorario: "" });
  const r = useMemo(() => calc(s), [s]);
  const set = (k: keyof Inputs, v: string) => setS(p => ({ ...p, [k]: v }));
  const oneroso = s.acto === "compraventa";

  return (
    <div className="mx-auto max-w-reading space-y-6">
      <div className="relative pl-4 border-l-2 border-accent">
        <Link href="/calcular" className="font-mono text-xs text-ink-muted hover:text-accent transition-colors">← calculadoras</Link>
        <h1 className="font-mono text-2xl font-bold mt-1" style={{ color: "var(--color-accent)", textShadow: "0 0 12px rgba(var(--accent-c),0.4)" }}>
          ITP
        </h1>
        <p className="font-mono text-xs text-ink-muted mt-0.5">Impuesto a las Transmisiones Patrimoniales — Título 19 T.O. 2023</p>
      </div>

      <div className="rounded border border-line bg-surface p-4 space-y-4">
        <p className="font-mono text-xs uppercase tracking-widest" style={{ color: "var(--color-cyan)" }}>// datos</p>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label htmlFor="itp-acto" className={lbl}>Acto</label>
            <select id="itp-acto" className={inp} value={s.acto} onChange={e => set("acto", e.target.value)}>
              {(Object.keys(ACTOS) as Acto[]).map(k => <option key={k} value={k}>{ACTOS[k]}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="itp-1" className={lbl}>Valor real actualizado ($)</label>
            <input id="itp-1" className={inp} type="number" min="0" placeholder="0" value={s.valorReal} onChange={e => set("valorReal", e.target.value)} />
            <p className="font-mono text-xs text-ink-muted mt-1">Valor real de Catastro actualizado por IPC (o el que figura en la cédula catastral).</p>
          </div>
          {oneroso && (
            <div>
              <label htmlFor="itp-2" className={lbl}>Precio ($)</label>
              <input id="itp-2" className={inp} type="number" min="0" placeholder="0" value={s.precio} onChange={e => set("precio", e.target.value)} />
            </div>
          )}
          {oneroso && (
            <div>
              <label htmlFor="itp-3" className={lbl}>Honorario notarial (% del precio, opcional)</label>
              <input id="itp-3" className={inp} type="number" min="0" step="0.1" placeholder="—" value={s.honorario} onChange={e => set("honorario", e.target.value)} />
              <p className="font-mono text-xs text-ink-muted mt-1">El que pacten o fije el arancel vigente; se le suma IVA 22%.</p>
            </div>
          )}
        </div>
      </div>

      <div className="rounded border border-line bg-surface p-4 space-y-1">
        <p className="font-mono text-xs uppercase tracking-widest mb-3" style={{ color: "var(--color-cyan)" }}>// desglose</p>
        {!r ? (
          <p className="font-mono text-xs text-ink-muted">Ingresá el valor real para ver el cálculo.</p>
        ) : (
          <>
            {([
              [`Monto imponible (${r.usaPrecio ? "precio, menor que el valor real" : "valor real"})`, fmt(r.base)],
              ...r.filas.map(([l, v]) => [l, fmt(v)]),
              r.honorario > 0 ? ["Honorario notarial", fmt(r.honorario)] : null,
              r.honorario > 0 ? ["IVA honorario (22%)", fmt(r.ivaHon)] : null,
            ].filter(Boolean) as string[][]).map(([l, v]) => (
              <div key={l} className="flex justify-between items-baseline py-1.5 border-b border-line last:border-0">
                <span className="font-mono text-xs text-ink-muted">{l}</span>
                <span className="font-mono text-sm text-ink">{v}</span>
              </div>
            ))}
            <div className="flex justify-between items-baseline py-2 mt-1 border-t-2 border-accent">
              <span className="font-mono text-xs uppercase tracking-widest font-bold" style={{ color: "var(--color-accent)" }}>ITP total</span>
              <span className="font-mono text-xl font-bold" style={{ color: "var(--color-accent)", textShadow: "0 0 10px rgba(var(--accent-c),0.3)" }}>{fmt(r.itp)}</span>
            </div>
          </>
        )}
      </div>
      <p className="font-mono text-xs text-ink-muted border-l border-line pl-3">
        Título 19 T.O. 2023. Tasas (art. 7): enajenante 2%, adquirente 2%, demás contribuyentes 4%, herederos y legatarios en línea recta 3%. Monto imponible (art. 5 A): valor real fijado por Catastro, actualizado por IPC; en enajenaciones, promesas y cesiones, si ese valor supera el precio, se toma el precio. En negocios gratuitos paga el beneficiario (art. 3). No contempla exoneraciones, usufructo o nuda propiedad, ni fracciones de padrón.
      </p>
    </div>
  );
}
