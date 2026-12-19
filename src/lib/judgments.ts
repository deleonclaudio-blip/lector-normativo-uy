import { and, desc, eq, or, sql } from "drizzle-orm";
import { formatCivilDate } from "@/lib/format";
import type { DB } from "@/db/client";
import { documents, judgments, links, notes, sections } from "@/db/schema";

export interface JudgmentInput {
  documentId?: string; // para editar
  court: string;
  judgmentNumber: string;
  decidedAt: string; // AAAA-MM-DD
  matter?: string;
  iue?: string;
  judges?: string;
  /** código procesal de la causa: "2017", "1980" o vacío (sin indicar) */
  cpp?: string;
  sourceUrl?: string;
  text: string;
}

const clean = (s: string | undefined) => s?.replace(/\s+/g, " ").trim() || null;

/** Una línea por párrafo; se respetan los párrafos pegados desde la BJN o un PDF. */
export function judgmentParagraphs(raw: string): string {
  return raw
    .replace(/\r\n?/g, "\n")
    .split(/\n/)
    .map((l) => l.replace(/[ \t]+/g, " ").trim())
    .filter(Boolean)
    .join("\n\n");
}

export function validateJudgment(input: JudgmentInput): string | null {
  if (!clean(input.court)) return "Indicá el tribunal o juzgado.";
  if (!clean(input.judgmentNumber)) return "Indicá el número de sentencia.";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.decidedAt ?? "")) return "La fecha debe tener el formato AAAA-MM-DD.";
  const [y, m, d] = input.decidedAt.split("-").map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  if (date.getUTCMonth() !== m - 1 || date.getUTCDate() !== d) return "La fecha no existe.";
  if (!judgmentParagraphs(input.text ?? "")) return "Pegá el texto de la sentencia.";
  if (input.cpp && input.cpp !== "2017" && input.cpp !== "1980") return "El código procesal debe ser el de 2017 o el de 1980.";
  if (input.sourceUrl && !/^https?:\/\//.test(input.sourceUrl.trim())) return "El enlace debe empezar con http:// o https://.";
  return null;
}

/** Crea o edita una sentencia. Devuelve el id del documento. */
export function saveJudgment(db: DB, input: JudgmentInput, now = new Date()): string {
  const error = validateJudgment(input);
  if (error) throw new Error(error);
  const court = clean(input.court)!;
  const num = clean(input.judgmentNumber)!;
  const year = Number(input.decidedAt.slice(0, 4));
  const sourceUrl = clean(input.sourceUrl);
  const docValues = {
    kind: "sentencia" as const,
    number: `${court} ${num}`, // el número solo se repite entre tribunales distintos
    year,
    title: `Sentencia N° ${num} – ${court}`,
    shortTitle: `${court} ${num}`,
    source: sourceUrl?.includes("poderjudicial.gub.uy") ? ("bjn" as const) : ("manual" as const),
    sourceUrl,
    sourceLegend: null,
    promulgatedAt: input.decidedAt, // fecha de la sentencia: se filtra y ordena igual que las normas
    publishedAt: null,
    fetchedAt: now,
  };
  const judgmentValues = {
    court,
    judgmentNumber: num,
    decidedAt: input.decidedAt,
    matter: clean(input.matter),
    iue: clean(input.iue),
    judges: clean(input.judges),
    cpp: input.cpp === "2017" || input.cpp === "1980" ? (input.cpp as "2017" | "1980") : null,
  };
  const text = judgmentParagraphs(input.text);

  return db.transaction((tx) => {
    if (input.documentId) {
      const exists = tx.select({ id: documents.id }).from(documents).where(and(eq(documents.id, input.documentId), eq(documents.kind, "sentencia"))).get();
      if (!exists) throw new Error("La sentencia ya no existe.");
      tx.update(documents).set(docValues).where(eq(documents.id, input.documentId)).run();
      tx.update(judgments).set(judgmentValues).where(eq(judgments.documentId, input.documentId)).run();
      tx.update(sections).set({ text }).where(and(eq(sections.documentId, input.documentId), eq(sections.key, "sentencia"))).run();
      return input.documentId;
    }
    const dup = tx
      .select({ id: documents.id })
      .from(documents)
      .where(and(eq(documents.kind, "sentencia"), eq(documents.number, docValues.number), eq(documents.year, year)))
      .get();
    if (dup) throw new Error(`Ya cargaste la sentencia N° ${num}/${year} de ${court}.`);
    const { id } = tx.insert(documents).values(docValues).returning({ id: documents.id }).get();
    tx.insert(judgments).values({ documentId: id, ...judgmentValues }).run();
    tx.insert(sections)
      .values({ documentId: id, level: "disposicion", key: "sentencia", number: null, heading: null, text, position: 0 })
      .run();
    return id;
  });
}

/** Borra una sentencia y sus vínculos. Se niega si tiene notas: son trabajo propio. */
export function deleteJudgment(db: DB, documentId: string) {
  db.transaction((tx) => {
    const n = tx.select({ n: sql<number>`count(*)` }).from(notes).where(eq(notes.documentId, documentId)).get()!.n;
    if (n) throw new Error(`La sentencia tiene ${n} ${n === 1 ? "nota" : "notas"}: borralas primero.`);
    tx.delete(links).where(or(eq(links.fromDocumentId, documentId), eq(links.toDocumentId, documentId))).run();
    tx.delete(documents).where(and(eq(documents.id, documentId), eq(documents.kind, "sentencia"))).run();
  });
}

