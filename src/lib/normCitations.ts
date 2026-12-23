// Citas en el texto de las normas: enlaces dentro del artículo y el índice inverso («citado en el texto de…»).
// A diferencia de las sentencias, no se proponen para confirmar: son miles y salen del texto oficial.

import { and, eq, inArray, ne, or, sql } from "drizzle-orm";
import type { DB } from "@/db/client";
import { citationIndexState, documents, sections, textCitations } from "@/db/schema";
import { citationParts, detectCitations, findDocument, targetKey, unloadedLabel, type CitationSpan, type Detected, type TargetDoc } from "./citations";
import { docLabel } from "./labels";
import { isDerogated } from "./vigencia";
import type { LinkEnd } from "./links";
import { anchorFor } from "./search";

/** Subir cuando cambia el detector: las normas se reindexan solas al abrirlas. */
export const DETECTOR_VERSION = 7; // 7: «artículos 7 literal f y 9» (el 9 es otro artículo) y «8.2 h»; 6: tratados por nombre o sigla (CADH, PIDCP, Belém do Pará…)
// 7: «artículos 7 literal f y 9» (el 9 es otro artículo) y «artículo 8.2 h»; 2: «3° al 8° inclusive…»; 3: «CPP» en textos anteriores a la Ley 19.293 = CPP de 1980; 4: «nuevo CPP»; 5: «C. Penal», «CPU», «Nº 13», «nal 1», «1o.», «y cc.», «y ss.», «Bis», «y en particular el»

const norm = (n: string | null) => n?.toLowerCase().replace(/\s+/g, " ").trim() ?? "";

interface SectionLite {
  id: string;
  key: string;
  level: string;
  number: string | null;
  text: string | null;
  sourceNotes: string | null;
}

/** Artículos de una norma por número, y su orden para «el artículo anterior». */
class ArticleIndex {
  byNumber = new Map<string, SectionLite>();
  order: SectionLite[] = [];
  constructor(rows: SectionLite[]) {
    for (const s of rows) {
      if (s.level !== "articulo" || !s.number) continue;
      this.order.push(s);
      if (!this.byNumber.has(norm(s.number))) this.byNumber.set(norm(s.number), s);
    }
  }
  neighbor(sectionId: string, step: -1 | 1): SectionLite | null {
    const i = this.order.findIndex((s) => s.id === sectionId);
    return i < 0 ? null : (this.order[i + step] ?? null);
  }
}

function articlesOf(db: DB, documentId: string): ArticleIndex {
  return new ArticleIndex(
    db
      .select({ id: sections.id, key: sections.key, level: sections.level, number: sections.number, text: sections.text, sourceNotes: sections.sourceNotes })
      .from(sections)
      .where(eq(sections.documentId, documentId))
      .orderBy(sections.position)
      .all(),
  );
}

// ---------- qué CPP ----------

/** Fecha de la Ley 19.293 (CPP de 2017). Un texto anterior que dice «Código del Proceso Penal» solo puede hablar del de 1980. */
const CPP_2017_LAW = "2014-12-19";

/** Fecha del texto de un artículo: la de su última redacción según IMPO o, si no tiene, la de la norma. */
export function textDate(sourceNotes: string | null, documentDate: string | null): string | null {
  const dates = [...(sourceNotes ?? "").matchAll(/Redacci[oó]n dada por:[^\n]*? de (\d{2})\/(\d{2})\/(\d{4})/g)].map((m) => `${m[3]}-${m[2]}-${m[1]}`);
  return dates.sort().at(-1) ?? documentDate;
}

/** «CPP» a secas en un texto anterior a la Ley 19.293 es el CPP de 1980 (sigue rigiendo para las causas anteriores). */
function whichCpp(d: Detected, date: string | null): Detected {
  if (d.target.kind === "code" && d.target.alias === "CPP" && date && date < CPP_2017_LAW) return { ...d, target: { kind: "code", alias: "CPP 1980" } };
  return d;
}

const documentDate = (db: DB, documentId: string) =>
  db.select({ p: documents.promulgatedAt, q: documents.publishedAt }).from(documents).where(eq(documents.id, documentId)).get() ?? { p: null, q: null };

/** Artículos concretos de una cita (resuelve «anterior»/«siguiente» con el artículo de origen). */
function citedArticles(d: Detected, from: SectionLite, own: ArticleIndex): string[] {
  if (d.relative) {
    const n = own.neighbor(from.id, d.relative);
    return n?.number ? [norm(n.number)] : [];
  }
  return d.articles.map(norm);
}

// ---------- índice ----------

