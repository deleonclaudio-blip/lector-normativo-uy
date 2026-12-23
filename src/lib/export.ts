import { asc, eq } from "drizzle-orm";
import type { DB } from "@/db/client";
import { documents, notes, sections } from "@/db/schema";
import { NOTE_KIND_LABEL, isNoteKind } from "./annotations";
import { formatInstant } from "./format";

/**
 * Todas las notas en un solo Markdown, ordenadas por norma y por artículo.
 * Sirve como respaldo legible y para llevar material a clase.
 */
export function exportNotesMarkdown(db: DB, { withText = false, now = new Date() } = {}): string {
  const rows = db
    .select({
      docId: documents.id,
      docTitle: documents.title,
      shortTitle: documents.shortTitle,
      sourceUrl: documents.sourceUrl,
      position: sections.position,
      level: sections.level,
      number: sections.number,
      heading: sections.heading,
      text: sections.text,
      kind: notes.kind,
      body: notes.body,
      updatedAt: notes.updatedAt,
    })
    .from(notes)
    .innerJoin(documents, eq(notes.documentId, documents.id))
    .leftJoin(sections, eq(notes.sectionId, sections.id))
    .orderBy(asc(documents.title), asc(sections.position), asc(notes.createdAt))
    .all();

  const out: string[] = [`# Mis notas`, ``, `Exportadas el ${formatInstant(now)}. ${rows.length} ${rows.length === 1 ? "nota" : "notas"}.`];
  let doc = "";
  let sectionTitle: string | null = null;
  for (const r of rows) {
    if (r.docId !== doc) {
      doc = r.docId;
      sectionTitle = null;
      out.push("", `## ${r.shortTitle ? `${r.shortTitle} – ` : ""}${r.docTitle}`);
      if (r.sourceUrl) out.push("", `Fuente: ${r.sourceUrl}`);
    }
    const title =
      r.position === null
        ? "Sobre toda la norma"
        : r.level === "articulo" && !r.number && r.heading ? r.heading : `${r.level === "articulo" ? `Artículo ${r.number}` : "Texto"}${r.heading ? ` · ${r.heading}` : ""}`;
    if (title !== sectionTitle) {
      sectionTitle = title;
      out.push("", `### ${title}`);
      if (withText && r.text) out.push("", ...r.text.split("\n\n").map((p) => `> ${p}`).flatMap((l, i) => (i ? [">", l] : [l])));
    }
    const label = isNoteKind(r.kind) ? NOTE_KIND_LABEL[r.kind] : r.kind;
    out.push("", `**${label}** · ${formatInstant(r.updatedAt)}`, "", r.body);
  }
  return out.join("\n") + "\n";
}
