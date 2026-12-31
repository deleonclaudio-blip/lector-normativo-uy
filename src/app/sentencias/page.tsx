import type { Metadata } from "next";
import Link from "next/link";
import { getDb } from "@/db/client";
import { formatCivilDate } from "@/lib/format";
import { JUDGMENTS_PAGE_SIZE, judgmentFacets, judgmentSnippets, parseJudgmentQuery, searchJudgments, type JudgmentFilter } from "@/lib/judgments";
import { MARK_END, MARK_START } from "@/lib/search";
import { topicFacets } from "@/lib/judgmentTopics";
import { citeTargetFor } from "@/lib/judgmentCitations";
import { Snippet } from "@/components/Snippet";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Sentencias" };

const one = (v: string | string[] | undefined) => (typeof v === "string" ? v.trim() : "");
const nf = new Intl.NumberFormat("es-UY");

/** «DERECHO PENAL; DERECHO PROCESAL PENAL» → «Derecho penal; derecho procesal penal» */
function matterText(m: string) {
  const lower = m.toLocaleLowerCase("es");
  return lower.charAt(0).toLocaleUpperCase("es") + lower.slice(1);
}

function pageHref(f: JudgmentFilter & { citeParam?: string }, page: number) {
  const p = new URLSearchParams();
  if (f.q) p.set("q", f.q);
  if (f.court) p.set("tribunal", f.court);
  if (f.year) p.set("anio", f.year);
  if (f.dateCheck) p.set("fecha", "revisar");
  if (f.type) p.set("tipo", f.type);
  if (f.topic) p.set("tema", f.topic);
  if (f.citeParam) p.set("cita", f.citeParam);
  if (page > 1) p.set("pagina", String(page));
  const s = p.toString();
  return s ? `/sentencias?${s}` : "/sentencias";
}

const fieldClass =
  "rounded border border-line bg-paper px-2 py-1.5 font-mono text-xs text-ink placeholder:text-ink-muted focus:border-accent focus:outline-none";

