import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getDb } from "@/db/client";
import { SearchForm } from "@/components/SearchForm";
import { listDocuments } from "@/lib/documents";
import { formatCivilDate } from "@/lib/format";
import { KIND_LABEL, docLabel } from "@/lib/labels";

import { Snippet } from "@/components/Snippet";
import { anchorFor, parseDirectRef, resolveDirectRef, searchArticles, searchNotes, type NoteHit, type SearchResult } from "@/lib/search";

export const dynamic = "force-dynamic";

const PAGE_SIZE = 30;
const ORDERS = { relevancia: "Relevancia", reciente: "Más recientes", antigua: "Más antiguas" } as const;
type Order = keyof typeof ORDERS;

const one = (v: string | string[] | undefined) => (typeof v === "string" ? v.trim() : "");
const year = (v: string) => (/^\d{4}$/.test(v) ? Number(v) : undefined);

interface Filters {
  tipo: string;
  norma: string;
  desde: string;
  hasta: string;
  orden: Order;
}

/** URL de búsqueda conservando los filtros activos; omite los vacíos. */
function searchHref(q: string, f: Filters, page = 1) {
  const u = new URLSearchParams({ q });
  if (f.tipo) u.set("tipo", f.tipo);
  if (f.norma) u.set("norma", f.norma);
  if (f.desde) u.set("desde", f.desde);
  if (f.hasta) u.set("hasta", f.hasta);
  if (f.orden !== "relevancia") u.set("orden", f.orden);
  if (page > 1) u.set("p", String(page));
  return `/buscar?${u}`;
}

export async function generateMetadata({ searchParams }: PageProps<"/buscar">): Promise<Metadata> {
  const { q } = await searchParams;
  return { title: typeof q === "string" && q ? `“${q}”` : "Buscar" };
}

