"use client";
import { useState, useMemo } from "react";
import Link from "next/link";
import { UsarUr } from "@/components/Valores";
import { fmt, fmtN, pos } from "@/lib/calc";

// Escala Básica del Arancel del Colegio de Abogados del Uruguay, art. 8 (montos en UR)
function escalaBasicaUR(montoUR: number): number {
  if (montoUR <= 80) return montoUR * 0.25;
  if (montoUR <= 800) return 20 + (montoUR - 80) * 0.20;
  if (montoUR <= 1600) return 164 + (montoUR - 800) * 0.15;
  if (montoUR <= 4200) return 284 + (montoUR - 1600) * 0.12;
  if (montoUR <= 8200) return 596 + (montoUR - 4200) * 0.10;
  return Math.max(996, montoUR * 0.10);
}

// Art. 9 del Arancel: factor sobre la Escala Básica para la primera instancia
const PROCESOS = [
  { id: "ordinario", label: "Ordinario, arbitral, TCA o aduanero (escala + 30%)", factor: 1.3, cita: "9 a" },
  { id: "extraordinario", label: "Extraordinario (escala)", factor: 1, cita: "9 a" },
  { id: "monitorio", label: "Monitorio o ejecución sin oposición (50%)", factor: 0.5, cita: "9 b" },
  { id: "monitorio-exc", label: "Monitorio o ejecución con excepciones (escala)", factor: 1, cita: "9 b" },
  { id: "cautelar", label: "Cautelar, preliminar o intimación (25%)", factor: 0.25, cita: "9 c" },
  { id: "liquidacion", label: "Liquidación de sentencia (75%)", factor: 0.75, cita: "9 f" },
  { id: "voluntario", label: "Voluntario (30%)", factor: 0.3, cita: "9 h" },
  { id: "sucesorio-rel", label: "Sucesorio con relación de bienes (50%)", factor: 0.5, cita: "9 h" },
  { id: "sucesorio-inv", label: "Sucesorio con inventario judicial (75%)", factor: 0.75, cita: "9 h" },
];

interface Inputs { proceso: string; monto: string; ur: string; segunda: boolean; casacion: boolean; }

function calc(i: Inputs) {
  const monto = pos(i.monto) || 0;
  const ur = pos(i.ur) || 0;
  if (!monto || !ur) return null;
  const p = PROCESOS.find(x => x.id === i.proceso) ?? PROCESOS[0];
  const montoUR = monto / ur;
  const escalaUR = escalaBasicaUR(montoUR);
  const primeraUR = escalaUR * p.factor;
  // Art. 9 e: segunda instancia +50% de lo de primera; otro tanto si media casación
  const segundaUR = i.segunda ? primeraUR * 0.5 : 0;
  const casacionUR = i.casacion ? primeraUR * 0.5 : 0;
  const totalUR = primeraUR + segundaUR + casacionUR;
  const total = totalUR * ur;
  const iva = total * 0.22;
  return { p, montoUR, escalaUR, primeraUR, segundaUR, casacionUR, totalUR, total, iva, ur };
}

const inp = "w-full rounded border border-line bg-paper px-3 py-2 font-mono text-sm text-ink focus:outline-none focus:border-accent focus:shadow-[0_0_0_1px_rgba(var(--accent-c),0.2)] transition-all";
const lbl = "block font-mono text-xs uppercase tracking-wide text-ink-muted mb-1";

