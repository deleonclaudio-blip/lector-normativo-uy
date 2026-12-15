import { and, eq, sql } from "drizzle-orm";
import type { DB } from "@/db/client";
import { documents, importRuns, notes, sectionHistory, sections } from "@/db/schema";
import type { ParsedNorm } from "./parse";

export interface ImportReport {
  documentId: string;
  title: string;
  created: boolean;
  sectionsAdded: number;
  sectionsChanged: number;
  sectionsMissing: number;
  /** Artículos cuyo texto cambió y que tienen notas propias: hay que revisarlas. */
  changedWithNotes: string[];
}

/**
 * Crea o actualiza una norma. Nunca borra secciones: las que ya no vienen en la fuente
 * quedan marcadas como 'missing_in_source', así no se pierden notas ni vínculos.
 */
export function importNorm(db: DB, parsed: ParsedNorm, sourceUrl: string, now = new Date()): ImportReport {
  try {
    return db.transaction((tx) => {
      const existing = tx
        .select()
        .from(documents)
        .where(
          and(
            eq(documents.kind, parsed.kind),
            parsed.number === null ? sql`${documents.number} is null` : eq(documents.number, parsed.number),
            parsed.year === null ? sql`${documents.year} is null` : eq(documents.year, parsed.year),
          ),
        )
        .get();

      const docValues = {
        kind: parsed.kind,
        number: parsed.number,
        year: parsed.year,
        title: parsed.title,
        shortTitle: parsed.shortTitle,
        source: "impo" as const,
        sourceUrl,
        sourceLegend: parsed.sourceLegend,
        promulgatedAt: parsed.promulgatedAt,
        publishedAt: parsed.publishedAt,
        fetchedAt: now,
      };

      const documentId = existing
        ? (tx.update(documents).set(docValues).where(eq(documents.id, existing.id)).run(), existing.id)
        : tx.insert(documents).values(docValues).returning({ id: documents.id }).get().id;

      const current = new Map(
        tx.select().from(sections).where(eq(sections.documentId, documentId)).all().map((s) => [s.key, s]),
      );
      const idByKey = new Map<string, string>();
      const seen = new Set<string>();
      const changedIds: string[] = [];
      let added = 0;

      for (const item of parsed.items) {
        seen.add(item.key);
        const parentId = item.parentKey ? (idByKey.get(item.parentKey) ?? null) : null;
        const values = {
          documentId,
          parentId,
          level: item.level,
          key: item.key,
          number: item.number,
          heading: item.heading,
          text: item.text,
          sourceNotes: item.sourceNotes,
          sourceNoteLinks: item.sourceNoteLinks.length ? item.sourceNoteLinks : null,
          position: item.position,
          sourceState: "present" as const,
        };
        const old = current.get(item.key);
        if (!old) {
          const { id } = tx.insert(sections).values(values).returning({ id: sections.id }).get();
          idByKey.set(item.key, id);
          added++;
          continue;
        }
        idByKey.set(item.key, old.id);
        const contentChanged =
          old.heading !== item.heading ||
          old.text !== item.text ||
          old.sourceNotes !== item.sourceNotes ||
          JSON.stringify(old.sourceNoteLinks ?? []) !== JSON.stringify(item.sourceNoteLinks);
        const structureChanged =
          old.parentId !== parentId ||
          old.position !== item.position ||
          old.level !== item.level ||
          old.number !== item.number ||
          old.sourceState !== "present";
        if (contentChanged) {
          tx.insert(sectionHistory).values({
            sectionId: old.id,
            documentId,
            text: old.text,
            sourceNotes: old.sourceNotes,
            sourceNoteLinks: old.sourceNoteLinks,
            savedAt: now,
          }).run();
        }
        if (contentChanged || structureChanged) {
          tx.update(sections).set(values).where(eq(sections.id, old.id)).run();
        }
        if (contentChanged) changedIds.push(old.id);
      }

      let missing = 0;
      for (const [key, old] of current) {
        if (seen.has(key) || old.sourceState === "missing_in_source") continue;
        tx.update(sections).set({ sourceState: "missing_in_source" }).where(eq(sections.id, old.id)).run();
        changedIds.push(old.id);
        missing++;
      }

      const changedWithNotes = changedIds.length
        ? tx
            .selectDistinct({ number: sections.number })
            .from(notes)
            .innerJoin(sections, eq(notes.sectionId, sections.id))
            .where(sql`${sections.id} in ${changedIds}`)
            .all()
            .map((r) => r.number ?? "?")
        : [];

      tx.insert(importRuns)
        .values({
          documentId,
          sourceUrl,
          status: "ok",
          sectionsAdded: added,
          sectionsChanged: changedIds.length - missing,
          sectionsMissing: missing,
        })
        .run();

      return {
        documentId,
        title: parsed.title,
        created: !existing,
        sectionsAdded: added,
        sectionsChanged: changedIds.length - missing,
        sectionsMissing: missing,
        changedWithNotes,
      };
    });
  } catch (err) {
    db.insert(importRuns)
      .values({ sourceUrl, status: "failed", error: err instanceof Error ? err.message : String(err) })
      .run();
    throw err;
  }
}
