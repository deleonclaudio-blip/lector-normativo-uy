// Citas en el texto de las sentencias, indexadas para ver desde cada artículo qué sentencias lo citan.
// Son detectadas (heurística), no confirmadas: se muestran aparte de los vínculos que se confirman a mano.

import { and, eq, inArray, sql } from "drizzle-orm";
import type { DB } from "@/db/client";
import { citationIndexState, documents, judgmentCitations, judgments } from "@/db/schema";
import { detectCitations, findDocument, targetKey } from "./citations";
import { DETECTOR_VERSION, keysFor } from "./normCitations";
import { docLabel } from "./labels";
import { anchorFor } from "./search";

/** Versión del índice de sentencias (aparte de la de normas): subirla rehace todo en segundo plano. */
export const JUDGMENT_INDEX_VERSION = 1000 + DETECTOR_VERSION;

/** El CPP de 2017 rige desde el 1/11/2017; antes, «CPP» a secas es el de 1980. Solo si la causa no tiene código indicado. */
const CPP_2017_IN_FORCE = "2017-11-01";

export function cpp1980For(cpp: string | null, decidedAt: string | null): boolean {
  if (cpp === "1980") return true;
  if (cpp === "2017") return false;
  return Boolean(decidedAt && decidedAt < CPP_2017_IN_FORCE);
}

const normArt = (a: string) => a.toLowerCase().replace(/\s+/g, " ").trim();

/** Rehace las citas de una sentencia. */
export function indexJudgmentCitations(db: DB, documentId: string, now = new Date()): number {
  const row = db.$client
    .prepare(
      `select j.cpp, j.decided_at d, s.text from judgments j join sections s on s.document_id = j.document_id and s.key = 'sentencia'
       where j.document_id = ?`,
    )
    .get(documentId) as { cpp: string | null; d: string | null; text: string | null } | undefined;
  const counts = new Map<string, { target: string; article: string | null; count: number }>();
  if (row?.text) {
    for (const d of detectCitations(row.text, { cpp1980: cpp1980For(row.cpp, row.d) })) {
      const target = targetKey(d.target);
      if (target === "self") continue;
      for (const a of d.articles.length ? d.articles.map(normArt) : [null]) {
        const k = `${target}|${a ?? ""}`;
        const c = counts.get(k);
        if (c) c.count++;
        else counts.set(k, { target, article: a, count: 1 });
      }
    }
  }
  const rows = [...counts.values()].map((c) => ({ judgmentId: documentId, ...c }));
  db.transaction((tx) => {
    tx.delete(judgmentCitations).where(eq(judgmentCitations.judgmentId, documentId)).run();
    for (let i = 0; i < rows.length; i += 500) tx.insert(judgmentCitations).values(rows.slice(i, i + 500)).run();
    tx.insert(citationIndexState)
      .values({ documentId, version: JUDGMENT_INDEX_VERSION, indexedAt: now })
      .onConflictDoUpdate({ target: citationIndexState.documentId, set: { version: JUDGMENT_INDEX_VERSION, indexedAt: now } })
      .run();
  });
  return rows.length;
}

/** Sentencias sin indexar, cambiadas después de indexadas o indexadas con otro detector. */
export function staleJudgmentIds(db: DB, limit = 1_000_000): string[] {
  return (
    db.$client
      .prepare(
        `select d.id from documents d left join citation_index_state st on st.document_id = d.id
         where d.kind = 'sentencia' and (st.version is null or st.version != ? or st.indexed_at < d.updated_at) limit ?`,
      )
      .all(JUDGMENT_INDEX_VERSION, limit) as { id: string }[]
  ).map((r) => r.id);
}

// ---------- en segundo plano ----------

const g = globalThis as unknown as { __citasSentencias?: { running: boolean; done: number; pending: number } };

export function judgmentIndexState() {
  return g.__citasSentencias ?? { running: false, done: 0, pending: 0 };
}

/** Indexa de a tandas sin trabar el servidor (cede el turno entre tanda y tanda). Devuelve la promesa, o null si ya corre. */
export function startJudgmentCitationIndex(db: DB, batch = 25): Promise<number> | null {
  if (g.__citasSentencias?.running) return null;
  const st: { running: boolean; done: number; pending: number } = { running: true, done: 0, pending: 0 };
  g.__citasSentencias = st;
  return (async () => {
    try {
      for (;;) {
        const ids = staleJudgmentIds(db, batch);
        if (!ids.length) break;
        st.pending = ids.length;
        for (const id of ids) indexJudgmentCitations(db, id);
        st.done += ids.length;
        await new Promise((r) => setTimeout(r, 20));
      }
    } catch (e) {
      console.error("Índice de citas de sentencias:", e);
    } finally {
      st.running = false;
      st.pending = 0;
    }
    return st.done;
  })();
}

