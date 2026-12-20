import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getDb } from "@/db/client";
import { SearchForm } from "@/components/SearchForm";
import { listDocuments } from "@/lib/documents";
import { formatCivilDate } from "@/lib/format";
import { KIND_LABEL, docLabel } from "@/lib/labels";

import { Snippet } from "@/components/Snippet";
import { listCourts, parseJudgmentQuery, searchJudgments } from "@/lib/judgments";
import {
  anchorFor,
  parseDirectRef,
  resolveDirectRef,
  searchArticles,
  searchByDocument,
  searchNotes,
  type GroupedResult,
  type NoteHit,
  type SearchHit,
  type SearchResult,
} from "@/lib/search";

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
  vista: "articulos" | "normas";
  tribunal: string;
}

const NO_FILTERS = { tipo: "", norma: "", desde: "", hasta: "", orden: "relevancia", tribunal: "" } as const;

/** URL de búsqueda conservando los filtros activos; omite los vacíos. */
function searchHref(q: string, f: Filters, page = 1) {
  const u = new URLSearchParams({ q });
  if (f.tipo) u.set("tipo", f.tipo);
  if (f.norma) u.set("norma", f.norma);
  if (f.desde) u.set("desde", f.desde);
  if (f.hasta) u.set("hasta", f.hasta);
  if (f.orden !== "relevancia") u.set("orden", f.orden);
  if (f.vista === "normas") u.set("vista", "normas");
  if (f.tribunal) u.set("tribunal", f.tribunal);
  if (page > 1) u.set("p", String(page));
  return `/buscar?${u}`;
}

