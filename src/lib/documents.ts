import { asc, desc, eq, ne } from "drizzle-orm";
import type { DB } from "@/db/client";
import { documents, sections } from "@/db/schema";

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
    })
    .from(documents);
  return (withJudgments ? q : q.where(ne(documents.kind, "sentencia"))).orderBy(desc(documents.fetchedAt)).all();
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
