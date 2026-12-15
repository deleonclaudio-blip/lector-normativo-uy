import { and, asc, desc, eq, ne, or, sql } from "drizzle-orm";
import type { DB } from "@/db/client";
import { documents, favorites, links, notes, sections } from "@/db/schema";

/** Normas cargadas; las sentencias tienen su propio listado salvo que se pidan. */
export function listDocuments(db: DB, { withJudgments = false } = {}) {
  const q = db
    .select({
      id: documents.id,
      title: documents.title,
      shortTitle: documents.shortTitle,
      number: documents.number,
      year: documents.year,
      kind: documents.kind,
      promulgatedAt: documents.promulgatedAt,
      fetchedAt: documents.fetchedAt,
      source: documents.source,
      sourceUrl: documents.sourceUrl,
    })
    .from(documents);
  const kindOrder = sql<number>`CASE ${documents.kind}
    WHEN 'constitucion' THEN 0
    WHEN 'codigo'       THEN 1
    WHEN 'decreto_ley'  THEN 2
    ELSE                     3
  END`;
  return (withJudgments ? q : q.where(ne(documents.kind, "sentencia")))
    .orderBy(kindOrder, asc(documents.year), asc(documents.title))
    .all();
}

export function getDocument(db: DB, id: string) {
  const doc = db.select().from(documents).where(eq(documents.id, id)).get();
  if (!doc) return null;
  const parts = db
    .select()
    .from(sections)
    .where(eq(sections.documentId, id))
    .orderBy(asc(sections.position))
    .all();
  return { doc, sections: parts };
}

export type DocumentWithSections = NonNullable<ReturnType<typeof getDocument>>;

/**
 * Borra una norma cargada (no una sentencia: esas tienen su propio botón). Se niega si tiene trabajo tuyo:
 * notas, favoritos o vínculos hechos a mano, desde o hacia ella. Los vínculos automáticos (notas de IMPO,
 * citas detectadas) se van con ella: se rehacen si se vuelve a importar.
 */
export function deleteNorm(db: DB, documentId: string) {
  return db.transaction((tx) => {
    const doc = tx.select().from(documents).where(eq(documents.id, documentId)).get();
    if (!doc) throw new Error("No existe esa norma.");
    if (doc.kind === "sentencia") throw new Error("Es una sentencia: borrala desde su ficha.");
    const count = (q: { n: number } | undefined) => q?.n ?? 0;
    const n = count(tx.select({ n: sql<number>`count(*)` }).from(notes).where(eq(notes.documentId, documentId)).get());
    const f = count(tx.select({ n: sql<number>`count(*)` }).from(favorites).where(eq(favorites.documentId, documentId)).get());
    const touches = or(eq(links.fromDocumentId, documentId), eq(links.toDocumentId, documentId));
    const l = count(tx.select({ n: sql<number>`count(*)` }).from(links).where(and(touches, eq(links.origin, "manual"))).get());
    const mine = [
      n && `${n} ${n === 1 ? "nota" : "notas"}`,
      f && `${f} ${f === 1 ? "favorito" : "favoritos"}`,
      l && `${l} ${l === 1 ? "vínculo hecho a mano" : "vínculos hechos a mano"}`,
    ].filter(Boolean);
    if (mine.length) throw new Error(`No la borro: tiene ${mine.join(", ")}. Borralos primero si de verdad no los querés.`);
    tx.delete(links).where(touches).run();
    tx.delete(documents).where(eq(documents.id, documentId)).run();
    return doc;
  });
}
