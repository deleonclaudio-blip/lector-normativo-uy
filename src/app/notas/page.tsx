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

  const tab = (href: string, label: string, n: number, active: boolean) => (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={`rounded-full border px-3 py-1 text-sm ${active ? "border-accent bg-accent-soft text-accent" : "border-line text-ink-muted hover:border-accent"}`}
    >
      {label} <span className="tabular-nums">({n})</span>
    </Link>
  );

  return (
    <div className="mx-auto max-w-reading space-y-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h1 className="font-serif text-2xl font-semibold">Mis notas</h1>
        {total > 0 && (
          <p className="text-sm">
            Exportar a Markdown:{" "}
            <a href="/notas/exportar" className="text-accent underline">
              solo notas
            </a>
            {" · "}
            <a href="/notas/exportar?texto=1" className="text-accent underline">
              con el texto de cada artículo
            </a>
          </p>
        )}
      </div>
      <nav aria-label="Filtrar por tipo" className="flex flex-wrap gap-2">
        {tab("/notas", "Todas", total, !kind)}
        {NOTE_KINDS.map((k) => tab(`/notas?tipo=${k}`, NOTE_KIND_LABEL[k], counts[k], kind === k))}
      </nav>
      {list.length === 0 ? (
        <div className="rounded border border-dashed border-line bg-surface p-5 text-ink-muted">
          <p className="font-medium text-ink">{kind ? `No hay notas de tipo “${NOTE_KIND_LABEL[kind]}”.` : "Todavía no escribiste notas."}</p>
          <p className="mt-1 text-sm">Abrí un artículo y usá “+ Agregar nota”. Las de tipo “Revisar” sirven como lista de pendientes.</p>
        </div>
      ) : (
        <ul className="space-y-4">
          {list.map((n) => (
            <li key={n.id} className="space-y-1">
              <Link
                href={`/doc/${n.documentId}${n.sectionKey ? `#${anchorFor(n.sectionKey)}` : ""}`}
                className="text-sm text-ink-muted hover:text-accent hover:underline"
              >
                <span className="font-medium text-accent">{n.shortTitle ?? n.documentTitle}</span>
                {n.sectionNumber ? ` · Artículo ${n.sectionNumber}` : " · toda la norma"}
                {n.sectionHeading ? ` · ${n.sectionHeading}` : ""}
              </Link>
              <NoteItem note={{ id: n.id, documentId: n.documentId, sectionId: n.sectionId, kind: n.kind, body: n.body }} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