// ---------- consultas ----------

export interface CiteTarget {
  keys: string[];
  article: string;
  /** «CPP, art. 224» */
  label: string;
  documentId: string;
  /** enlace al artículo en la norma */
  href: string;
}

/** El artículo de una norma cargada, como destino de citas. */
export function citeTargetFor(db: DB, documentId: string, article: string): CiteTarget | null {
  const doc = db
    .select({ id: documents.id, kind: documents.kind, shortTitle: documents.shortTitle, number: documents.number, title: documents.title })
    .from(documents)
    .where(eq(documents.id, documentId))
    .get();
  if (!doc || doc.kind === "sentencia") return null;
  const keys = keysFor(doc);
  if (!keys.length) return null;
  const a = normArt(article);
  const sec = db.$client
    .prepare("select key from sections where document_id = ? and level = 'articulo' and lower(number) = ? limit 1")
    .get(doc.id, a) as { key: string } | undefined;
  return { keys, article: a, label: `${docLabel(doc)}, art. ${a}`, documentId: doc.id, href: `/doc/${doc.id}${sec ? `#${anchorFor(sec.key)}` : ""}` };
}

/** «art. 224 del CPP», «CP 310 bis», «artículo 5 de la Ley 19.580» → el artículo (si la norma está cargada). */
export function parseArticleRef(db: DB, text: string): CiteTarget | null {
  const t = text.trim().slice(0, 120);
  if (!t) return null;
  // «224 CPP» / «CPP 224» → «art. 224 del CPP» para el detector
  const tries = [t, `art. ${t}`, t.replace(/^(.*?)\s+(?:art(?:[ií]culo|s)?\.?\s*)?(\d{1,4}(?:\s*(?:bis|ter|quater))?)$/iu, "art. $2 del $1")];
  for (const s of tries) {
    const d = detectCitations(s)[0];
    if (!d?.articles.length || d.target.kind === "self") continue;
    const doc = findDocument(db, d.target);
    if (!doc) return null;
    return citeTargetFor(db, doc.id, d.articles[0]!);
  }
  return null;
}

/** Condición SQL: la sentencia cita ese artículo. */
export function citesSql(t: Pick<CiteTarget, "keys" | "article">) {
  return sql`${judgments.documentId} in (select ${judgmentCitations.judgmentId} from ${judgmentCitations} where ${inArray(judgmentCitations.target, t.keys)} and ${judgmentCitations.article} = ${t.article})`;
}

/** Cuántas sentencias citan cada artículo de una norma: número de artículo (minúsculas) → cantidad. */
export function citeCountsForNorm(db: DB, documentId: string): Map<string, number> {
  const doc = db.select({ kind: documents.kind, shortTitle: documents.shortTitle, number: documents.number }).from(documents).where(eq(documents.id, documentId)).get();
  const out = new Map<string, number>();
  if (!doc || doc.kind === "sentencia") return out;
  const keys = keysFor(doc);
  if (!keys.length) return out;
  const rows = db
    .select({ article: judgmentCitations.article, n: sql<number>`count(distinct ${judgmentCitations.judgmentId})` })
    .from(judgmentCitations)
    .where(and(inArray(judgmentCitations.target, keys), sql`${judgmentCitations.article} is not null`))
    .groupBy(judgmentCitations.article)
    .all();
  for (const r of rows) out.set(r.article!, r.n);
  return out;
}

/** Cuántas sentencias citan el artículo y las más recientes (para el conector). */
export function citingJudgments(db: DB, t: Pick<CiteTarget, "keys" | "article">, limit = 5) {
  const marks = t.keys.map(() => "?").join(",");
  const from = `from judgment_citations c join judgments j on j.document_id = c.judgment_id
     where c.target in (${marks}) and c.article = ?`;
  const total = db.$client.prepare(`select count(distinct c.judgment_id) ${from}`).pluck().get(...t.keys, t.article) as number;
  const recent = db.$client
    .prepare(
      `select distinct j.document_id id, j.court, j.judgment_number num, j.decided_at d, j.judgment_type type ${from}
       order by j.decided_at desc limit ?`,
    )
    .all(...t.keys, t.article, limit) as { id: string; court: string; num: string | null; d: string | null; type: string | null }[];
  return { total, recent };
}