export function getJudgment(db: DB, documentId: string) {
  return db.select().from(judgments).where(eq(judgments.documentId, documentId)).get() ?? null;
}

export function listCourts(db: DB): string[] {
  return (db.$client.prepare("SELECT DISTINCT court FROM judgments ORDER BY court").all() as { court: string }[]).map((r) => r.court);
}

export function listJudgments(db: DB) {
  return db
    .select({
      documentId: documents.id,
      title: documents.title,
      shortTitle: documents.shortTitle,
      court: judgments.court,
      judgmentNumber: judgments.judgmentNumber,
      decidedAt: judgments.decidedAt,
      matter: judgments.matter,
      iue: judgments.iue,
    })
    .from(judgments)
    .innerJoin(documents, eq(judgments.documentId, documents.id))
    .orderBy(desc(judgments.decidedAt))
    .all();
}

// ---------- listado con filtros (en producción hay miles: nunca se manda la lista entera) ----------

export const JUDGMENTS_PAGE_SIZE = 50;

export interface JudgmentFilter {
  court?: string;
  year?: string;
  /** IUE, número, materia o tribunal */
  q?: string;
  page?: number;
}

const likeTerm = (q: string) => `%${q.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;

function filterSql(f: JudgmentFilter) {
  const parts = [];
  if (f.court) parts.push(sql`${judgments.court} = ${f.court}`);
  if (f.year && /^\d{4}$/.test(f.year)) parts.push(sql`substr(${judgments.decidedAt}, 1, 4) = ${f.year}`);
  const q = f.q?.trim().slice(0, 100);
  if (q) {
    const t = likeTerm(q);
    parts.push(
      sql`(${judgments.iue} like ${t} escape '\\' or ${judgments.judgmentNumber} like ${t} escape '\\' or ${judgments.matter} like ${t} escape '\\' or ${judgments.court} like ${t} escape '\\')`,
    );
  }
  return parts.length ? sql.join(parts, sql` and `) : undefined;
}

export function searchJudgments(db: DB, f: JudgmentFilter) {
  const where = filterSql(f);
  const total = db.select({ n: sql<number>`count(*)` }).from(judgments).where(where).get()!.n;
  const pages = Math.max(1, Math.ceil(total / JUDGMENTS_PAGE_SIZE));
  const page = Math.min(Math.max(1, Math.floor(f.page ?? 1)), pages);
  const rows = db
    .select({
      documentId: documents.id,
      court: judgments.court,
      judgmentNumber: judgments.judgmentNumber,
      decidedAt: judgments.decidedAt,
      matter: judgments.matter,
      iue: judgments.iue,
    })
    .from(judgments)
    .innerJoin(documents, eq(judgments.documentId, documents.id))
    .where(where)
    .orderBy(desc(judgments.decidedAt), desc(documents.id))
    .limit(JUDGMENTS_PAGE_SIZE)
    .offset((page - 1) * JUDGMENTS_PAGE_SIZE)
    .all();
  return { rows, total, page, pages };
}

/** Tribunales y años con su cantidad, para los filtros. */
export function judgmentFacets(db: DB) {
  const c = db.$client;
  return {
    courts: c.prepare("SELECT court, count(*) AS n FROM judgments GROUP BY court ORDER BY n DESC, court").all() as { court: string; n: number }[],
    years: c
      .prepare("SELECT substr(decided_at, 1, 4) AS year, count(*) AS n FROM judgments WHERE decided_at IS NOT NULL GROUP BY year ORDER BY year DESC")
      .all() as { year: string; n: number }[],
  };
}

export interface JudgmentSuggestion {
  documentId: string;
  title: string;
  label: string;
}

export const judgmentLabel = (j: { shortTitle: string | null; decidedAt: string | null; iue: string | null }) =>
  [j.shortTitle, j.decidedAt ? formatCivilDate(j.decidedAt) : null, j.iue ? `IUE ${j.iue}` : null].filter(Boolean).join(" · ");

/** Hasta `limit` sentencias que coinciden con lo escrito (para autocompletar). */
export function suggestJudgments(db: DB, q: string, opts: { exclude?: string; until?: string | null; limit?: number } = {}): JudgmentSuggestion[] {
  const text = q.replace(/^sentencia:\s*/i, "").trim().slice(0, 100);
  if (text.length < 2) return [];
  const t = likeTerm(text);
  const parts = [
    sql`(${documents.title} like ${t} escape '\\' or ${judgments.iue} like ${t} escape '\\' or ${judgments.judgmentNumber} like ${t} escape '\\')`,
  ];
  if (opts.exclude) parts.push(sql`${documents.id} <> ${opts.exclude}`);
  if (opts.until) parts.push(sql`(${judgments.decidedAt} is null or ${judgments.decidedAt} <= ${opts.until})`);
  return db
    .select({ documentId: documents.id, title: documents.title, shortTitle: documents.shortTitle, decidedAt: judgments.decidedAt, iue: judgments.iue })
    .from(judgments)
    .innerJoin(documents, eq(judgments.documentId, documents.id))
    .where(sql.join(parts, sql` and `))
    .orderBy(desc(judgments.decidedAt))
    .limit(Math.min(opts.limit ?? 20, 50))
    .all()
    .map((j) => ({ documentId: j.documentId, title: j.title, label: judgmentLabel(j) }));
}