export default async function SearchPage({ searchParams }: PageProps<"/buscar">) {
  const params = await searchParams;
  const base = one(params.q);
  const page = Math.max(1, Number(params.p) || 1);
  const orden = one(params.orden);
  const f: Filters = {
    tipo: one(params.tipo),
    norma: one(params.norma),
    desde: year(one(params.desde)) ? one(params.desde) : "",
    hasta: year(one(params.hasta)) ? one(params.hasta) : "",
    orden: orden in ORDERS ? (orden as Order) : "relevancia",
  };
  // "Buscar dentro de los resultados": las palabras nuevas se suman a la consulta (todas deben aparecer).
  const extra = one(params.mas);
  if (extra) redirect(searchHref(`${base} ${extra}`.trim(), f));
  const q = base;
  const db = getDb();
  const docs = listDocuments(db, { withJudgments: true });
  const kinds = [...new Set(docs.map((d) => d.kind))];
  const filtered = Boolean(f.tipo || f.norma || f.desde || f.hasta);

  let notFoundRef = false;
  const ref = q && !filtered ? parseDirectRef(q) : null;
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
      result = searchArticles(db, q, {
        limit: PAGE_SIZE,
        offset: (page - 1) * PAGE_SIZE,
        kind: f.tipo || undefined,
        documentId: f.norma || undefined,
        fromYear: year(f.desde),
        toYear: year(f.hasta),
        order: f.orden,
      });
      if (page === 1 && !filtered) noteHits = searchNotes(db, q);
    } catch {
      invalid = true;
    }
  }
  const pages = result ? Math.ceil(result.total / PAGE_SIZE) : 0;

  return (
    <div className="mx-auto max-w-reading space-y-6">
      <h1 className="font-serif text-2xl font-semibold">Buscar</h1>
      <SearchForm defaultValue={q} size="lg" />

      {q && (
        <details open={filtered || f.orden !== "relevancia" ? true : undefined} className="rounded border border-line bg-surface p-3 text-sm">
          <summary className="cursor-pointer font-medium">
            Filtros y orden
            {filtered && <span className="ml-2 font-normal text-accent">(activos)</span>}
          </summary>
          <form action="/buscar" method="get" className="mt-3 grid gap-3 sm:grid-cols-2">
            <input type="hidden" name="q" value={q} />
            <div className="space-y-1">
              <label htmlFor="f-tipo" className="block text-ink-muted">Tipo</label>
              <select id="f-tipo" name="tipo" defaultValue={f.tipo} className="w-full rounded border border-line bg-paper px-2 py-1.5">
                <option value="">Todos</option>
                {kinds.map((k) => (
                  <option key={k} value={k}>
                    {KIND_LABEL[k] ?? k}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1">
              <label htmlFor="f-norma" className="block text-ink-muted">Norma</label>
              <select id="f-norma" name="norma" defaultValue={f.norma} className="w-full rounded border border-line bg-paper px-2 py-1.5">
                <option value="">Todas</option>
                {docs.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.shortTitle && d.kind !== "sentencia" ? `${d.shortTitle} – ${d.title}` : d.title}
                  </option>
                ))}
              </select>
            </div>
            <fieldset className="space-y-1">
              <legend className="text-ink-muted">Fecha de la norma (año)</legend>
              <div className="flex items-center gap-2">
                <label htmlFor="f-desde" className="sr-only">Desde el año</label>
                <input id="f-desde" name="desde" inputMode="numeric" pattern="\d{4}" placeholder="desde" defaultValue={f.desde} className="w-24 rounded border border-line bg-paper px-2 py-1.5" />
                <span aria-hidden>–</span>
                <label htmlFor="f-hasta" className="sr-only">Hasta el año</label>
                <input id="f-hasta" name="hasta" inputMode="numeric" pattern="\d{4}" placeholder="hasta" defaultValue={f.hasta} className="w-24 rounded border border-line bg-paper px-2 py-1.5" />
              </div>
            </fieldset>
            <div className="space-y-1">
              <label htmlFor="f-orden" className="block text-ink-muted">Orden</label>
              <select id="f-orden" name="orden" defaultValue={f.orden} className="w-full rounded border border-line bg-paper px-2 py-1.5">
                {Object.entries(ORDERS).map(([v, l]) => (
                  <option key={v} value={v}>
                    {l}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex items-center gap-3 sm:col-span-2">
              <button type="submit" className="rounded bg-accent px-3 py-1.5 font-medium text-surface">
                Aplicar
              </button>
              {(filtered || f.orden !== "relevancia") && (
                <Link href={`/buscar?q=${encodeURIComponent(q)}`} className="text-ink-muted underline">
                  Quitar filtros
                </Link>
              )}
            </div>
          </form>
        </details>
      )}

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

          {result.total > 1 && (
            <form action="/buscar" method="get" role="search" aria-label="Buscar dentro de los resultados" className="flex gap-2 text-sm">
              <input type="hidden" name="q" value={q} />
              {f.tipo && <input type="hidden" name="tipo" value={f.tipo} />}
              {f.norma && <input type="hidden" name="norma" value={f.norma} />}
              {f.desde && <input type="hidden" name="desde" value={f.desde} />}
              {f.hasta && <input type="hidden" name="hasta" value={f.hasta} />}
              {f.orden !== "relevancia" && <input type="hidden" name="orden" value={f.orden} />}
              <label htmlFor="q-mas" className="sr-only">
                Palabras que también deben aparecer
              </label>
              <input id="q-mas" name="mas" type="search" placeholder="Buscar dentro de estos resultados…" className="min-w-0 flex-1 rounded border border-line bg-surface px-2 py-1.5" />
              <button type="submit" className="rounded border border-accent px-3 text-accent">
                Refinar
              </button>
            </form>
          )}

          {result.total === 0 && filtered && (
            <p className="text-sm text-ink-muted">
              Hay filtros activos.{" "}
              <Link href={`/buscar?q=${encodeURIComponent(q)}`} className="text-accent underline">
                Buscar sin filtros
              </Link>
            </p>
          )}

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
                    <span className="font-medium text-accent">{h.documentKind === "sentencia" ? h.documentTitle : docLabel({ kind: h.documentKind, shortTitle: h.shortTitle, number: h.documentNumber, title: h.documentTitle })}</span>
                    {h.number ? ` · Artículo ${h.number}` : ""}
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
                <Link href={searchHref(q, f, page - 1)} className="text-accent underline">
                  ← Anteriores
                </Link>
              ) : (
                <span />
              )}
              {page < pages && (
                <Link href={searchHref(q, f, page + 1)} className="text-accent underline">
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
