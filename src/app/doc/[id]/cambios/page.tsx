import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getDb } from "@/db/client";
import { getDocument } from "@/lib/documents";
import { anchorFor } from "@/lib/search";
import { formatInstant } from "@/lib/format";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const data = getDocument(getDb(), id);
  return { title: data ? `Cambios — ${data.doc.shortTitle ?? data.doc.title}` : "Norma no encontrada" };
}

interface ChangeRow {
  sectionId: string;
  savedAt: number;
  oldText: string | null;
  oldSourceNotes: string | null;
}

function diffLines(prev: string, curr: string): Array<{ type: "same" | "removed" | "added"; text: string }> {
  const a = prev.split("\n");
  const b = curr.split("\n");
  const result: Array<{ type: "same" | "removed" | "added"; text: string }> = [];
  const aSet = new Set(a);
  const bSet = new Set(b);
  const allLines = [...new Set([...a, ...b])];
  // simple diff: mark lines present in a but not b as removed, in b but not a as added
  for (const line of a) if (!bSet.has(line)) result.push({ type: "removed", text: line });
  for (const line of b) if (!aSet.has(line)) result.push({ type: "added", text: line });
  if (result.length === 0) {
    // texts differ but lines overlap completely — show first changed line
    for (let i = 0; i < Math.max(a.length, b.length); i++) {
      if (a[i] !== b[i]) {
        if (a[i] !== undefined) result.push({ type: "removed", text: a[i] });
        if (b[i] !== undefined) result.push({ type: "added", text: b[i] });
        break;
      }
    }
  }
  return result;
}

export default async function CambiosPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const db = getDb();
  const data = getDocument(db, id);
  if (!data) notFound();
  const { doc, sections } = data;

  const rows = db.$client
    .prepare(
      `SELECT section_id AS sectionId, saved_at AS savedAt, text AS oldText, source_notes AS oldSourceNotes
       FROM section_history WHERE document_id = ? ORDER BY saved_at DESC`,
    )
    .all(id) as ChangeRow[];

  const sectionMap = new Map(sections.map((s) => [s.id, s]));

  // Group by import batch: snapshots within 60s of each other = same import
  interface Batch {
    at: number;
    items: Array<{ sectionId: string; oldText: string | null; oldSourceNotes: string | null }>;
  }
  const batches: Batch[] = [];
  for (const row of rows) {
    const last = batches[batches.length - 1];
    if (last && Math.abs(row.savedAt - last.at) < 60_000) {
      last.items.push({ sectionId: row.sectionId, oldText: row.oldText, oldSourceNotes: row.oldSourceNotes });
    } else {
      batches.push({ at: row.savedAt, items: [{ sectionId: row.sectionId, oldText: row.oldText, oldSourceNotes: row.oldSourceNotes }] });
    }
  }

  return (
    <div className="mx-auto max-w-reading space-y-6 pb-16">
      <div className="border-b border-line pb-4">
        <div className="flex items-center gap-2">
          <Link href={`/doc/${id}`} className="font-mono text-xs text-ink-muted hover:text-accent transition-colors">
            ← {doc.shortTitle ?? doc.title}
          </Link>
          <span className="font-mono text-xs opacity-40" style={{ color: "var(--color-accent)" }}>//</span>
          <h1 className="font-mono text-lg font-bold uppercase tracking-widest" style={{ color: "var(--color-accent)" }}>
            Historial de cambios
          </h1>
        </div>
      </div>

      {batches.length === 0 ? (
        <p className="rounded border border-dashed border-line bg-surface p-5 font-mono text-xs text-ink-muted">
          // No hay historial todavía. Los cambios se registran a partir de la próxima actualización.
        </p>
      ) : (
        <div className="space-y-8">
          {batches.map((batch) => (
            <section key={batch.at} className="space-y-3">
              <div className="flex items-center gap-2">
                <span className="font-mono text-xs opacity-40" style={{ color: "var(--color-cyan)" }}>//</span>
                <h2 className="font-mono text-xs font-bold uppercase tracking-widest" style={{ color: "var(--color-cyan)" }}>
                  {formatInstant(new Date(batch.at))}
                </h2>
                <span className="font-mono text-xs text-ink-muted">[{batch.items.length} artículo{batch.items.length !== 1 ? "s" : ""}]</span>
                <div className="flex-1 h-px bg-line" />
              </div>

              {batch.items.map(({ sectionId, oldText, oldSourceNotes }) => {
                const s = sectionMap.get(sectionId);
                if (!s) return null;
                const label = s.level === "articulo" ? `Artículo ${s.number ?? ""}`.trim() : `Disposición ${s.number ?? ""}`.trim();
                const anchor = anchorFor(s.key);
                const currText = s.text ?? "";
                const prevText = oldText ?? "";
                const diff = currText !== prevText ? diffLines(prevText, currText) : [];
                const notesChanged = (oldSourceNotes ?? "") !== (s.sourceNotes ?? "");

                return (
                  <details key={sectionId} className="rounded border border-line bg-surface">
                    <summary className="cursor-pointer px-4 py-2 font-mono text-xs font-bold uppercase tracking-widest hover:text-accent transition-colors"
                             style={{ color: "var(--color-accent)" }}>
                      <Link href={`/doc/${id}#${anchor}`} className="hover:underline" onClick={(e) => e.stopPropagation()}>
                        {label}
                      </Link>
                      {s.heading && <span className="ml-2 font-normal normal-case italic text-ink-muted">{s.heading}</span>}
                      {diff.length === 0 && notesChanged && <span className="ml-2 font-normal normal-case text-ink-muted">· notas IMPO cambiaron</span>}
                    </summary>
                    <div className="border-t border-line px-4 py-3 space-y-3">
                      {diff.length > 0 ? (
                        <div className="font-mono text-xs space-y-0.5">
                          {diff.map((d, i) => (
                            <div
                              key={i}
                              className="rounded px-2 py-0.5"
                              style={
                                d.type === "removed"
                                  ? { background: "var(--color-vig-derogado-bg)", color: "var(--color-vig-derogado-text)", textDecoration: "line-through" }
                                  : { background: "rgba(0,255,65,0.08)", color: "var(--color-accent)" }
                              }
                            >
                              {d.type === "removed" ? "−" : "+"} {d.text || <em>(línea vacía)</em>}
                            </div>
                          ))}
                        </div>
                      ) : notesChanged ? (
                        <p className="font-mono text-xs text-ink-muted">El texto del artículo no cambió; sí cambiaron las notas de IMPO.</p>
                      ) : (
                        <p className="font-mono text-xs text-ink-muted">Sin diferencias detectadas.</p>
                      )}
                    </div>
                  </details>
                );
              })}
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
