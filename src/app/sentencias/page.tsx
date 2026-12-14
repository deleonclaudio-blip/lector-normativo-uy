import type { Metadata } from "next";
import Link from "next/link";
import { getDb } from "@/db/client";
import { formatCivilDate } from "@/lib/format";
import { listJudgments } from "@/lib/judgments";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Sentencias" };

export default function JudgmentsPage() {
  const list = listJudgments(getDb());
  return (
    <div className="mx-auto max-w-reading space-y-6">
      {/* Header HUD */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line pb-4">
        <div className="flex items-center gap-2">
          <span className="font-mono text-xs opacity-40" style={{ color: "var(--color-accent)" }}>//</span>
          <h1 className="font-mono text-lg font-bold uppercase tracking-widest" style={{ color: "var(--color-accent)" }}>
            Sentencias
          </h1>
          {list.length > 0 && (
            <span className="font-mono text-xs text-ink-muted">[{list.length}]</span>
          )}
        </div>
        <Link
          href="/sentencias/nueva"
          className="rounded border px-3 py-1.5 font-mono text-xs font-semibold uppercase tracking-wide transition-all hover:shadow-[0_0_10px_rgba(0,255,65,0.3)]"
          style={{ borderColor: "var(--color-accent)", color: "var(--color-accent)", background: "var(--color-accent-soft)" }}
        >
          + Cargar sentencia
        </Link>
      </div>

      {list.length === 0 ? (
        <div className="rounded border border-dashed border-line bg-surface p-6">
          <p className="font-mono text-xs mb-1" style={{ color: "var(--color-accent)", opacity: 0.7 }}>
            // estado: vacío
          </p>
          <p className="font-mono text-sm font-semibold text-ink">Todavía no cargaste sentencias.</p>
          <p className="mt-2 font-mono text-xs text-ink-muted leading-relaxed">
            Pegá el texto de un fallo que uses en clase o en un escrito.{" "}
            Después podés buscarlo, anotarlo y vincularlo con los artículos que aplica.
          </p>
        </div>
      ) : (
        <ul className="stagger-list space-y-2">
          {list.map((j) => (
            <li key={j.documentId}>
              <Link
                href={`/doc/${j.documentId}`}
                className="calc-card group flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 rounded border border-line bg-surface px-4 py-3 hover:border-accent hover:bg-accent-soft"
              >
                <span className="font-mono text-sm font-semibold text-ink group-hover:text-accent transition-colors">
                  {j.court}
                  {j.judgmentNumber ? (
                    <span className="ml-2 font-normal text-ink-muted">
                      Sent. {j.judgmentNumber}
                    </span>
                  ) : null}
                </span>
                <span className="font-mono text-xs text-ink-muted">
                  {j.decidedAt ? formatCivilDate(j.decidedAt) : "sin fecha"}
                  {j.iue ? ` · IUE ${j.iue}` : ""}
                  {j.matter ? ` · ${j.matter}` : ""}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
