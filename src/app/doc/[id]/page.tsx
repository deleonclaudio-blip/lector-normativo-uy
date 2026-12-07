import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getDb } from "@/db/client";
import { DocFind } from "@/components/DocFind";
import { FavoriteButton } from "@/components/FavoriteButton";
import { Highlighted } from "@/components/Highlighted";
import { NoteEditor } from "@/components/NoteEditor";
import { NoteItem } from "@/components/NoteItem";
import { SourceNotes } from "@/components/SourceNotes";
import { favoritesForDocument, notesForDocument } from "@/lib/annotations";
import { getDocument, type DocumentWithSections } from "@/lib/documents";
import { formatCivilDate, formatInstant } from "@/lib/format";
import { countHits, termsOf } from "@/lib/highlight";
import { loadedDocumentPaths } from "@/lib/impoLinks";
import { LEVEL_LABEL } from "@/lib/labels";
import { anchorFor } from "@/lib/search";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: PageProps<"/doc/[id]">): Promise<Metadata> {
  const { id } = await params;
  const data = getDocument(getDb(), id);
  return { title: data ? (data.doc.shortTitle ?? data.doc.title) : "Norma no encontrada" };
}

function headingClass(level: string) {
  switch (level) {
    case "parte":
    case "libro":
      return "mt-12 font-serif text-2xl font-semibold";
    case "titulo":
      return "mt-10 font-serif text-xl font-semibold";
    case "capitulo":
      return "mt-8 font-serif text-lg font-semibold";
    default:
      return "mt-6 font-serif text-base font-semibold uppercase tracking-wide text-ink-muted";
  }
}

type Section = DocumentWithSections["sections"][number];
type Note = ReturnType<typeof notesForDocument>[number];

export default async function DocumentPage({ params, searchParams }: PageProps<"/doc/[id]">) {
  const { id } = await params;
  const sp = await searchParams;
  const query = typeof sp.q === "string" ? sp.q.trim() : "";
  const db = getDb();
  const data = getDocument(db, id);
  if (!data) notFound();
  const { doc, sections } = data;

  const terms = termsOf(query);
  const notesBySection = new Map<string, Note[]>();
  for (const n of notesForDocument(db, id)) {
    const k = n.sectionId ?? "";
    notesBySection.set(k, [...(notesBySection.get(k) ?? []), n]);
  }
  const favs = new Set(favoritesForDocument(db, id).map((f) => f.sectionId ?? ""));
  const loaded = loadedDocumentPaths(db);
  const articleCount = sections.filter((s) => s.level === "articulo").length;
  const hits = terms.length
    ? sections.reduce((n, s) => n + countHits(s.heading, terms) + countHits(s.text, terms), 0)
    : 0;
  const docNotes = notesBySection.get("") ?? [];

  return (
    <div className="mx-auto max-w-reading">
      <header className="space-y-3 pb-4">
        {doc.shortTitle && <p className="text-sm font-medium uppercase tracking-wide text-accent">{doc.shortTitle}</p>}
        <h1 className="font-serif text-3xl font-semibold leading-tight">
          {doc.title}
          <FavoriteButton documentId={doc.id} sectionId={null} active={favs.has("")} what="la norma" />
        </h1>
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
          {doc.number && (
            <>
              <dt className="text-ink-muted">Número</dt>
              <dd>
                {doc.number}
                {doc.year ? ` (${doc.year})` : ""}
              </dd>
            </>
          )}
          {doc.promulgatedAt && (
            <>
              <dt className="text-ink-muted">Promulgación</dt>
              <dd>{formatCivilDate(doc.promulgatedAt)}</dd>
            </>
          )}
          {doc.publishedAt && (
            <>
              <dt className="text-ink-muted">Publicación</dt>
              <dd>{formatCivilDate(doc.publishedAt)}</dd>
            </>
          )}
          <dt className="text-ink-muted">Artículos</dt>
          <dd>
            {articleCount} · <Link href={`/doc/${doc.id}/indice`} className="text-accent underline">ver índice</Link>
          </dd>
        </dl>
        <SourceBox doc={doc} />
        <section aria-label="Notas sobre la norma" className="space-y-2">
          {docNotes.map((n) => (
            <NoteItem key={n.id} note={n} />
          ))}
          <NoteEditor documentId={doc.id} sectionId={null} label="+ Nota sobre toda la norma" />
        </section>
      </header>

      <div className="sticky top-[3.6rem] z-[5] -mx-2 border-y border-line bg-paper/95 px-2 py-2 backdrop-blur">
        <DocFind query={query} total={hits} />
      </div>

      <div className="pb-16">
        {sections.map((s) =>
          s.level !== "articulo" && s.sourceState === "missing_in_source" ? null : s.level === "articulo" ? (
            <Article
              key={s.id}
              documentId={doc.id}
              section={s}
              terms={terms}
              notes={notesBySection.get(s.id) ?? []}
              favorite={favs.has(s.id)}
              loaded={loaded}
            />
          ) : (
            <h2 key={s.id} id={anchorFor(s.key)} className={headingClass(s.level)}>
              {LEVEL_LABEL[s.level] ? `${LEVEL_LABEL[s.level]} ${s.number ?? ""}`.trim() : null}
              {s.heading && (
                <span className="block text-[0.9em] font-normal">
                  <Highlighted text={s.heading} terms={terms} />
                </span>
              )}
            </h2>
          ),
        )}
      </div>
    </div>
  );
}

