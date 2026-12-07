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
    <div className="mx-auto max-w-reading space-y-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h1 className="font-serif text-2xl font-semibold">Sentencias</h1>
        <Link href="/sentencias/nueva" className="rounded bg-accent px-3 py-1.5 text-sm font-medium text-surface">
          + Cargar sentencia
        </Link>
      </div>
      {list.length === 0 ? (
        <div className="rounded border border-dashed border-line bg-surface p-5 text-ink-muted">
          <p className="font-medium text-ink">Todavía no cargaste sentencias.</p>
          <p className="mt-1 text-sm">
            Pegá el texto de un fallo que uses en clase o en un escrito. Después podés buscarlo, anotarlo y vincularlo con
            los artículos que aplica.
          </p>
        </div>
      ) : (
        <ul className="divide-y divide-line rounded border border-line bg-surface">
          {list.map((j) => (
            <li key={j.documentId}>
              <Link href={`/doc/${j.documentId}`} className="block px-4 py-3 hover:bg-accent-soft">
                <span className="font-medium">
                  {j.court} · Sentencia N° {j.judgmentNumber}
                </span>
                <span className="block text-sm text-ink-muted">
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