export default async function JudgmentsPage({ searchParams }: PageProps<"/sentencias">) {
  const sp = await searchParams;
  // «cita=<id de la norma>:<artículo>»: las que citan ese artículo (desde el artículo, «N sentencias lo citan»)
  const citeParam = one(sp.cita).slice(0, 120);
  const [citeDoc, ...citeArt] = citeParam.split(":");
  const cite = citeDoc && citeArt.length ? citeTargetFor(getDb(), citeDoc, citeArt.join(":")) : null;
  const filter: JudgmentFilter & { citeParam?: string } = {
    cites: cite ?? undefined,
    citeParam: cite ? citeParam : undefined,
    q: one(sp.q).slice(0, 100),
    court: one(sp.tribunal),
    year: /^\d{4}$/.test(one(sp.anio)) ? one(sp.anio) : "",
    page: Number(one(sp.pagina)) || 1,
    dateCheck: one(sp.fecha) === "revisar",
    type: ["definitiva", "interlocutoria"].includes(one(sp.tipo)) ? one(sp.tipo) : "",
    topic: one(sp.tema).slice(0, 150),
  };
  const db = getDb();
  const facets = judgmentFacets(db);
  const all = facets.courts.reduce((a, c) => a + c.n, 0);
  const { rows, total, page, pages } = searchJudgments(db, filter);
  const filtered = Boolean(filter.q || filter.court || filter.year || filter.dateCheck || filter.type || filter.topic || cite);
  const topics = topicFacets(db);
  // palabras buscadas: se muestran en contexto y se resaltan al abrir la sentencia
  const words = filter.q ? parseJudgmentQuery(filter.q).words : [];
  const snippets = judgmentSnippets(db, rows.map((r) => r.documentId), filter.q ?? "", MARK_START, MARK_END);
  const docHref = (id: string) => (words.length ? `/doc/${id}?q=${encodeURIComponent(words.join(" "))}` : `/doc/${id}`);
  const from = (page - 1) * JUDGMENTS_PAGE_SIZE + 1;
  const to = from + rows.length - 1;

  return (
    <div className="mx-auto max-w-reading space-y-6">
      {/* Header HUD */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line pb-4">
        <div className="flex items-center gap-2">
          <span className="font-mono text-xs opacity-40" style={{ color: "var(--color-accent)" }}>//</span>
          <h1 className="font-mono text-lg font-bold uppercase tracking-widest" style={{ color: "var(--color-accent)" }}>
            Sentencias
          </h1>
          {all > 0 && <span className="font-mono text-xs text-ink-muted">[{nf.format(all)}]</span>}
        </div>
        <div className="flex items-center gap-3">
        <details className="relative">
          <summary className="cursor-pointer list-none font-mono text-xs text-ink-muted transition-colors hover:text-accent [&::-webkit-details-marker]:hidden">
            Herramientas ▾
          </summary>
          <ul className="absolute right-0 z-20 mt-2 w-64 space-y-1 rounded border border-line bg-surface p-2 font-mono text-xs shadow-lg">
            <li><Link href="/sentencias/fechas" className="block rounded px-2 py-1.5 text-ink hover:bg-paper hover:text-accent">Revisar y corregir fechas</Link></li>
            <li><Link href="/sentencias/bjn" className="block rounded px-2 py-1.5 text-ink hover:bg-paper hover:text-accent">BJN: tipo, resumen y nuevas</Link></li>
            <li><Link href="/sentencias/tribunales" className="block rounded px-2 py-1.5 text-ink hover:bg-paper hover:text-accent">Unificar tribunales</Link></li>
          </ul>
        </details>
        <Link
          href="/sentencias/nueva"
          className="rounded border px-3 py-1.5 font-mono text-xs font-semibold uppercase tracking-wide transition-all hover:shadow-[0_0_10px_rgba(var(--accent-c),0.3)]"
          style={{ borderColor: "var(--color-accent)", color: "var(--color-accent)", background: "var(--color-accent-soft)" }}
        >
          + Cargar sentencia
        </Link>
        </div>
      </div>

      {all === 0 ? (
        <div className="rounded border border-dashed border-line bg-surface p-6">
          <p className="font-mono text-xs mb-1" style={{ color: "var(--color-accent)", opacity: 0.7 }}>
            // estado: vacío
          </p>
          <p className="font-mono text-sm font-semibold text-ink">Todavía no cargaste sentencias.</p>
          <p className="mt-2 font-mono text-xs text-ink-muted leading-relaxed">
            Pegá el texto de un fallo que uses en clase o en un escrito.{" "}
            Después podés buscarlo, anotarlo y vincularlo con los artículos que aplica.
          </p>
        </div>
      ) : (
        <>
          {cite && (
            <p className="rounded border border-accent bg-accent-soft px-4 py-3 font-mono text-xs text-ink leading-relaxed">
              Sentencias que citan{" "}
              <Link href={cite.href} className="font-semibold underline hover:text-accent">
                {cite.label}
              </Link>{" "}
              (cita detectada en el texto: puede haber alguna que lo nombre sin aplicarlo). Podés acotar con los filtros de abajo ·{" "}
              <Link href="/sentencias" className="underline hover:text-accent">
                quitar
              </Link>
            </p>
          )}
          <form method="get" action="/sentencias" role="search" aria-label="Filtrar sentencias" className="grid gap-2 sm:grid-cols-[minmax(15rem,1.5fr)_minmax(0,1fr)_auto_auto] sm:items-end">
            <label className="flex flex-col gap-1">
              <span className="font-mono text-xs uppercase tracking-widest text-ink-muted">Buscar</span>
              {cite && <input type="hidden" name="cita" value={citeParam} />}
              <input type="search" name="q" defaultValue={filter.q} placeholder="Número, IUE, sede, redactor o palabras" className={fieldClass} />
            </label>
            <label className="flex flex-col gap-1">
              <span className="font-mono text-xs uppercase tracking-widest text-ink-muted">Tribunal</span>
              <select name="tribunal" defaultValue={filter.court} className={`${fieldClass} w-full`}>
                <option value="">Todos</option>
                {facets.courts.map((c) => (
                  <option key={c.court} value={c.court}>
                    {c.court} ({nf.format(c.n)})
                  </option>
                ))}
              </select>
            </label>
            <label className="flex flex-col gap-1">
              <span className="font-mono text-xs uppercase tracking-widest text-ink-muted">Año</span>
              <select name="anio" defaultValue={filter.year} className={fieldClass}>
                <option value="">Todos</option>
                {facets.years.map((y) => (
                  <option key={y.year} value={y.year}>
                    {y.year} ({nf.format(y.n)})
                  </option>
                ))}
              </select>
            </label>
            <label className="flex flex-col gap-1 sm:col-span-2">
              <span className="font-mono text-xs uppercase tracking-widest text-ink-muted">
                Tema (voces de la BJN) ·{" "}
                <Link href="/sentencias/temas" className="normal-case tracking-normal underline hover:text-accent">
                  ver todos
                </Link>
              </span>
              <input
                type="search"
                name="tema"
                list="temas-bjn"
                defaultValue={filter.topic}
                placeholder="Ej.: prisión preventiva · rapiña · legítima defensa"
                className={fieldClass}
              />
              <datalist id="temas-bjn">
                {topics.slice(0, 400).map((t) => (
                  <option key={t.topic} value={t.topic}>
                    {nf.format(t.n)}
                  </option>
                ))}
              </datalist>
            </label>
            <label className="flex flex-col gap-1">
              <span className="font-mono text-xs uppercase tracking-widest text-ink-muted">Tipo</span>
              <select name="tipo" defaultValue={filter.type} className={fieldClass}>
                <option value="">Todos</option>
                <option value="definitiva">Definitivas</option>
                <option value="interlocutoria">Interlocutorias</option>
              </select>
            </label>
            <label className="flex items-center gap-2 sm:order-last sm:col-span-4 font-mono text-xs text-ink-muted">
              <input type="checkbox" name="fecha" value="revisar" defaultChecked={filter.dateCheck} className="accent-[var(--color-accent)]" />
              Solo las que tienen la fecha a verificar (la registrada no coincide con la del texto)
            </label>
            <div className="flex items-center gap-3">
              <button
                type="submit"
                className="rounded border border-accent px-3 py-1.5 font-mono text-xs uppercase tracking-widest text-accent transition-colors hover:bg-accent hover:text-paper"
              >
                Filtrar
              </button>
              {filtered && (
                <Link href="/sentencias" className="font-mono text-xs text-ink-muted underline hover:text-accent">
                  limpiar
                </Link>
              )}
            </div>
          </form>

          <p className="font-mono text-xs text-ink-muted" aria-live="polite">
            {total === 0
              ? "Ninguna sentencia coincide con esos filtros."
              : `${nf.format(from)}–${nf.format(to)} de ${nf.format(total)}${filtered ? " que coinciden" : ""} · más recientes primero`}
          </p>

          {rows.length > 0 && (
            <ul className="space-y-2">
              {rows.map((j) => (
                <li key={j.documentId}>
                  <Link
                    href={docHref(j.documentId)}
                    className="calc-card group block rounded border border-line bg-surface px-4 py-3 hover:border-accent hover:bg-accent-soft"
                  >
                    <span className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                      <span className="font-mono text-sm font-semibold text-ink group-hover:text-accent transition-colors">
                        {j.court}
                        {j.judgmentNumber ? <span className="ml-2 font-normal text-ink-muted">Sent.{j.judgmentType === "interlocutoria" ? " interloc." : j.judgmentType === "definitiva" ? " def." : ""} {j.judgmentNumber}{j.judgmentType && j.judgmentTypeAuto ? " · tipo detectado automáticamente" : ""}</span> : null}
                      </span>
                      <span className="font-mono text-xs text-ink-muted">{j.decidedAt ? formatCivilDate(j.decidedAt) : "sin fecha"}</span>
                    </span>
                    {(j.iue || j.matter) && (
                      <span className="mt-1 block font-mono text-xs text-ink-muted">
                        {j.iue ? `IUE ${j.iue}` : ""}
                        {j.iue && j.matter ? " · " : ""}
                        {j.matter ? matterText(j.matter) : ""}
                      </span>
                    )}
                    {snippets.get(j.documentId) && (
                      <span className="mt-2 block text-sm leading-relaxed text-ink">
                        <Snippet text={snippets.get(j.documentId)!} />
                      </span>
                    )}
                  </Link>
                </li>
              ))}
            </ul>
          )}

          {pages > 1 && (
            <nav aria-label="Páginas" className="flex items-center justify-between gap-3 border-t border-line pt-4 font-mono text-xs">
              {page > 1 ? (
                <Link href={pageHref(filter, page - 1)} rel="prev" className="text-accent hover:underline">
                  ← Más recientes
                </Link>
              ) : (
                <span />
              )}
              <span className="text-ink-muted">
                Página {nf.format(page)} de {nf.format(pages)}
              </span>
              {page < pages ? (
                <Link href={pageHref(filter, page + 1)} rel="next" className="text-accent hover:underline">
                  Más antiguas →
                </Link>
              ) : (
                <span />
              )}
            </nav>
          )}
        </>
      )}
    </div>
  );
}
