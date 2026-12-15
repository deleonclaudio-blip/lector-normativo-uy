import type { DB } from "@/db/client";

export interface SectionSnapshot {
  id: string;
  text: string | null;
  sourceNotes: string | null;
  sourceNoteLinks: Array<{ text: string; href: string }> | null;
  savedAt: number;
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
