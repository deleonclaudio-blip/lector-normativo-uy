import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getDb } from "@/db/client";
import { getDocument, type DocumentWithSections } from "@/lib/documents";
import { formatCivilDate, formatInstant } from "@/lib/format";
import { anchorFor } from "@/lib/search";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: PageProps<"/doc/[id]">): Promise<Metadata> {
  const { id } = await params;
  const data = getDocument(getDb(), id);
  return { title: data ? (data.doc.shortTitle ?? data.doc.title) : "Norma no encontrada" };
}

const LEVEL_LABEL: Record<string, string> = {
  parte: "Parte",
  libro: "Libro",
  titulo: "Título",
  capitulo: "Capítulo",
  seccion: "Sección",
  subseccion: "Subsección",
};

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

export default async function DocumentPage({ params }: PageProps<"/doc/[id]">) {
  const { id } = await params;
  const data = getDocument(getDb(), id);
  if (!data) notFound();
  const { doc, sections } = data;
  const articleCount = sections.filter((s) => s.level === "articulo").length;

  return (
    <div className="mx-auto max-w-reading">
      <header className="space-y-3 border-b border-line pb-6">
        {doc.shortTitle && <p className="text-sm font-medium uppercase tracking-wide text-accent">{doc.shortTitle}</p>}
        <h1 className="font-serif text-3xl font-semibold leading-tight">{doc.title}</h1>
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
          <dd>{articleCount}</dd>
        </dl>
        <SourceBox doc={doc} />
      </header>

      <div className="pb-16">
        {sections.map((s) =>
          s.level === "articulo" ? (
            <Article key={s.id} section={s} />
          ) : (
            <h2 key={s.id} className={headingClass(s.level)}>
              {LEVEL_LABEL[s.level] ? `${LEVEL_LABEL[s.level]} ${s.number ?? ""}`.trim() : null}
              {s.heading && (
                <span className="block text-[0.9em] font-normal">{s.heading}</span>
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

function Article({ section }: { section: DocumentWithSections["sections"][number] }) {
  const missing = section.sourceState === "missing_in_source";
  return (
    <article id={anchorFor(section.key)} className="mt-6 rounded px-2 py-1 -mx-2">
      <h3 className="font-serif text-base font-semibold">
        <a href={`#${anchorFor(section.key)}`} className="hover:underline">
          Artículo {section.number}
        </a>
        {section.heading && <span className="font-normal italic"> · {section.heading}</span>}
      </h3>
      {missing && (
        <p className="mt-1 text-sm text-accent">Este artículo ya no figura en IMPO desde la última actualización.</p>
      )}
      {section.text ? (
        <div className="mt-2 space-y-3 font-serif text-reading leading-relaxed">
          {section.text.split("\n\n").map((p, i) => (
            <p key={i}>{p}</p>
          ))}
        </div>
      ) : (
        <p className="mt-2 text-sm italic text-ink-muted">Sin texto en la fuente: ver notas de IMPO.</p>
      )}
      {section.sourceNotes && (
        <details className="mt-2 text-sm">
          <summary className="cursor-pointer text-ink-muted">Notas de IMPO</summary>
          <div className="mt-1 space-y-1 border-l-2 border-line pl-3 text-ink-muted">
            {section.sourceNotes.split("\n").map((l, i) => (
              <p key={i}>{l}</p>
            ))}
          </div>
        </details>
      )}
    </article>
  );
}
