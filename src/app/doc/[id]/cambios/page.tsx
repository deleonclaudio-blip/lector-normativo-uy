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
  return { title: data ? `Cambios — ${data.doc.shortTitle ?? data.doc.title}` : "Documento no encontrado" };
}

interface ChangeRow {
  sectionId: string;
  savedAt: number;
  oldText: string | null;
  oldSourceNotes: string | null;
}

type Span = { type: "same" | "removed" | "added"; text: string };

function computeWordDiff(prev: string, curr: string): Span[] {
  const a = prev.match(/\S+|\s+/g) ?? [];
  const b = curr.match(/\S+|\s+/g) ?? [];

  if (a.length * b.length > 150_000) {
    // Line-based fallback for very long texts
    const spans: Span[] = [];
    const aLines = prev.split("\n");
    const bLines = curr.split("\n");
    const len = Math.max(aLines.length, bLines.length);
    for (let i = 0; i < len; i++) {
      const al = i < aLines.length ? aLines[i] : null;
      const bl = i < bLines.length ? bLines[i] : null;
      const suffix = i < len - 1 ? "\n" : "";
      if (al === bl) spans.push({ type: "same", text: (al ?? "") + suffix });
      else {
        if (al !== null) spans.push({ type: "removed", text: al + suffix });
        if (bl !== null) spans.push({ type: "added", text: bl + suffix });
      }
    }
    return spans;
  }

  const m = a.length, n = b.length;
  const W = n + 1;
  const dp = new Int32Array((m + 1) * W);
  for (let i = 1; i <= m; i++)
    for (let j = 1; j <= n; j++)
      dp[i * W + j] =
        a[i - 1] === b[j - 1]
          ? dp[(i - 1) * W + (j - 1)] + 1
          : Math.max(dp[(i - 1) * W + j], dp[i * W + (j - 1)]);

  const spans: Span[] = [];
  let i = m, j = n;
  while (i > 0 || j > 0) {
    if (i > 0 && j > 0 && a[i - 1] === b[j - 1]) {
      spans.unshift({ type: "same", text: a[i - 1] });
      i--; j--;
    } else if (j > 0 && (i === 0 || dp[i * W + (j - 1)] >= dp[(i - 1) * W + j])) {
      spans.unshift({ type: "added", text: b[j - 1] });
      j--;
    } else {
      spans.unshift({ type: "removed", text: a[i - 1] });
      i--;
    }
  }
  return spans;
}

function renderSide(spans: Span[], side: "before" | "after") {
  return spans
    .filter((s) => s.type === "same" || (side === "before" ? s.type === "removed" : s.type === "added"))
    .map((s, i) => {
      if (s.type === "same") return <span key={i}>{s.text}</span>;
      return side === "before" ? (
        <mark
          key={i}
          style={{
            background: "rgba(220,38,38,0.18)",
            color: "var(--color-vig-derogado-text)",
            textDecoration: "line-through",
            borderRadius: "2px",
          }}
        >
          {s.text}
        </mark>
      ) : (
        <mark
          key={i}
          style={{ background: "rgba(var(--accent-c),0.15)", color: "var(--color-accent)", borderRadius: "2px" }}
        >
          {s.text}
        </mark>
      );
    });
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
                const wordDiff = currText !== prevText ? computeWordDiff(prevText, currText) : [];
                const notesChanged = (oldSourceNotes ?? "") !== (s.sourceNotes ?? "");

                return (
                  <details key={sectionId} className="rounded border border-line bg-surface">
                    <summary className="cursor-pointer px-4 py-2 font-mono text-xs font-bold uppercase tracking-widest hover:text-accent transition-colors"
                             style={{ color: "var(--color-accent)" }}>
                      <Link href={`/doc/${id}#${anchor}`} className="hover:underline" onClick={(e) => e.stopPropagation()}>
                        {label}
                      </Link>
                      {s.heading && <span className="ml-2 font-normal normal-case italic text-ink-muted">{s.heading}</span>}
                      {wordDiff.length === 0 && notesChanged && <span className="ml-2 font-normal normal-case text-ink-muted">· notas IMPO cambiaron</span>}
                    </summary>
                    <div className="border-t border-line px-4 py-3 space-y-3">
                      {wordDiff.length > 0 ? (
                        <div className="grid grid-cols-2 gap-2">
                          <div
                            className="rounded border p-3 font-serif text-xs leading-relaxed whitespace-pre-wrap"
                            style={{ borderColor: "var(--color-vig-derogado-border)", background: "var(--color-vig-derogado-bg)" }}
                          >
                            <div
                              className="mb-2 font-mono text-[0.6rem] uppercase tracking-widest font-bold"
                              style={{ color: "var(--color-vig-derogado-text)" }}
                            >
                              Antes
                            </div>
                            {renderSide(wordDiff, "before")}
                          </div>
                          <div
                            className="rounded border p-3 font-serif text-xs leading-relaxed whitespace-pre-wrap"
                            style={{ borderColor: "rgba(var(--accent-c),0.25)", background: "rgba(var(--accent-c),0.04)" }}
                          >
                            <div
                              className="mb-2 font-mono text-[0.6rem] uppercase tracking-widest font-bold"
                              style={{ color: "var(--color-accent)" }}
                            >
                              Después
                            </div>
                            {renderSide(wordDiff, "after")}
                          </div>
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