export default function HonorariosPage() {
  const [s, setS] = useState<Inputs>({ proceso: "ordinario", monto: "", ur: "", segunda: false, casacion: false });
  const r = useMemo(() => calc(s), [s]);
  const set = (k: keyof Inputs, v: string | boolean) => setS(p => ({ ...p, [k]: v }));

  return (
    <div className="mx-auto max-w-reading space-y-6">
      <div className="relative pl-4 border-l-2 border-accent">
        <Link href="/calcular" className="font-mono text-xs text-ink-muted hover:text-accent transition-colors">← calculadoras</Link>
        <h1 className="font-mono text-2xl font-bold mt-1" style={{ color: "var(--color-accent)", textShadow: "0 0 12px rgba(var(--accent-c),0.4)" }}>
          Honorarios de abogado
        </h1>
        <p className="font-mono text-xs text-ink-muted mt-0.5">Arancel del Colegio de Abogados del Uruguay — Escala Básica (arts. 8 y 9)</p>
      </div>

      <div className="rounded border border-line bg-surface p-4 space-y-4">
        <p className="font-mono text-xs uppercase tracking-widest" style={{ color: "var(--color-cyan)" }}>// datos</p>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label htmlFor="honorarios-1" className={lbl}>Proceso</label>
            <select id="honorarios-1" className={inp} value={s.proceso} onChange={e => set("proceso", e.target.value)}>
              {PROCESOS.map(p => <option key={p.id} value={p.id}>{p.label}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="honorarios-2" className={lbl}>Monto del asunto ($)</label>
            <input id="honorarios-2" className={inp} type="number" min="0" placeholder="0" value={s.monto} onChange={e => set("monto", e.target.value)} />
            <p className="font-mono text-xs text-ink-muted mt-1">Incluye reajuste e intereses reclamados (art. 7).</p>
          </div>
          <div>
            <label htmlFor="honorarios-3" className={lbl}>Valor de la UR ($)</label>
            <input id="honorarios-3" className={inp} type="number" min="0" step="0.01" value={s.ur} onChange={e => set("ur", e.target.value)} />
            <UsarUr usar={(x) => set("ur", x)} />
            <p className="font-mono text-xs text-ink-muted mt-1">Cambia todos los meses: impo.com.uy/valores.</p>
          </div>
        </div>
        <div className="flex flex-wrap gap-6">
          <label className="flex items-center gap-2 cursor-pointer">
            <input type="checkbox" checked={s.segunda} onChange={e => set("segunda", e.target.checked)} className="accent-accent" />
            <span className="font-mono text-xs text-ink-muted">Segunda instancia (+50%)</span>
          </label>
          <label className="flex items-center gap-2 cursor-pointer">
            <input type="checkbox" checked={s.casacion} onChange={e => set("casacion", e.target.checked)} className="accent-accent" />
            <span className="font-mono text-xs text-ink-muted">Casación (+50%)</span>
          </label>
        </div>
      </div>

      <div className="rounded border border-line bg-surface p-4 space-y-1">
        <p className="font-mono text-xs uppercase tracking-widest mb-3" style={{ color: "var(--color-cyan)" }}>// honorario mínimo según arancel</p>
        {!r ? (
          <p className="font-mono text-xs text-ink-muted">Ingresá el monto del asunto y el valor de la UR.</p>
        ) : (
          <>
            {([
              ["Monto del asunto", `${fmtN(r.montoUR, 2)} UR`],
              ["Escala Básica (art. 8)", `${fmtN(r.escalaUR, 2)} UR`],
              [`Primera instancia (art. ${r.p.cita}, ×${fmtN(r.p.factor, 2)})`, fmt(r.primeraUR * r.ur)],
              r.segundaUR > 0 ? ["Segunda instancia (art. 9 e)", fmt(r.segundaUR * r.ur)] : null,
              r.casacionUR > 0 ? ["Casación (art. 9 e)", fmt(r.casacionUR * r.ur)] : null,
              ["Honorario sin IVA", fmt(r.total)],
              ["IVA (22%)", fmt(r.iva)],
            ].filter(Boolean) as string[][]).map(([l, v]) => (
              <div key={l} className="flex justify-between items-baseline py-1.5 border-b border-line last:border-0">
                <span className="font-mono text-xs text-ink-muted">{l}</span>
                <span className="font-mono text-sm text-ink">{v}</span>
              </div>
            ))}
            <div className="flex justify-between items-baseline py-2 mt-1 border-t-2 border-accent">
              <span className="font-mono text-xs uppercase tracking-widest font-bold" style={{ color: "var(--color-accent)" }}>Total con IVA</span>
              <span className="font-mono text-xl font-bold" style={{ color: "var(--color-accent)", textShadow: "0 0 10px rgba(var(--accent-c),0.3)" }}>{fmt(r.total + r.iva)}</span>
            </div>
          </>
        )}
      </div>
      <p className="nota-calc">
        Arancel del Colegio de Abogados del Uruguay (Vademécum CAU 2024). Escala Básica del art. 8 en UR; incrementos y reducciones del art. 9; IVA siempre a cargo de quien paga (art. 6). El arancel es de carácter gremial: fija mínimos éticos y sirve de pauta en la regulación judicial, que no está obligada por él. No contempla los aumentos del art. 9 lit. k (complejidad, actuación fuera de sede), asuntos no apreciables en dinero, familia, penal ni el art. 13.
      </p>
    </div>
  );
}
