"use client";
import { useState, useMemo } from "react";
import Link from "next/link";

const inp = "w-full rounded border border-line bg-paper px-3 py-2 font-mono text-sm text-ink focus:outline-none focus:border-accent focus:shadow-[0_0_0_1px_rgba(var(--accent-c),0.2)] transition-all";
const lbl = "block font-mono text-xs uppercase tracking-wide text-ink-muted mb-1";

function addDays(d: Date, days: number): Date {
  const r = new Date(d);
  r.setDate(r.getDate() + days);
  return r;
}

function fmtDate(d: Date) {
  return d.toLocaleDateString("es-UY", { day: "numeric", month: "long", year: "numeric" });
}

function diffDays(a: Date, b: Date) {
  return Math.round((b.getTime() - a.getTime()) / 86400000);
}

function mesesDias(totalDias: number) {
  const m = Math.floor(totalDias / 30);
  const d = totalDias % 30;
  if (m === 0) return `${d} días`;
  return d > 0 ? `${m} meses y ${d} días` : `${m} meses`;
}

export default function ComputoPenaPage() {
  const hoy = new Date().toISOString().slice(0, 10);
  const [fechaDetencion, setFechaDetencion] = useState("");
  const [fechaSentencia, setFechaSentencia] = useState(hoy);
  const [penaAnios, setPenaAnios] = useState("");
  const [penaMeses, setPenaMeses] = useState("");

  const r = useMemo(() => {
    const pA = parseFloat(penaAnios) || 0;
    const pM = parseFloat(penaMeses) || 0;
    if (!pA && !pM) return null;
    if (!fechaSentencia) return null;

    const penaDias = pA * 365 + pM * 30;
    const sentencia = new Date(fechaSentencia + "T12:00:00");

    // Prisión preventiva imputable
    let diasPreventiva = 0;
    let detDate: Date | null = null;
    if (fechaDetencion) {
      detDate = new Date(fechaDetencion + "T12:00:00");
      if (detDate < sentencia) {
        diasPreventiva = diffDays(detDate, sentencia);
      }
    }

    const saldoDias = Math.max(0, penaDias - diasPreventiva);

    // Desde la sentencia, cumplimiento
    const finTotal = addDays(sentencia, saldoDias);
    const unTercio = addDays(sentencia, Math.floor(saldoDias / 3));
    const mitad = addDays(sentencia, Math.floor(saldoDias / 2));
    const dosTercios = addDays(sentencia, Math.floor((saldoDias * 2) / 3));

    return {
      penaDias,
      diasPreventiva,
      saldoDias,
      sentencia,
      finTotal,
      unTercio,
      mitad,
      dosTercios,
    };
  }, [penaAnios, penaMeses, fechaDetencion, fechaSentencia]);

  return (
    <div className="mx-auto max-w-reading space-y-6">
      <div className="relative pl-4 border-l-2 border-accent">
        <Link href="/calcular" className="font-mono text-xs text-ink-muted hover:text-accent transition-colors">← calculadoras</Link>
        <h1 className="font-mono text-2xl font-bold mt-1" style={{ color: "var(--color-accent)", textShadow: "0 0 12px rgba(var(--accent-c),0.4)" }}>
          Cómputo de pena
        </h1>
        <p className="font-mono text-xs text-ink-muted mt-0.5">Prisión preventiva imputable · libertad condicional · salidas transitorias</p>
      </div>

      <div className="rounded border border-line bg-surface p-4 space-y-4">
        <p className="font-mono text-xs uppercase tracking-widest" style={{ color: "var(--color-cyan)" }}>// datos</p>
        <div>
          <label className={lbl}>Fecha de primera detención (prisión preventiva)</label>
          <input className={inp} type="date" value={fechaDetencion} onChange={e => setFechaDetencion(e.target.value)} />
          <p className="font-mono text-xs text-ink-muted mt-1">Dejar vacío si no hubo preventiva imputable.</p>
        </div>
        <div>
          <label className={lbl}>Fecha de sentencia condenatoria</label>
          <input className={inp} type="date" value={fechaSentencia} onChange={e => setFechaSentencia(e.target.value)} />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className={lbl}>Pena — años</label>
            <input className={inp} type="number" min="0" placeholder="0" value={penaAnios} onChange={e => setPenaAnios(e.target.value)} />
          </div>
          <div>
            <label className={lbl}>Pena — meses adicionales</label>
            <input className={inp} type="number" min="0" max="11" placeholder="0" value={penaMeses} onChange={e => setPenaMeses(e.target.value)} />
          </div>
        </div>
      </div>

      <div className="rounded border border-line bg-surface p-4 space-y-1">
        <p className="font-mono text-xs uppercase tracking-widest mb-3" style={{ color: "var(--color-cyan)" }}>// cómputo</p>
        {!r ? (
          <p className="font-mono text-xs text-ink-muted">Ingresá la pena y la fecha de sentencia.</p>
        ) : (
          <>
            {[
              ["Pena impuesta", mesesDias(r.penaDias)],
              ["Preventiva imputable", r.diasPreventiva > 0 ? `${r.diasPreventiva} días (${mesesDias(r.diasPreventiva)})` : "No computada"],
              ["Saldo a cumplir", mesesDias(r.saldoDias)],
            ].map(([l, v]) => (
              <div key={l} className="flex justify-between items-baseline py-1.5 border-b border-line last:border-0">
                <span className="font-mono text-xs text-ink-muted">{l}</span>
                <span className="font-mono text-sm text-ink">{v}</span>
              </div>
            ))}

            <div className="mt-4 space-y-2">
              {[
                { label: "Salidas transitorias (1/3 — art. 10 Ley 17.897)", date: r.unTercio, color: "#0ea5e9" },
                { label: "Libertad condicional (1/2 — art. 7 Ley 17.897)", date: r.mitad, color: "var(--color-accent)" },
                { label: "Libertad anticipada (2/3 — CP art. 109)", date: r.dosTercios, color: "#a855f7" },
                { label: "Fin total de pena", date: r.finTotal, color: "#ef4444" },
              ].map(({ label, date, color }) => {
                const pasado = date <= new Date();
                return (
                  <div key={label} className="flex justify-between items-baseline py-2 px-3 rounded" style={{ background: `${color}10`, border: `1px solid ${color}30` }}>
                    <span className="font-mono text-xs" style={{ color }}>{label}</span>
                    <span className="font-mono text-sm font-bold" style={{ color }}>
                      {pasado ? "✓ " : ""}{fmtDate(date)}
                    </span>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </div>
      <p className="font-mono text-xs text-ink-muted border-l border-line pl-3">
        Cómputo aproximado (1 mes = 30 días). La libertad condicional requiere informe de conducta favorable. Verificar con expediente.
      </p>
    </div>
  );
}
