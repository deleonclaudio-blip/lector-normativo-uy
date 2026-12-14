import type { DB } from "@/db/client";

// Marcadores del resaltado: caracteres de control que nunca aparecen en el texto legal.
// La interfaz parte el fragmento por ellos; no se inyecta HTML.
export const MARK_START = "\u0001";
export const MARK_END = "\u0002";

export type DirectRef =
  | { type: "article"; doc: string; article: string } // doc: alias ("CPP")
  | { type: "lawArticle"; number: string; article: string } // "ley 19.293 art. 5"
  | { type: "document"; number: string };

const DOC_ALIASES: Record<string, string> = {
  cpp: "CPP",
  cpp1980: "CPP 1980",
  cp: "CP",
  cgp: "CGP",
  cc: "CC",
  cna: "CNA",
  constitucion: "Constitución",
};

function fold(s: string): string {
  return s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
}

/**
 * Reconoce referencias directas:
 *   "cpp 266", "CPP art. 266", "cp artículo 310 bis"  → artículo
 *   "ley 19293", "ley 19.293", "19.293"               → documento
 */
export function parseDirectRef(input: string): DirectRef | null {
  // "cpp 1980", "cpp80", "cpp de 1980" → alias del código anterior
  const q = fold(input)
    .replace(/\s+/g, " ")
    // solo si sigue un artículo: "cpp 80" a secas es el art. 80 del CPP vigente
    .replace(/^cpp\s*(?:de\s*)?(?:19)?80\b(?=\s*\S)/, "cpp1980");
  if (/^cpp\s*(?:de\s*)?1980$/.test(q)) return { type: "document", number: "15032" };
  const art = q.match(
    /^(cpp1980|cpp|cp|cgp|cc|cna|constitucion)\s+(?:art(?:iculo)?\.?\s*)?(\d+)(?:\s*[-.]?\s*(bis|ter|quater|quinquies))?$/,
  );
  if (art) return { type: "article", doc: DOC_ALIASES[art[1]], article: art[3] ? `${art[2]} ${art[3]}` : art[2] };
  const lawArt = q.match(
    /^(?:ley|decreto[- ]ley)\s*(?:n[°ºo]?\.?\s*)?(\d{1,2}\.\d{3}|\d{4,5}),?\s+art(?:iculo)?\.?\s*(\d+)(?:\s*[-.]?\s*(bis|ter|quater|quinquies))?$/,
  );
  if (lawArt) {
    return { type: "lawArticle", number: lawArt[1].replace(".", ""), article: lawArt[3] ? `${lawArt[2]} ${lawArt[3]}` : lawArt[2] };
  }
  const doc = q.match(/^(?:(?:ley|decreto[- ]ley)\s*(?:n[°ºo]?\.?\s*)?)?(\d{1,2}\.\d{3}|\d{4,5})$/);
  if (doc && (q.startsWith("ley") || q.startsWith("decreto") || doc[1].includes("."))) {
    return { type: "document", number: doc[1].replace(".", "") };
  }
  return null;
}

/**
 * Pasa lo que escribe el usuario a una consulta FTS5 segura:
 * cada palabra entre comillas (todas deben aparecer), "frases" exactas, y palabra* como prefijo.
 */
export function toFtsQuery(input: string): string | null {
  const parts: string[] = [];
  const re = /"([^"]+)"|(\S+)/g;
  for (const m of input.matchAll(re)) {
    if (m[1]) {
      const phrase = m[1].replace(/[^\p{L}\p{N}\s]/gu, " ").trim();
      if (phrase) parts.push(`"${phrase}"`);
      continue;
    }
    const prefix = m[2].endsWith("*");
    const word = m[2].replace(/[^\p{L}\p{N}]+/gu, " ").trim();
    if (word) parts.push(`"${word}"${prefix ? "*" : ""}`);
  }
  return parts.length ? parts.join(" ") : null;
}

export interface SearchHit {
  sectionId: string;
  sectionKey: string;
  number: string | null;
  heading: string | null;
  snippet: string;
  documentId: string;
  documentTitle: string;
  shortTitle: string | null;
  documentKind: string;
  documentNumber: string | null;
  promulgatedAt: string | null;
  /** «vigente», «parcial» o «derogado», según las notas de IMPO */
  vigencia: string;
}

export interface SearchResult {
  total: number;
  hits: SearchHit[];
}