export async function generateMetadata({ searchParams }: PageProps<"/buscar">): Promise<Metadata> {
  const { q } = await searchParams;
  return { title: typeof q === "string" && q ? `Buscar: ${q.slice(0, 60)}` : "Buscar" };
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
    // con una sola norma elegida, agrupar no tiene sentido
    vista: one(params.vista) === "normas" && !one(params.norma) ? "normas" : "articulos",
    tribunal: one(params.tribunal),
  };
  // "Buscar dentro de los resultados": las palabras nuevas se suman a la consulta (todas deben aparecer).
  const extra = one(params.mas);
  if (extra) redirect(searchHref(`${base} ${extra}`.trim(), f));
  const q = base;
  const db = getDb();
  // la lista de «Norma» lleva solo normas: con las 13.000 sentencias cada búsqueda pesaba más de 4 MB
  const docs = listDocuments(db);
  const kinds = (db.$client.prepare("SELECT DISTINCT kind FROM documents").all() as Array<{ kind: string }>).map((r) => r.kind);
  // si se llegó filtrando por una sentencia (enlace «buscar dentro»), que siga elegida
  const chosen =
    f.norma && !docs.some((d) => d.id === f.norma)
      ? (db.$client.prepare("SELECT id, title FROM documents WHERE id = ?").get(f.norma) as { id: string; title: string } | undefined)
      : undefined;
  const courts = listCourts(db);
  const filtered = Boolean(f.tipo || f.norma || f.desde || f.hasta || f.tribunal);

  let notFoundRef = false;
  const ref = q && !filtered ? parseDirectRef(q) : null;
  if (ref) {
    const target = resolveDirectRef(db, ref);
    if (target) redirect(`/doc/${target.documentId}${target.sectionKey ? `#${anchorFor(target.sectionKey)}` : ""}`);
    notFoundRef = true;
  }

  const vigRows = db.$client
    .prepare(
      `SELECT document_id,
              COUNT(*) AS total,
              SUM(CASE WHEN
                (LOWER(source_notes) LIKE '%derogado por:%' OR LOWER(source_notes) LIKE '%derogada por:%'
                 OR LOWER(source_notes) LIKE '%suprimido por:%' OR LOWER(source_notes) LIKE '%suprimida por:%')
                AND LOWER(source_notes) NOT LIKE '%anteriormente derogado%'
                AND LOWER(source_notes) NOT LIKE '%anteriormente suprimido%'
              THEN 1 ELSE 0 END) AS derogated
       FROM sections WHERE level='articulo' GROUP BY document_id`,
    )
    .all() as Array<{ document_id: string; total: number; derogated: number }>;

  const vigMap = new Map<string, "vigente" | "derogado" | "parcial">();
  for (const r of vigRows) {
    if (r.total === 0) continue;
    vigMap.set(r.document_id, r.derogated === 0 ? "vigente" : r.derogated >= r.total ? "derogado" : "parcial");
  }

  let result: SearchResult | null = null;
  let grouped: GroupedResult | null = null;
  let noteHits: NoteHit[] = [];
  let invalid = false;
  if (q) {
    try {
      const opts = {
        kind: f.tipo || undefined,
        documentId: f.norma || undefined,
        fromYear: year(f.desde),
        toYear: year(f.hasta),
        order: f.orden,
        court: f.tribunal || undefined,
      };
      if (f.vista === "normas") {
        grouped = searchByDocument(db, q, opts);
        result = grouped && { total: grouped.total, hits: [] };
      } else result = searchArticles(db, q, { ...opts, limit: PAGE_SIZE, offset: (page - 1) * PAGE_SIZE });
      if (page === 1 && !filtered) noteHits = searchNotes(db, q);
    } catch {
      invalid = true;
    }
  }
  const pages = result && !grouped ? Math.ceil(result.total / PAGE_SIZE) : 0;

  // «1234/2023», «IUE 88-22/2017», «SCJ 1234»: el número, la IUE y la sede no están en el texto del fallo,
  // así que se buscan aparte entre los datos de las sentencias
  const jq = q && page === 1 && (!f.tipo || f.tipo === "sentencia") && !f.norma ? parseJudgmentQuery(q) : null;
  const judgmentHits =
    jq && (jq.numbers.length || jq.iues.length || jq.iueParts.length || jq.courts.length)
      ? searchJudgments(db, { q, court: f.tribunal || undefined })
      : null;

  // clases reutilizables para inputs/selects oscuros
  const inputCls = "w-full rounded border border-line bg-paper px-2 py-1.5 font-mono text-sm text-ink focus:outline-none focus:border-accent focus:shadow-[0_0_0_1px_rgba(var(--accent-c),0.2)] transition-all";

  return (
    <div className="mx-auto max-w-reading space-y-6">
      {/* Título HUD */}
      <div className="relative pl-4 border-l-2 border-accent">
        <p className="font-mono text-xs tracking-widest uppercase mb-1" style={{ color: "var(--color-accent)", opacity: 0.6 }}>
          {q ? `query: "${q}"` : "búsqueda normativa"}
        </p>
        <h1 className="font-mono text-2xl font-bold" style={{ color: "var(--color-accent)", textShadow: "0 0 12px rgba(var(--accent-c),0.4)" }}>
          Buscar
        </h1>
      </div>

      <SearchForm defaultValue={q} size="lg" />

      {q && (
        <details open={filtered || f.orden !== "relevancia" ? true : undefined} className="rounded border border-line bg-surface text-sm overflow-hidden">
          <summary className="cursor-pointer px-4 py-3 font-mono text-xs uppercase tracking-widest hover:bg-accent-soft transition-colors" style={{ color: "var(--color-cyan)" }}>
            <span>// Filtros y orden</span>
            {filtered && (
              <span className="ml-2 font-bold" style={{ color: "var(--color-accent)" }}>[activos]</span>
            )}
          </summary>
          <form action="/buscar" method="get" className="px-4 pb-4 pt-3 grid gap-3 sm:grid-cols-2 border-t border-line">
            <input type="hidden" name="q" value={q} />
            {f.vista === "normas" && <input type="hidden" name="vista" value="normas" />}
            <div className="space-y-1">
              <label htmlFor="f-tipo" className="block font-mono text-xs uppercase tracking-wide text-ink-muted">Tipo</label>
              <select id="f-tipo" name="tipo" defaultValue={f.tipo} className={inputCls}>
                <option value="">Todos</option>
                {kinds.map((k) => (
                  <option key={k} value={k}>{KIND_LABEL[k] ?? k}</option>
                ))}
              </select>
            </div>
            <div className="space-y-1">
              <label htmlFor="f-norma" className="block font-mono text-xs uppercase tracking-wide text-ink-muted">Norma</label>
              <select id="f-norma" name="norma" defaultValue={f.norma} className={inputCls}>
                <option value="">Todas</option>
                {chosen && <option value={chosen.id}>{chosen.title}</option>}
                {docs.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.shortTitle && d.kind !== "sentencia" ? `${d.shortTitle} – ${d.title}` : d.title}
                  </option>
                ))}
              </select>
            </div>
            {courts.length > 0 && (
              <div className="space-y-1">
                <label htmlFor="f-tribunal" className="block font-mono text-xs uppercase tracking-wide text-ink-muted">Tribunal</label>
                <select id="f-tribunal" name="tribunal" defaultValue={f.tribunal} className={inputCls}>
                  <option value="">Todos</option>
                  {courts.map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              </div>
            )}
            <fieldset className="space-y-1">
              <legend className="font-mono text-xs uppercase tracking-wide text-ink-muted">Año</legend>
              <div className="flex items-center gap-2">
                <label htmlFor="f-desde" className="sr-only">Desde</label>
                <input id="f-desde" name="desde" inputMode="numeric" pattern="\d{4}" placeholder="desde" defaultValue={f.desde} className="w-24 rounded border border-line bg-paper px-2 py-1.5 font-mono text-sm text-ink focus:outline-none focus:border-accent transition-all" />
                <span aria-hidden className="text-ink-muted">–</span>
                <label htmlFor="f-hasta" className="sr-only">Hasta</label>
                <input id="f-hasta" name="hasta" inputMode="numeric" pattern="\d{4}" placeholder="hasta" defaultValue={f.hasta} className="w-24 rounded border border-line bg-paper px-2 py-1.5 font-mono text-sm text-ink focus:outline-none focus:border-accent transition-all" />
              </div>
            </fieldset>
            <div className="space-y-1">
              <label htmlFor="f-orden" className="block font-mono text-xs uppercase tracking-wide text-ink-muted">Orden</label>
              <select id="f-orden" name="orden" defaultValue={f.orden} className={inputCls}>
                {Object.entries(ORDERS).map(([v, l]) => (
                  <option key={v} value={v}>{l}</option>
                ))}
              </select>
            </div>
            <div className="flex items-center gap-3 sm:col-span-2">
              <button
                type="submit"
                className="rounded border border-accent bg-accent-soft px-3 py-1.5 font-mono text-xs uppercase tracking-wider text-accent hover:bg-accent hover:text-paper transition-all"
              >
                Aplicar
              </button>
              {(filtered || f.orden !== "relevancia") && (
                <Link href={searchHref(q, { ...NO_FILTERS, vista: f.vista })} className="font-mono text-xs text-ink-muted hover:text-accent underline transition-colors">
                  Quitar filtros
                </Link>
              )}
            </div>
          </form>
        </details>
      )}

      {notFoundRef && (
        <p className="rounded border border-line bg-surface px-4 py-3 font-mono text-xs text-ink-muted">
          <span style={{ color: "var(--color-accent)" }}>// </span>
          No encontré esa norma o artículo entre las normas cargadas. Abajo van los resultados por texto.
        </p>
      )}

      {!q && (
        <p className="font-mono text-sm text-ink-muted">
          <span style={{ color: "var(--color-accent)", opacity: 0.5 }}>_ </span>
          Escribí una o más palabras para buscar en los artículos.
        </p>
      )}

      {invalid && (
        <p role="alert" className="rounded border px-4 py-3 font-mono text-xs" style={{ borderColor: "rgba(var(--accent-c),0.3)", background: "var(--color-accent-soft)", color: "var(--color-accent)" }}>
          // No pude interpretar la búsqueda. Probá con palabras sueltas o una frase entre comillas.
        </p>
      )}

      {judgmentHits && judgmentHits.total > 0 && (
        <section aria-labelledby="res-sentencias" className="space-y-2">
          <div className="flex items-center gap-2">
            <span className="font-mono text-xs opacity-50" style={{ color: "var(--color-accent)" }}>//</span>
            <h2 id="res-sentencias" className="font-mono text-xs uppercase tracking-widest" style={{ color: "var(--color-cyan)" }}>
              Sentencias por número, IUE o sede
            </h2>
            <span className="font-mono text-xs text-ink-muted">({judgmentHits.total.toLocaleString("es-UY")})</span>
          </div>
          <ul className="space-y-2">
            {judgmentHits.rows.slice(0, 5).map((j) => (
              <li key={j.documentId}>
                <Link href={`/doc/${j.documentId}`} className="calc-card block rounded border-l-2 bg-surface px-3 py-2 hover:bg-accent-soft" style={{ borderColor: "var(--color-accent)" }}>
                  <p className="font-mono text-xs">
                    <span className="font-bold" style={{ color: "var(--color-accent)" }}>Sentencia N° {j.judgmentNumber}</span>
                    <span className="text-ink-muted"> · {j.court}{j.decidedAt ? ` · ${formatCivilDate(j.decidedAt)}` : ""}{j.iue ? ` · IUE ${j.iue}` : ""}</span>
                  </p>
                </Link>
              </li>
            ))}
          </ul>
          {judgmentHits.total > 5 && (
            <Link href={`/sentencias?q=${encodeURIComponent(q)}`} className="font-mono text-xs text-ink-muted underline hover:text-accent">
              Ver las {judgmentHits.total.toLocaleString("es-UY")} en Sentencias
            </Link>
          )}
        </section>
      )}

      {noteHits.length > 0 && (
        <section aria-labelledby="res-notas" className="space-y-2">
          <div className="flex items-center gap-2">
            <span className="font-mono text-xs opacity-50" style={{ color: "var(--color-accent)" }}>//</span>
            <h2 id="res-notas" className="font-mono text-xs uppercase tracking-widest" style={{ color: "var(--color-cyan)" }}>
              En tus notas
            </h2>
            <span className="font-mono text-xs text-ink-muted">
              ({noteHits.length}{noteHits.length === 10 ? "+" : ""})
            </span>
          </div>
          <ul className="stagger-list space-y-2">
            {noteHits.map((n) => (
              <li key={n.noteId}>
                <Link
                  href={`/doc/${n.documentId}${n.sectionKey ? `#${anchorFor(n.sectionKey)}` : ""}`}
                  className="calc-card block rounded border-l-2 border-accent bg-surface px-3 py-2 hover:bg-accent-soft"
                  style={{ borderColor: "var(--color-accent)" }}
                >
                  <p className="font-mono text-xs text-ink-muted">
                    <span className="font-bold" style={{ color: "var(--color-accent)" }}>{n.shortTitle ?? n.documentTitle}</span>
                    {n.sectionNumber ? ` · art. ${n.sectionNumber}` : " · toda la norma"}
                  </p>
                  <p className="mt-1 text-sm text-ink leading-relaxed">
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
          {/* Cabecera de resultados */}
          <div className="flex items-center gap-3">
            <span className="font-mono text-xs opacity-50" style={{ color: "var(--color-accent)" }}>//</span>
            <h2 id="res" className="font-mono text-xs uppercase tracking-widest" style={{ color: "var(--color-cyan)" }}>
              {result.total === 0
                ? "Ningún artículo contiene todas esas palabras."
                : `${result.total.toLocaleString("es-UY")} ${result.total === 1 ? "artículo" : "artículos"}`}
              {grouped && grouped.groups.length > 0
                ? ` en ${grouped.groups.length} ${grouped.groups.length === 1 ? "norma" : "normas"}`
                : ""}
            </h2>
            {pages > 1 && (
              <span className="font-mono text-xs text-ink-muted ml-auto">
                p. {page}/{pages}
              </span>
            )}
          </div>

          {result.total > 1 && !f.norma && (
            <nav aria-label="Vista de los resultados" className="flex items-center gap-2">
              <span className="font-mono text-xs text-ink-muted">Ver por</span>
              {(["articulos", "normas"] as const).map((v) => (
                <Link
                  key={v}
                  href={searchHref(q, { ...f, vista: v })}
                  aria-current={f.vista === v ? "page" : undefined}
                  className={[
                    "rounded border px-2.5 py-1 font-mono text-xs uppercase tracking-wide transition-all",
                    f.vista === v
                      ? "border-accent bg-accent-soft font-bold text-accent"
                      : "border-line text-ink-muted hover:border-accent hover:text-accent",
                  ].join(" ")}
                >
                  {v === "articulos" ? "artículo" : "norma"}
                </Link>
              ))}
            </nav>
          )}

          {result.total > 1 && (
            <form action="/buscar" method="get" role="search" aria-label="Buscar dentro de los resultados" className="flex gap-2">
              <input type="hidden" name="q" value={q} />
              {f.tipo && <input type="hidden" name="tipo" value={f.tipo} />}
              {f.norma && <input type="hidden" name="norma" value={f.norma} />}
              {f.desde && <input type="hidden" name="desde" value={f.desde} />}
              {f.hasta && <input type="hidden" name="hasta" value={f.hasta} />}
              {f.orden !== "relevancia" && <input type="hidden" name="orden" value={f.orden} />}
              {f.vista === "normas" && <input type="hidden" name="vista" value="normas" />}
              {f.tribunal && <input type="hidden" name="tribunal" value={f.tribunal} />}
              <label htmlFor="q-mas" className="sr-only">Palabras que también deben aparecer</label>
              <input
                id="q-mas"
                name="mas"
                type="search"
                placeholder="Refinar resultados…"
                className="min-w-0 flex-1 rounded border border-line bg-surface px-3 py-1.5 font-mono text-sm text-ink focus:outline-none focus:border-accent focus:shadow-[0_0_0_1px_rgba(var(--accent-c),0.2)] transition-all"
              />
              <button
                type="submit"
                className="rounded border border-line px-3 py-1.5 font-mono text-xs uppercase tracking-wide text-ink-muted hover:border-accent hover:text-accent transition-all"
              >
                + filtrar
              </button>
            </form>
          )}

          {result.total === 0 && filtered && (
            <p className="font-mono text-xs text-ink-muted">
              Hay filtros activos.{" "}
              <Link href={searchHref(q, { ...NO_FILTERS, vista: f.vista })} className="text-accent underline hover:no-underline">
                Buscar sin filtros
              </Link>
            </p>
          )}

          {result.total === 0 && (
            <ul className="space-y-1 font-mono text-xs text-ink-muted pl-4 border-l border-line">
              <li>Probá con menos palabras — deben aparecer todas.</li>
              <li>Usá prefijo: <code className="text-accent opacity-70">imput*</code> → imputado, imputación, imputada.</li>
            </ul>
          )}

          {result.total === 0 && !filtered && docs.length > 0 && (
            <section aria-labelledby="explorar-docs" className="space-y-2 mt-4">
              <div className="flex items-center gap-2">
                <span className="font-mono text-xs opacity-50" style={{ color: "var(--color-accent)" }}>//</span>
                <h3 id="explorar-docs" className="font-mono text-xs uppercase tracking-widest" style={{ color: "var(--color-cyan)" }}>
                  Podés explorar
                </h3>
              </div>
              <ul className="space-y-1">
                {docs.filter(d => d.kind !== "sentencia").slice(0, 10).map((d) => (
                  <li key={d.id}>
                    <Link
                      href={`/doc/${d.id}`}
                      className="flex items-baseline gap-2 rounded border border-line bg-surface px-3 py-2 hover:border-accent hover:bg-s1 transition-all"
                    >
                      <span className="font-mono text-xs font-semibold truncate" style={{ color: "var(--color-accent)" }}>
                        {d.shortTitle ?? d.title}
                      </span>
                      {d.shortTitle && (
                        <span className="font-mono text-xs text-ink-muted truncate shrink">{d.title}</span>
                      )}
                    </Link>
                  </li>
                ))}
                {docs.filter(d => d.kind !== "sentencia").length > 10 && (
                  <li>
                    <Link href="/explorar" className="font-mono text-xs text-accent underline hover:no-underline">
                      Ver todas las normas →
                    </Link>
                  </li>
                )}
              </ul>
            </section>
          )}

          {grouped ? (
            <ol className="stagger-list space-y-3">
              {grouped.groups.map((g) => {
                const label = g.documentKind === "sentencia" ? g.documentTitle : docLabel({ kind: g.documentKind, shortTitle: g.shortTitle, number: g.documentNumber, title: g.documentTitle });
                const headingId = `g-${g.documentId}`;
                const docVig = vigMap.get(g.documentId);
                const docVigDot = docVig && docVig !== "vigente"
                  ? { color: docVig === "derogado" ? "var(--color-vig-derogado)" : "var(--color-vig-parcial)", label: docVig === "derogado" ? "Derogado" : "Parcialmente derogado" }
                  : null;
                return (
                  <li key={g.documentId}>
                    <section aria-labelledby={headingId} className="calc-card rounded border border-line bg-surface overflow-hidden hover:border-accent">
                      <div className="px-4 py-3 border-b border-line flex flex-wrap items-baseline justify-between gap-x-3">
                        <h3 id={headingId} className="flex items-baseline gap-2">
                          {docVigDot && (
                            <span
                              className="relative top-px inline-block shrink-0 rounded-full"
                              style={{ width: 7, height: 7, backgroundColor: docVigDot.color }}
                              title={docVigDot.label}
                              aria-hidden="true"
                            />
                          )}
                          <Link href={`/doc/${g.documentId}`} className="font-mono text-sm font-bold transition-colors hover:drop-shadow-[0_0_6px_rgba(var(--accent-c),0.5)]" style={{ color: "var(--color-accent)" }}>
                            {label}
                          </Link>
                          <span className="sr-only">
                            {` ${g.count.toLocaleString("es-UY")} ${g.count === 1 ? "artículo" : "artículos"}${docVigDot ? ` · ${docVigDot.label}` : ""}`}
                          </span>
                        </h3>
                        <span className="font-mono text-xs text-ink-muted">
                          {g.count.toLocaleString("es-UY")} art.
                          {g.promulgatedAt ? ` · ${formatCivilDate(g.promulgatedAt)}` : ""}
                        </span>
                      </div>
                      {g.documentKind !== "sentencia" && g.documentTitle !== label && (
                        <p className="px-4 pt-2 font-mono text-xs text-ink-muted">{g.documentTitle}</p>
                      )}
                      <ul className="divide-y divide-line">
                        {g.top.map((h) => {
                          const artDot = h.vigencia !== "vigente"
                            ? { color: h.vigencia === "derogado" ? "var(--color-vig-derogado)" : "var(--color-vig-parcial)", label: h.vigencia === "derogado" ? "Derogado" : "Parcialmente derogado" }
                            : null;
                          return (
                          <li key={h.sectionId}>
                            <Link href={`/doc/${h.documentId}#${anchorFor(h.sectionKey)}`} className="block px-4 py-2.5 hover:bg-accent-soft transition-colors">
                              <span className="inline-flex items-baseline gap-1.5 font-mono text-xs font-semibold text-ink">
                                {artDot && (
                                  <span
                                    className="relative top-px inline-block shrink-0 rounded-full"
                                    style={{ width: 6, height: 6, backgroundColor: artDot.color }}
                                    title={artDot.label}
                                    aria-hidden="true"
                                  />
                                )}
                                {h.number ? `Artículo ${h.number}` : "Texto"}
                                {artDot && <span className="sr-only">{` (${artDot.label.toLowerCase()})`}</span>}
                              </span>
                              {h.heading && <span className="font-mono text-xs text-ink-muted"> · {h.heading}</span>}
                              <span className="mt-1 block text-sm leading-relaxed text-ink">
                                <Snippet text={h.snippet} />
                              </span>
                            </Link>
                          </li>
                          );
                        })}
                      </ul>
                      {g.count > g.top.length && (
                        <div className="px-4 py-2 border-t border-line">
                          <Link href={searchHref(q, { ...f, norma: g.documentId, vista: "articulos" })} className="font-mono text-xs text-accent underline hover:no-underline">
                            Ver los {g.count.toLocaleString("es-UY")} artículos de esta norma <span aria-hidden="true">→</span>
                          </Link>
                        </div>
                      )}
                    </section>
                  </li>
                );
              })}
            </ol>
          ) : (
            <ol className="stagger-list space-y-2">
              {result.hits.map((h) => (
                <li key={h.sectionId}>
                  <HitCard h={h} />
                </li>
              ))}
            </ol>
          )}

          {pages > 1 && (
            <nav aria-label="Páginas de resultados" className="flex justify-between font-mono text-xs">
              {page > 1 ? (
                <Link href={searchHref(q, f, page - 1)} className="rounded border border-line px-3 py-1.5 text-ink-muted hover:border-accent hover:text-accent transition-all">
                  ← anterior
                </Link>
              ) : <span />}
              {page < pages && (
                <Link href={searchHref(q, f, page + 1)} className="rounded border border-line px-3 py-1.5 text-ink-muted hover:border-accent hover:text-accent transition-all">
                  siguiente →
                </Link>
              )}
            </nav>
          )}
        </section>
      )}
    </div>
  );
}

function HitCard({ h }: { h: SearchHit }) {
  return (
    <Link
      href={`/doc/${h.documentId}#${anchorFor(h.sectionKey)}`}
      className="calc-card block rounded border border-line bg-surface overflow-hidden hover:border-accent hover:bg-accent-soft group"
    >
      {/* Cabecera de la tarjeta */}
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 border-b border-line px-4 py-2.5">
        <span data-hit-doc className="font-mono text-xs font-bold group-hover:drop-shadow-[0_0_6px_rgba(var(--accent-c),0.4)] transition-all" style={{ color: "var(--color-accent)" }}>
          {h.documentKind === "sentencia"
            ? h.documentTitle
            : docLabel({ kind: h.documentKind, shortTitle: h.shortTitle, number: h.documentNumber, title: h.documentTitle })}
          {h.number ? (
            <span className="ml-1 font-normal text-ink-muted">· art. {h.number}</span>
          ) : null}
        </span>
        <div className="flex items-center gap-2">
          {h.vigencia !== "vigente" && (
            <span
              className="rounded px-1.5 font-mono text-xs font-bold"
              style={h.vigencia === "derogado"
                ? { color: "var(--color-vig-derogado-text)", background: "var(--color-vig-derogado-bg)", border: "1px solid var(--color-vig-derogado-border)" }
                : { color: "var(--color-vig-parcial-text)", background: "var(--color-vig-parcial-bg)", border: "1px solid var(--color-vig-parcial-border)" }
              }
            >
              {h.vigencia === "derogado" ? "derogado" : "parcial"}
            </span>
          )}
          <span className="font-mono text-xs text-ink-muted">
            {KIND_LABEL[h.documentKind] ?? ""}
            {h.promulgatedAt ? ` · ${formatCivilDate(h.promulgatedAt)}` : ""}
          </span>
        </div>
      </div>
      {/* Cuerpo */}
      <div className="px-4 py-3">
        {h.heading && (
          <p className="font-mono text-xs font-semibold text-ink mb-1">{h.heading}</p>
        )}
        <p className="text-sm leading-relaxed text-ink">
          <Snippet text={h.snippet} />
        </p>
      </div>
    </Link>
  );
}