/** Rehace el índice de citas de una norma. */
export function indexDocumentCitations(db: DB, documentId: string, now = new Date()) {
  const own = articlesOf(db, documentId);
  const dd = documentDate(db, documentId);
  const rows: Array<{ fromDocumentId: string; fromSectionId: string; target: string; article: string | null }> = [];
  for (const s of own.order.concat(
    db
      .select({ id: sections.id, key: sections.key, level: sections.level, number: sections.number, text: sections.text, sourceNotes: sections.sourceNotes })
      .from(sections)
      .where(and(eq(sections.documentId, documentId), eq(sections.level, "disposicion")))
      .all(),
  )) {
    if (!s.text) continue;
    const seen = new Set<string>();
    const date = textDate(s.sourceNotes, dd.p ?? dd.q);
    for (const found of detectCitations(s.text, { norm: true })) {
      const d = whichCpp(found, date);
      const target = targetKey(d.target);
      const arts = citedArticles(d, s, own);
      for (const article of arts.length ? arts : d.relative ? [] : [null]) {
        const k = `${target}|${article ?? ""}`;
        if (seen.has(k)) continue;
        seen.add(k);
        rows.push({ fromDocumentId: documentId, fromSectionId: s.id, target, article });
      }
    }
  }
  db.transaction((tx) => {
    tx.delete(textCitations).where(eq(textCitations.fromDocumentId, documentId)).run();
    for (let i = 0; i < rows.length; i += 500) tx.insert(textCitations).values(rows.slice(i, i + 500)).run();
    tx.insert(citationIndexState)
      .values({ documentId, version: DETECTOR_VERSION, indexedAt: now })
      .onConflictDoUpdate({ target: citationIndexState.documentId, set: { version: DETECTOR_VERSION, indexedAt: now } })
      .run();
  });
  return rows.length;
}

/** Indexa las normas nuevas, reimportadas o indexadas con un detector anterior. Barato si no hay nada que hacer. */
export function ensureCitationIndex(db: DB): number {
  const stale = db.$client
    .prepare(
      `select d.id from documents d
       left join citation_index_state st on st.document_id = d.id
       where d.kind != 'sentencia' and (st.version is null or st.version != ? or st.indexed_at < d.updated_at)`,
    )
    .all(DETECTOR_VERSION) as { id: string }[];
  for (const { id } of stale) indexDocumentCitations(db, id);
  return stale.length;
}

// ---------- enlaces en el texto ----------

/** ¿La cita está en una oración que deroga («Deróganse los artículos…», «Derógase el artículo…»)? */
function derogatingClause(text: string, at: number): boolean {
  const before = text.slice(Math.max(0, at - 300), at);
  // fin de oración: punto, punto y coma o dos puntos seguidos de espacio (no el de «19.446»)
  const ends = [...before.matchAll(/[.;:](?=\s)/g)];
  const sentence = ends.length ? before.slice(ends.at(-1)!.index + 1) : before;
  return /der[oó]g/i.test(sentence);
}

// Las citas de una norma solo cambian cuando se carga, actualiza o borra alguna norma: se guardan
// las últimas calculadas y se rehacen cuando cambia esa «versión» (más reciente y cantidad).
const spanCache = new Map<string, { version: string; spans: Map<string, CitationSpan[]> }>();
const SPAN_CACHE_SIZE = 20;

function normsVersion(db: DB): string {
  const r = db.$client
    .prepare("SELECT count(*) AS n, max(updated_at) AS u FROM documents WHERE kind != 'sentencia'")
    .get() as { n: number; u: number | null };
  return `${DETECTOR_VERSION}:${r.n}:${r.u ?? 0}`;
}

export const clearSpanCache = () => spanCache.clear();

/** normCitationSpans con memoria: abrir otra vez la misma norma no repite la detección. */
export function cachedNormCitationSpans(db: DB, documentId: string, rows: SectionLite[]): Map<string, CitationSpan[]> {
  const version = normsVersion(db);
  const hit = spanCache.get(documentId);
  if (hit && hit.version === version) {
    spanCache.delete(documentId); // al final: la más usada se queda
    spanCache.set(documentId, hit);
    return hit.spans;
  }
  const spans = normCitationSpans(db, documentId, rows);
  spanCache.set(documentId, { version, spans });
  if (spanCache.size > SPAN_CACHE_SIZE) spanCache.delete(spanCache.keys().next().value!);
  return spans;
}