export interface SearchOptions {
  limit?: number;
  offset?: number;
  kind?: string; // tipo de documento
  documentId?: string;
  fromYear?: number;
  toYear?: number;
  order?: "relevancia" | "reciente" | "antigua";
  court?: string; // filtro por tribunal (sentencias)
}

function filterClause(fts: string, opts: SearchOptions) {
  const where = ["sections_fts match ?", "s.level in ('articulo','disposicion')"];
  const params: unknown[] = [fts];
  if (opts.kind) {
    where.push("d.kind = ?");
    params.push(opts.kind);
  }
  if (opts.documentId) {
    where.push("d.id = ?");
    params.push(opts.documentId);
  }
  if (opts.fromYear) {
    where.push("cast(substr(coalesce(d.promulgated_at, d.published_at), 1, 4) as integer) >= ?");
    params.push(opts.fromYear);
  }
  if (opts.toYear) {
    where.push("cast(substr(coalesce(d.promulgated_at, d.published_at), 1, 4) as integer) <= ?");
    params.push(opts.toYear);
  }
  if (opts.court) {
    where.push("j.court = ?");
    params.push(opts.court);
  }
  const judgmentJoin = opts.court ? "\n       join judgments j on j.document_id = d.id" : "";
  const from = `from sections_fts
       join sections s on s.rowid = sections_fts.rowid
       join documents d on d.id = s.document_id${judgmentJoin}
       where ${where.join(" and ")}`;
  return { from, params };
}

const BM25 = "bm25(sections_fts, 5.0, 1.0, 0.3)";

export function searchArticles(db: DB, input: string, opts: SearchOptions = {}): SearchResult | null {
  const fts = toFtsQuery(input);
  if (!fts) return null;
  const { limit = 30, offset = 0 } = opts;
  const { from, params } = filterClause(fts, opts);
  const order =
    opts.order === "reciente"
      ? "coalesce(d.promulgated_at, d.published_at) desc nulls last, s.position"
      : opts.order === "antigua"
        ? "coalesce(d.promulgated_at, d.published_at) asc nulls last, s.position"
        : BM25;
  const sqlite = db.$client;
  const total = (sqlite.prepare(`select count(*) as n ${from}`).get(...params) as { n: number }).n;
  const hits = sqlite
    .prepare(
      `select s.id as sectionId, s.key as sectionKey, s.number, s.heading,
              coalesce(snippet(sections_fts, 1, ?, ?, '…', 28), snippet(sections_fts, -1, ?, ?, '…', 28), '') as snippet,
              d.id as documentId, d.title as documentTitle, d.short_title as shortTitle,
              d.kind as documentKind, d.number as documentNumber, d.promulgated_at as promulgatedAt,
              vigencia(s.text, s.source_notes) as vigencia
       ${from}
       order by ${order}
       limit ? offset ?`,
    )
    .all(MARK_START, MARK_END, MARK_START, MARK_END, ...params, limit, offset) as SearchHit[];
  return { total, hits };
}

export interface DocumentGroup {
  documentId: string;
  documentTitle: string;
  shortTitle: string | null;
  documentKind: string;
  documentNumber: string | null;
  promulgatedAt: string | null;
  count: number; // artículos de la norma que coinciden
  top: SearchHit[]; // los más pertinentes, en orden de relevancia
}

export interface GroupedResult {
  total: number; // artículos, en todas las normas
  groups: DocumentGroup[];
}

/**
 * Los mismos resultados que searchArticles, agrupados por norma. Por relevancia, primero las normas
 * con más artículos que coinciden (y, a igualdad, la de mejor artículo); por fecha, como la vista por artículo.
 */