function SourceBox({ doc }: { doc: DocumentWithSections["doc"] }) {
  return (
    <aside aria-label="Fuente y vigencia" className="rounded border border-line bg-surface p-3 text-sm">
      <p>
        <strong>Texto al {formatInstant(doc.fetchedAt) ?? "—"}</strong>
        {doc.sourceLegend ? ` · IMPO lo informa como “${doc.sourceLegend}”` : ""}.
      </p>
      <p className="mt-1 text-ink-muted">
        Versión no oficial. Antes de citarlo, verificá la vigencia en la fuente
        {doc.sourceUrl && (
          <>
            {": "}
            <a href={doc.sourceUrl} className="text-accent underline" target="_blank" rel="noreferrer">
              ver en IMPO
            </a>
          </>
        )}
        .
      </p>
      {doc.source === "impo" && (
        <p className="mt-1 text-xs text-ink-muted">
          Fuente: IMPO – Centro de Información Oficial. Datos reutilizados bajo la Licencia de Datos Abiertos – Uruguay
          (Decreto 54/017).
        </p>
      )}
    </aside>
  );
}

function Article({
  documentId,
  section,
  terms,
  notes,
  favorite,
  loaded,
}: {
  documentId: string;
  section: Section;
  terms: string[];
  notes: Note[];
  favorite: boolean;
  loaded: Map<string, string>;
}) {
  const anchor = anchorFor(section.key);
  const missing = section.sourceState === "missing_in_source";
  return (
    <article id={anchor} className="-mx-2 mt-6 rounded px-2 py-1">
      <h3 className="flex items-start gap-1 font-serif text-base font-semibold">
        <span className="flex-1">
          <a href={`#${anchor}`} className="hover:underline">
            Artículo {section.number}
          </a>
          {section.heading && (
            <span className="font-normal italic">
              {" · "}
              <Highlighted text={section.heading} terms={terms} />
            </span>
          )}
        </span>
        <FavoriteButton documentId={documentId} sectionId={section.id} active={favorite} what={`el artículo ${section.number}`} />
      </h3>
      {missing && (
        <p className="mt-1 text-sm text-accent">Este artículo ya no figura en IMPO desde la última actualización.</p>
      )}
      {section.text ? (
        <div className="mt-2 space-y-3 font-serif text-reading leading-relaxed">
          {section.text.split("\n\n").map((p, i) => (
            <p key={i}>
              <Highlighted text={p} terms={terms} />
            </p>
          ))}
        </div>
      ) : (
        <p className="mt-2 text-sm italic text-ink-muted">Sin texto en la fuente: ver notas de IMPO.</p>
      )}
      {section.sourceNotes && (
        <details className="mt-2 text-sm">
          <summary className="cursor-pointer text-ink-muted">Notas de IMPO</summary>
          <SourceNotes text={section.sourceNotes} links={section.sourceNoteLinks} loaded={loaded} />
        </details>
      )}
      <div className="mt-2 space-y-2">
        {notes.map((n) => (
          <NoteItem key={n.id} note={n} />
        ))}
        <NoteEditor documentId={documentId} sectionId={section.id} />
      </div>
    </article>
  );
}
