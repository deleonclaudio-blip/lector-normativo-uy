import type { DB } from "@/db/client";

export interface SectionSnapshot {
  id: string;
  text: string | null;
  sourceNotes: string | null;
  sourceNoteLinks: Array<{ text: string; href: string }> | null;
  savedAt: number;
}

type Row = { sectionId?: string; id: string; text: string | null; sourceNotes: string | null; sourceNoteLinksJson: string | null; savedAt: number };

const toSnapshot = (row: Row): SectionSnapshot => ({
  id: row.id,
  text: row.text,
  sourceNotes: row.sourceNotes,
  sourceNoteLinks: row.sourceNoteLinksJson ? (JSON.parse(row.sourceNoteLinksJson) as SectionSnapshot["sourceNoteLinks"]) : null,
  savedAt: row.savedAt,
});

/** Las últimas versiones de cada artículo de una norma, en una sola consulta (antes era una por artículo). */
export function listDocumentHistory(db: DB, documentId: string, limit = 5): Map<string, SectionSnapshot[]> {
  const rows = db.$client
    .prepare(
      `SELECT sectionId, id, text, sourceNotes, sourceNoteLinksJson, savedAt FROM (
         SELECT h.section_id AS sectionId, h.id, h.text, h.source_notes AS sourceNotes, h.source_note_links AS sourceNoteLinksJson,
                h.saved_at AS savedAt, row_number() OVER (PARTITION BY h.section_id ORDER BY h.saved_at DESC) AS n
         FROM section_history h JOIN sections s ON s.id = h.section_id
         WHERE s.document_id = ?
       ) WHERE n <= ? ORDER BY sectionId, savedAt DESC`,
    )
    .all(documentId, limit) as Row[];
  const out = new Map<string, SectionSnapshot[]>();
  for (const r of rows) {
    const list = out.get(r.sectionId!) ?? [];
    list.push(toSnapshot(r));
    out.set(r.sectionId!, list);
  }
  return out;
}

export function listSectionHistory(db: DB, sectionId: string, limit = 5): SectionSnapshot[] {
  return db.$client
    .prepare(
      `SELECT id, text, source_notes AS sourceNotes, source_note_links AS sourceNoteLinksJson, saved_at AS savedAt
       FROM section_history WHERE section_id = ? ORDER BY saved_at DESC LIMIT ?`,
    )
    .all(sectionId, limit)
    .map((r: unknown) => {
      const row = r as { id: string; text: string | null; sourceNotes: string | null; sourceNoteLinksJson: string | null; savedAt: number };
      return {
        id: row.id,
        text: row.text,
        sourceNotes: row.sourceNotes,
        sourceNoteLinks: row.sourceNoteLinksJson ? (JSON.parse(row.sourceNoteLinksJson) as SectionSnapshot["sourceNoteLinks"]) : null,
        savedAt: row.savedAt,
      };
    });
}