export function searchByDocument(db: DB, input: string, opts: SearchOptions & { perGroup?: number } = {}): GroupedResult | null {
  const fts = toFtsQuery(input);
  if (!fts) return null;
  const perGroup = opts.perGroup ?? 3;
  const { from, params } = filterClause(fts, opts);
  const sqlite = db.$client;
  const rows = sqlite
    .prepare(
      `with m as (
         select s.id as sectionId, s.key as sectionKey, s.number, s.heading, s.position,
                coalesce(snippet(sections_fts, 1, ?, ?, '…', 28), snippet(sections_fts, -1, ?, ?, '…', 28), '') as snippet, ${BM25} as score,
                d.id as documentId, d.title as documentTitle, d.short_title as shortTitle,
                d.kind as documentKind, d.number as documentNumber, d.promulgated_at as promulgatedAt,
                coalesce(d.promulgated_at, d.published_at) as docDate, vigencia(s.text, s.source_notes) as vigencia
         ${from}
       ), r as (
         select m.*, row_number() over (partition by documentId order by score, position) as rn,
                count(*) over (partition by documentId) as cnt,
                min(score) over (partition by documentId) as best
         from m
       )
       select * from r where rn <= ?
       order by ${
         opts.order === "reciente"
           ? "docDate desc nulls last, documentId, rn"
           : opts.order === "antigua"
             ? "docDate asc nulls last, documentId, rn"
             : "cnt desc, best, documentId, rn"
       }`,
    )
    .all(MARK_START, MARK_END, MARK_START, MARK_END, ...params, perGroup) as (SearchHit & { cnt: number })[];
  const groups: DocumentGroup[] = [];
  let total = 0;
  for (const row of rows) {
    let g = groups.at(-1);
    if (!g || g.documentId !== row.documentId) {
      g = {
        documentId: row.documentId,
        documentTitle: row.documentTitle,
        shortTitle: row.shortTitle,
        documentKind: row.documentKind,
        documentNumber: row.documentNumber,
        promulgatedAt: row.promulgatedAt,
        count: row.cnt,
        top: [],
      };
      groups.push(g);
      total += row.cnt;
    }
    g.top.push({
      sectionId: row.sectionId,
      sectionKey: row.sectionKey,
      number: row.number,
      heading: row.heading,
      snippet: row.snippet,
      documentId: row.documentId,
      documentTitle: row.documentTitle,
      shortTitle: row.shortTitle,
      documentKind: row.documentKind,
      documentNumber: row.documentNumber,
      promulgatedAt: row.promulgatedAt,
      vigencia: row.vigencia,
    });
  }
  return { total, groups };
}

/** Resuelve una referencia directa al documento (y artículo) que existe en la base. */
export function resolveDirectRef(db: DB, ref: DirectRef): { documentId: string; sectionKey?: string } | null {
  const sqlite = db.$client;
  if (ref.type === "document") {
    const row = sqlite.prepare(`select id from documents where number = ? order by kind = 'ley' desc limit 1`).get(ref.number) as
      | { id: string }
      | undefined;
    return row ? { documentId: row.id } : null;
  }
  const row = sqlite
    .prepare(
      `select d.id as documentId, s.key as sectionKey from documents d
       join sections s on s.document_id = d.id
       where ${ref.type === "article" ? "d.short_title = ?" : "d.number = ?"}
         and s.level = 'articulo' and lower(s.number) = lower(?)
       order by d.kind = 'ley' desc
       limit 1`,
    )
    .get(ref.type === "article" ? ref.doc : ref.number, ref.article) as { documentId: string; sectionKey: string } | undefined;
  return row ?? null;
}

/** "art:81-bis" → "art-81-bis"; "h:LIBRO I|TITULO II" → "h-libro-i-titulo-ii". Ancla para la URL. */
export function anchorFor(sectionKey: string): string {
  return sectionKey
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9~]+/g, "-")
    .replace(/~/g, "-v")
    .replace(/-+$/, "");
}

export interface NoteHit {
  noteId: string;
  kind: string;
  snippet: string;
  documentId: string;
  shortTitle: string | null;
  documentTitle: string;
  sectionKey: string | null;
  sectionNumber: string | null;
}

/** Búsqueda en las notas propias (mismas reglas que en los artículos). */
export function searchNotes(db: DB, input: string, limit = 10): NoteHit[] {
  const fts = toFtsQuery(input);
  if (!fts) return [];
  return db.$client
    .prepare(
      `select n.id as noteId, n.kind, snippet(notes_fts, 0, ?, ?, '…', 24) as snippet,
              d.id as documentId, d.short_title as shortTitle, d.title as documentTitle,
              s.key as sectionKey, s.number as sectionNumber
       from notes_fts
       join notes n on n.rowid = notes_fts.rowid
       join documents d on d.id = n.document_id
       left join sections s on s.id = n.section_id
       where notes_fts match ?
       order by bm25(notes_fts)
       limit ?`,
    )
    .all(MARK_START, MARK_END, fts, limit) as NoteHit[];
}
