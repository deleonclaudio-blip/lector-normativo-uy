// Qué cambió en IMPO respecto de lo cargado, sin escribir nada: lo usa `npm run check-updates`.
import { eq } from "drizzle-orm";
import type { DB } from "@/db/client";
import { notes, sections } from "@/db/schema";
import type { ParsedNorm } from "./parse";

export interface NormDiff {
  /** artículos cuyo texto, epígrafe o notas de IMPO cambiaron (las notas dicen si se derogó o se dio nueva redacción) */
  changed: string[];
  /** artículos nuevos en IMPO */
  added: string[];
  /** artículos que ya no figuran en IMPO */
  missing: string[];
  /** de los cambiados o desaparecidos, los que tienen notas tuyas */
  withNotes: string[];
}

const label = (s: { number: string | null; key: string }) => s.number ?? s.key;

export function diffNorm(db: DB, documentId: string, parsed: ParsedNorm): NormDiff {
  const current = new Map(
    db
      .select()
      .from(sections)
      .where(eq(sections.documentId, documentId))
      .all()
      .map((s) => [s.key, s]),
  );
  const diff: NormDiff = { changed: [], added: [], missing: [], withNotes: [] };
  const touched: string[] = [];
  const seen = new Set<string>();
  for (const item of parsed.items) {
    seen.add(item.key);
    if (item.level !== "articulo") continue;
    const old = current.get(item.key);
    if (!old || old.sourceState === "missing_in_source") {
      diff.added.push(label(item));
      continue;
    }
    if (old.heading !== item.heading || old.text !== item.text || old.sourceNotes !== item.sourceNotes ||
      JSON.stringify(old.sourceNoteLinks ?? []) !== JSON.stringify(item.sourceNoteLinks ?? [])) {
      diff.changed.push(label(item));
      touched.push(old.id);
    }
  }
  for (const [key, old] of current) {
    if (seen.has(key) || old.sourceState === "missing_in_source" || old.level !== "articulo") continue;
    diff.missing.push(label(old));
    touched.push(old.id);
  }
  if (touched.length) {
    const ids = new Set(touched);
    const noted = new Set(db.select({ sectionId: notes.sectionId }).from(notes).where(eq(notes.documentId, documentId)).all().map((n) => n.sectionId));
    for (const [, s] of current) if (ids.has(s.id) && noted.has(s.id)) diff.withNotes.push(label(s));
  }
  return diff;
}

export const hasChanges = (d: NormDiff) => d.changed.length + d.added.length + d.missing.length > 0;

