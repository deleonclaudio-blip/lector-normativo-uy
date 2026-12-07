import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getDb } from "@/db/client";
import { SearchForm } from "@/components/SearchForm";
import { formatCivilDate } from "@/lib/format";

const KIND_LABEL: Record<string, string> = {
  constitucion: "Constitución",
  codigo: "Código",
  texto_ordenado: "Texto ordenado",
  ley: "Ley",
  decreto_ley: "Decreto-ley",
  decreto: "Decreto",
  sentencia: "Sentencia",
};
import { Snippet } from "@/components/Snippet";
import { anchorFor, parseDirectRef, resolveDirectRef, searchArticles, searchNotes, type NoteHit, type SearchResult } from "@/lib/search";

export const dynamic = "force-dynamic";

const PAGE_SIZE = 30;

export async function generateMetadata({ searchParams }: PageProps<"/buscar">): Promise<Metadata> {
  const { q } = await searchParams;
  return { title: typeof q === "string" && q ? `“${q}”` : "Buscar" };
}

export default async function SearchPage({ searchParams }: PageProps<"/buscar">) {
  const params = await searchParams;
  const q = typeof params.q === "string" ? params.q.trim() : "";
  const page = Math.max(1, Number(params.p) || 1);
  const db = getDb();

  let notFoundRef = false;
  const ref = q ? parseDirectRef(q) : null;
  if (ref) {
    const target = resolveDirectRef(db, ref);
    if (target) redirect(`/doc/${target.documentId}${target.sectionKey ? `#${anchorFor(target.sectionKey)}` : ""}`);
    notFoundRef = true;
  }

  let result: SearchResult | null = null;
  let noteHits: NoteHit[] = [];
  let invalid = false;
  if (q) {
    try {
      result = searchArticles(db, q, { limit: PAGE_SIZE, offset: (page - 1) * PAGE_SIZE });
      if (page === 1) noteHits = searchNotes(db, q);
    } catch {
      invalid = true;
    }
  }
  const pages = result ? Math.ceil(result.total / PAGE_SIZE) : 0;

  return (
    <div className="mx-auto max-w-reading space-y-6">
      <h1 className="font-serif text-2xl font-semibold">Buscar</h1>
      <SearchForm defaultValue={q} size="lg" />

      {notFoundRef && (
        <p className="rounded border border-line bg-surface p-3 text-sm">
          No encontré esa norma o artículo entre las normas cargadas. Abajo van los resultados por texto.
        </p>
      )}

      {!q && <p className="text-ink-muted">Escribí una o más palabras para buscar en los artículos.</p>}

      {invalid && (
        <p role="alert" className="rounded border border-accent bg-accent-soft p-3">
          No pude interpretar la búsqueda. Probá con palabras sueltas o una frase entre comillas.
        </p>
      )}

      {noteHits.length > 0 && (
        <section aria-labelledby="res-notas" className="space-y-2">
          <h2 id="res-notas" className="text-sm text-ink-muted">
            En tus notas ({noteHits.length}
            {noteHits.length === 10 ? "+" : ""})
          </h2>
          <ul className="space-y-2">
            {noteHits.map((n) => (
              <li key={n.noteId}>
                <Link
                  href={`/doc/${n.documentId}${n.sectionKey ? `#${anchorFor(n.sectionKey)}` : ""}`}
                  className="block rounded border-l-4 border-accent bg-surface px-3 py-2 hover:bg-accent-soft"
                >
                  <p className="text-xs text-ink-muted">
                    <span className="font-medium text-accent">{n.shortTitle ?? n.documentTitle}</span>
                    {n.sectionNumber ? ` · Artículo ${n.sectionNumber}` : " · toda la norma"}
                  </p>
                  <p className="font-serif text-sm">
                    <Snippet text={n.snippet} />
                  </p>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      {result && (
        <section aria-labelledby="res" className="space-y-4">
          <h2 id="res" className="text-sm text-ink-muted">
            {result.total === 0
              ? "Ningún artículo contiene todas esas palabras."
              : `${result.total.toLocaleString("es-UY")} ${result.total === 1 ? "artículo" : "artículos"}`}
            {pages > 1 ? ` · página ${page} de ${pages}` : ""}
          </h2>

          {result.total === 0 && (
            <ul className="list-disc space-y-1 pl-5 text-sm text-ink-muted">
              <li>Probá con menos palabras: deben aparecer todas.</li>
              <li>Usá un prefijo: <code>imput*</code> encuentra imputado, imputación, imputada.</li>
            </ul>
          )}

          <ol className="space-y-3">
            {result.hits.map((h) => (
              <li key={h.sectionId}>
                <Link
                  href={`/doc/${h.documentId}#${anchorFor(h.sectionKey)}`}
                  className="block rounded border border-line bg-surface p-4 hover:border-accent"
                >
                  <p className="text-sm text-ink-muted">
                    <span className="font-medium text-accent">{h.shortTitle ?? h.documentTitle}</span> · Artículo{" "}
                    {h.number}
                    <span className="float-right text-xs">
                      {KIND_LABEL[h.documentKind] ?? ""}
                      {h.promulgatedAt ? ` · ${formatCivilDate(h.promulgatedAt)}` : ""}
                    </span>
                  </p>
                  {h.heading && <p className="mt-1 font-serif font-semibold">{h.heading}</p>}
                  <p className="mt-2 font-serif text-[0.95rem] leading-relaxed">
                    <Snippet text={h.snippet} />
                  </p>
                </Link>
              </li>
            ))}
          </ol>

          {pages > 1 && (
            <nav aria-label="Páginas de resultados" className="flex justify-between text-sm">
              {page > 1 ? (
                <Link href={`/buscar?q=${encodeURIComponent(q)}&p=${page - 1}`} className="text-accent underline">
                  ← Anteriores
                </Link>
              ) : (
                <span />
              )}
              {page < pages && (
                <Link href={`/buscar?q=${encodeURIComponent(q)}&p=${page + 1}`} className="text-accent underline">
                  Siguientes →
                </Link>
              )}
            </nav>
          )}
        </section>
      )}
    </div>
  );
}
