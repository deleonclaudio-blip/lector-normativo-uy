import { and, desc, eq, isNull, sql } from "drizzle-orm";
import type { DB } from "@/db/client";
import { documents, favorites, notes, sections } from "@/db/schema";

export const NOTE_KINDS = ["nota", "docencia", "revisar"] as const;
export type NoteKind = (typeof NOTE_KINDS)[number];
export const NOTE_KIND_LABEL: Record<NoteKind, string> = {
  nota: "Nota",
  docencia: "Docencia",
  revisar: "Revisar",
};

export function isNoteKind(v: unknown): v is NoteKind {
  return typeof v === "string" && (NOTE_KINDS as readonly string[]).includes(v);
}

export interface NoteInput {
  id?: string;
  documentId: string;
  sectionId: string | null;
  kind: NoteKind;
  body: string;
}

export const MAX_NOTE_LENGTH = 20_000;

export function saveNote(db: DB, input: NoteInput) {
  const body = input.body.trim();
  if (!body) throw new Error("La nota está vacía.");
  if (body.length > MAX_NOTE_LENGTH) throw new Error(`La nota supera los ${MAX_NOTE_LENGTH.toLocaleString("es-UY")} caracteres.`);
  if (input.sectionId) {
    const s = db.select({ documentId: sections.documentId }).from(sections).where(eq(sections.id, input.sectionId)).get();
    if (!s || s.documentId !== input.documentId) throw new Error("El artículo no pertenece a esa norma.");
  }
  if (input.id) {
    const r = db
      .update(notes)
      .set({ kind: input.kind, body })
      .where(eq(notes.id, input.id))
      .returning({ id: notes.id })
      .get();
    if (!r) throw new Error("La nota ya no existe.");
    return r.id;
  }
  return db
    .insert(notes)
    .values({ documentId: input.documentId, sectionId: input.sectionId, kind: input.kind, body })
    .returning({ id: notes.id })
    .get().id;
}

export function deleteNote(db: DB, id: string) {
  db.delete(notes).where(eq(notes.id, id)).run();
}

export function notesForDocument(db: DB, documentId: string) {
  return db.select().from(notes).where(eq(notes.documentId, documentId)).orderBy(notes.createdAt).all();
}

export function listNotes(db: DB, kind?: NoteKind) {
  return db
    .select({
      id: notes.id,
      kind: notes.kind,
      body: notes.body,
      updatedAt: notes.updatedAt,
      documentId: notes.documentId,
      sectionId: notes.sectionId,
      documentTitle: documents.title,
      shortTitle: documents.shortTitle,
      sectionKey: sections.key,
      sectionNumber: sections.number,
      sectionHeading: sections.heading,
      sectionTextPreview: sql<string | null>`SUBSTR(${sections.text}, 1, 200)`,
    })
    .from(notes)
    .innerJoin(documents, eq(notes.documentId, documents.id))
    .leftJoin(sections, eq(notes.sectionId, sections.id))
    .where(kind ? eq(notes.kind, kind) : undefined)
    .orderBy(desc(notes.updatedAt))
    .all();
}

export function noteCounts(db: DB): Record<NoteKind, number> {
  const rows = db.select({ kind: notes.kind, n: sql<number>`count(*)` }).from(notes).groupBy(notes.kind).all();
  const out: Record<NoteKind, number> = { nota: 0, docencia: 0, revisar: 0 };
  for (const r of rows) if (isNoteKind(r.kind)) out[r.kind] = r.n;
  return out;
}

/** Agrega o quita. Devuelve true si quedó como favorito. */
export function toggleFavorite(db: DB, documentId: string, sectionId: string | null): boolean {
  const where = and(
    eq(favorites.documentId, documentId),
    sectionId ? eq(favorites.sectionId, sectionId) : isNull(favorites.sectionId),
  );
  const existing = db.select({ id: favorites.id }).from(favorites).where(where).get();
  if (existing) {
    db.delete(favorites).where(eq(favorites.id, existing.id)).run();
    return false;
  }
  db.insert(favorites).values({ documentId, sectionId }).run();
  return true;
}

export function favoritesForDocument(db: DB, documentId: string) {
  return db.select().from(favorites).where(eq(favorites.documentId, documentId)).all();
}

export function listFavorites(db: DB) {
  return db
    .select({
      id: favorites.id,
      createdAt: favorites.createdAt,
      documentId: favorites.documentId,
      documentTitle: documents.title,
      shortTitle: documents.shortTitle,
      sectionId: favorites.sectionId,
      sectionKey: sections.key,
      sectionNumber: sections.number,
      sectionHeading: sections.heading,
      sectionText: sections.text,
    })
    .from(favorites)
    .innerJoin(documents, eq(favorites.documentId, documents.id))
    .leftJoin(sections, eq(favorites.sectionId, sections.id))
    .orderBy(desc(favorites.createdAt))
    .all();
}
