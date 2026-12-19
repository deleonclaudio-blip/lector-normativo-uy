import type { Metadata } from "next";
import Link from "next/link";
import { getDb } from "@/db/client";
import { NoteItem } from "@/components/NoteItem";
import { NOTE_KINDS, NOTE_KIND_LABEL, isNoteKind, listNotes, noteCounts } from "@/lib/annotations";
import { anchorFor } from "@/lib/search";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Mis notas" };

export default async function NotesPage({ searchParams }: PageProps<"/notas">) {
  const sp = await searchParams;
  const kind = isNoteKind(sp.tipo) ? sp.tipo : undefined;
  const db = getDb();
  const list = listNotes(db, kind);
  const counts = noteCounts(db);
  const total = counts.nota + counts.docencia + counts.revisar;

  return (
    <div className="mx-auto max-w-reading space-y-6">
      {/* Header HUD */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line pb-4">
        <div className="flex items-center gap-2">
          <span className="font-mono text-xs opacity-40" style={{ color: "var(--color-accent)" }}>//</span>
          <h1 className="font-mono text-lg font-bold uppercase tracking-widest" style={{ color: "var(--color-accent)" }}>
            Mis notas
          </h1>
          {total > 0 && (
            <span className="font-mono text-xs text-ink-muted">[{total}]</span>
          )}
        </div>
        {total > 0 && (
          <div className="flex items-center gap-2 font-mono text-xs text-ink-muted">
            <span style={{ color: "var(--color-cyan)", opacity: 0.7 }}>//</span>
            <span>exportar:</span>
            <a href="/notas/exportar" className="underline transition-colors hover:text-accent">
              solo notas
            </a>
            <span>·</span>
            <a href="/notas/exportar?texto=1" className="underline transition-colors hover:text-accent">
              con texto
            </a>
          </div>
        )}
      </div>

      {/* Tabs */}
      <nav aria-label="Filtrar por tipo" className="flex flex-wrap gap-2">
        <Link
          href="/notas"
          aria-current={!kind ? "page" : undefined}
          className={`rounded border px-3 py-1 font-mono text-xs font-semibold uppercase tracking-wide transition-all ${
            !kind
              ? "border-accent bg-accent-soft text-accent"
              : "border-line text-ink-muted hover:border-accent hover:text-accent"
          }`}
        >
          Todas <span className="tabular-nums">({total})</span>
        </Link>
        {NOTE_KINDS.map((k) => (
          <Link
            key={k}
            href={`/notas?tipo=${k}`}
            aria-current={kind === k ? "page" : undefined}
            className={`rounded border px-3 py-1 font-mono text-xs font-semibold uppercase tracking-wide transition-all ${
              kind === k
                ? "border-accent bg-accent-soft text-accent"
                : "border-line text-ink-muted hover:border-accent hover:text-accent"
            }`}
          >
            {NOTE_KIND_LABEL[k]} <span className="tabular-nums">({counts[k]})</span>
          </Link>
        ))}
      </nav>

      {list.length === 0 ? (
        <div className="rounded border border-dashed border-line bg-surface p-6">
          <p className="font-mono text-xs mb-1" style={{ color: "var(--color-accent)", opacity: 0.7 }}>
            // estado: vacío
          </p>
          <p className="font-mono text-sm font-semibold text-ink">
            {kind ? `No hay notas de tipo "${NOTE_KIND_LABEL[kind]}"` : "Todavía no escribiste notas."}
          </p>
          <p className="mt-2 font-mono text-xs text-ink-muted leading-relaxed">
            Abrí un artículo y usá &quot;+ Agregar nota&quot;. Las de tipo &quot;Revisar&quot; sirven como lista de pendientes.
          </p>
        </div>
      ) : (
        <ul className="stagger-list space-y-3">
          {list.map((n) => (
            <li key={n.id} className="calc-card rounded border border-line bg-surface overflow-hidden hover:border-accent">
              <Link
                href={`/doc/${n.documentId}${n.sectionKey ? `#${anchorFor(n.sectionKey)}` : ""}`}
                className="group block px-4 pt-3 pb-2 font-mono text-xs text-ink-muted hover:text-ink transition-colors"
              >
                <span
                  className="font-bold transition-colors group-hover:drop-shadow-[0_0_6px_rgba(var(--accent-c),0.5)]"
                  style={{ color: "var(--color-accent)" }}
                >
                  {n.shortTitle ?? n.documentTitle}
                </span>
                {n.sectionNumber ? ` · Art. ${n.sectionNumber}` : " · toda la norma"}
                {n.sectionHeading ? ` · ${n.sectionHeading}` : ""}
              </Link>
              {n.sectionTextPreview && (
                <p className="px-4 pb-2 font-serif text-xs text-ink-muted leading-snug line-clamp-2 border-b border-line" style={{ opacity: 0.7 }}>
                  {n.sectionTextPreview}
                </p>
              )}
              <div className="px-4 pb-3 pt-2">
                <NoteItem note={{ id: n.id, documentId: n.documentId, sectionId: n.sectionId, kind: n.kind, body: n.body }} />
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