/** Citas de cada artículo de una norma, como enlaces (offsets relativos al texto del artículo). */
export function normCitationSpans(db: DB, documentId: string, rows: SectionLite[]): Map<string, CitationSpan[]> {
  const own = new ArticleIndex(rows);
  const docs = new Map<string, (TargetDoc & { articles: ArticleIndex }) | null>();
  const resolveDoc = (d: Detected) => {
    const key = targetKey(d.target);
    if (!docs.has(key)) {
      const found = findDocument(db, d.target);
      docs.set(key, found ? { ...found, articles: found.id === documentId ? own : articlesOf(db, found.id) } : null);
    }
    return docs.get(key)!;
  };
  const out = new Map<string, CitationSpan[]>();
  const dd = documentDate(db, documentId);
  for (const s of rows) {
    if (!s.text || (s.level !== "articulo" && s.level !== "disposicion")) continue;
    const spans: CitationSpan[] = [];
    const date = textDate(s.sourceNotes, dd.p ?? dd.q);
    for (const found of detectCitations(s.text, { norm: true })) {
      const d = whichCpp(found, date);
      const target = d.target.kind === "self" ? { id: documentId, articles: own, label: "esta norma" } : (() => {
        const doc = resolveDoc(d);
        return doc ? { id: doc.id, articles: doc.articles, label: docLabel(doc) } : null;
      })();
      if (!target) {
        spans.push({ start: d.start, end: d.end, href: null, title: `${unloadedLabel(d.target)}: no está cargada` });
        continue;
      }
      const same = target.id === documentId;
      // un enlace por número de la lista; «el artículo anterior» y la norma sola, un tramo
      const pieces = d.relative ? [{ start: d.start, end: d.end, articles: citedArticles(d, s, own) }] : citationParts(d).map((p) => ({ ...p, articles: p.articles.map(norm) }));
      for (const piece of pieces) {
        const arts = piece.articles;
        const first = arts.map((a) => target.articles.byNumber.get(a)).find(Boolean);
        if (first?.id === s.id) continue; // el artículo se nombra a sí mismo
        if (same && !first) continue; // «artículo 999» de la propia norma que no existe: no es un enlace útil
        const href = `${same ? "" : `/doc/${target.id}`}${first ? `#${anchorFor(first.key)}` : ""}`;
        // en «Deróganse los artículos…» la marca repetiría lo que el texto dice
        const derogated = first && !derogatingClause(s.text, d.start) ? isDerogated(first.text, first.sourceNotes) : false;
        const what = first?.number ? `art. ${first.number}${derogated ? " (derogado)" : ""}` : arts.length ? `art. ${arts[0]} (no está en la base)` : "";
        spans.push({
          start: piece.start,
          end: piece.end,
          href: href || `/doc/${target.id}`,
          title: `Ir a ${[same ? "" : target.label, what].filter(Boolean).join(", ")}`,
          ...(derogated ? { derogated } : {}),
        });
      }
    }
    if (spans.length) out.set(s.id, spans);
  }
  return out;
}

// ---------- citado por ----------

/** Claves con que otras normas pueden citar a esta: su sigla si es un código y su número de ley. */
export function keysFor(doc: { kind: string; shortTitle: string | null; number: string | null }): string[] {
  const keys: string[] = [];
  if (doc.shortTitle) keys.push(`c:${doc.shortTitle}`);
  if (doc.number && /^\d{4,5}$/.test(doc.number) && doc.kind !== "sentencia") keys.push(`l:${doc.number}`);
  return keys;
}

/**
 * Artículos de normas cargadas cuyo texto cita artículos de esta norma (también los de la propia).
 * Devuelve: clave del artículo citado → artículos que lo citan.
 */
export function incomingTextRefs(db: DB, documentId: string): Map<string, LinkEnd[]> {
  const doc = db.select().from(documents).where(eq(documents.id, documentId)).get();
  const out = new Map<string, LinkEnd[]>();
  if (!doc || doc.kind === "sentencia") return out;
  const keys = keysFor(doc);
  const own = articlesOf(db, documentId);
  const where = or(
    and(eq(textCitations.target, "self"), eq(textCitations.fromDocumentId, documentId)),
    keys.length ? and(inArray(textCitations.target, keys), ne(textCitations.fromDocumentId, documentId)) : sql`0`,
  );
  const rows = db
    .select({
      article: textCitations.article,
      documentId: textCitations.fromDocumentId,
      sectionId: textCitations.fromSectionId,
      shortTitle: documents.shortTitle,
      documentTitle: documents.title,
      documentKind: documents.kind,
      documentNumber: documents.number,
      sectionKey: sections.key,
      sectionNumber: sections.number,
      position: sections.position,
    })
    .from(textCitations)
    .innerJoin(documents, eq(documents.id, textCitations.fromDocumentId))
    .innerJoin(sections, eq(sections.id, textCitations.fromSectionId))
    .where(and(where, sql`${textCitations.article} is not null`))
    .all();
  for (const r of rows) {
    const target = own.byNumber.get(r.article!);
    if (!target || target.id === r.sectionId) continue;
    const list = out.get(target.key) ?? [];
    if (list.some((x) => x.documentId === r.documentId && x.sectionKey === r.sectionKey)) continue;
    list.push({
      documentId: r.documentId,
      shortTitle: r.shortTitle,
      documentTitle: r.documentTitle,
      documentKind: r.documentKind,
      documentNumber: r.documentNumber,
      sectionKey: r.sectionKey,
      sectionNumber: r.sectionNumber,
    });
    out.set(target.key, list);
  }
  // primero los de la propia norma, después las demás; dentro de cada una, por número de artículo
  for (const list of out.values()) {
    list.sort(
      (a, b) =>
        Number(b.documentId === documentId) - Number(a.documentId === documentId) ||
        (a.shortTitle ?? a.documentTitle).localeCompare(b.shortTitle ?? b.documentTitle) ||
        (parseInt(a.sectionNumber ?? "", 10) || 0) - (parseInt(b.sectionNumber ?? "", 10) || 0),
    );
  }
  return out;
}
