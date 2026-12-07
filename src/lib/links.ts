import { and, eq, inArray, or } from "drizzle-orm";
import { alias } from "drizzle-orm/sqlite-core";
import type { DB } from "@/db/client";
import { documents, links, sections } from "@/db/schema";

export const MANUAL_RELATIONS = ["cita", "interpreta", "aplica", "reglamenta", "modifica", "deroga"] as const;
export type ManualRelation = (typeof MANUAL_RELATIONS)[number];

export const RELATION_OUT: Record<string, string> = {
  cita: "Remite a",
  interpreta: "Interpreta",
  aplica: "Aplica",
  reglamenta: "Reglamenta",
  modifica: "Modifica",
  deroga: "Deroga",
};
export const RELATION_IN: Record<string, string> = {
  cita: "Citado por",
  interpreta: "Interpretado por",
  aplica: "Aplicado por",
  reglamenta: "Reglamentado por",
  modifica: "Modificado por",
  deroga: "Derogado por",
};

export function isManualRelation(v: unknown): v is ManualRelation {
  return typeof v === "string" && (MANUAL_RELATIONS as readonly string[]).includes(v);
}

export interface LinkEnd {
  documentId: string;
  shortTitle: string | null;
  documentTitle: string;
  documentKind: string;
  documentNumber: string | null;
  sectionKey: string | null;
  sectionNumber: string | null;
}

export interface ImpoRef extends LinkEnd {}

/**
 * Artículos (de cualquier norma cargada) cuyas notas de IMPO remiten a artículos de este documento.
 * Se calcula al vuelo desde las notas: no hay copia que se desincronice al reimportar.
 * Devuelve: clave del artículo destino → artículos que remiten a él.
 */
export function incomingImpoRefs(db: DB, documentId: string): Map<string, ImpoRef[]> {
  const doc = db.select({ url: documents.sourceUrl }).from(documents).where(eq(documents.id, documentId)).get();
  const out = new Map<string, ImpoRef[]>();
  if (!doc?.url?.startsWith("https://www.impo.com.uy/")) return out;
  const docPath = new URL(doc.url).pathname;
  const rows = db.$client
    .prepare(
      `select s.document_id as documentId, d.short_title as shortTitle, d.title as documentTitle, d.kind as documentKind, d.number as documentNumber,
              s.key as sectionKey, s.number as sectionNumber, j.value ->> '$.href' as href
       from sections s
       join documents d on d.id = s.document_id
       join json_each(s.source_note_links) j
       where s.source_note_links is not null
         and (j.value ->> '$.href') like ? escape '\\'`,
    )
    .all(docPath.replace(/[%_\\]/g, "\\$&") + "/%") as Array<ImpoRef & { href: string }>;
  for (const { href, ...ref } of rows) {
    const art = href.slice(docPath.length + 1).split(/[/?#]/)[0];
    if (!art) continue;
    const target = `art:${art.toLowerCase().replace(/_/g, "-")}`;
    if (ref.documentId === documentId && ref.sectionKey === target) continue; // autorreferencia
    const list = out.get(target) ?? [];
    if (!list.some((r) => r.documentId === ref.documentId && r.sectionKey === ref.sectionKey)) list.push(ref);
    out.set(target, list);
  }
  for (const list of out.values()) list.sort((a, b) => collateArticle(a.sectionNumber, b.sectionNumber));
  return out;
}

function collateArticle(a: string | null, b: string | null) {
  return (parseInt(a ?? "", 10) || 0) - (parseInt(b ?? "", 10) || 0) || (a ?? "").localeCompare(b ?? "");
}

export interface LinkInput {
  fromDocumentId: string;
  fromSectionId: string | null;
  toDocumentId: string;
  toSectionId: string | null;
  relation: ManualRelation;
  comment?: string | null;
  /** "detectado": lo propuso la detección de citas y el usuario lo confirmó */
  origin?: "manual" | "detectado";
}

/** Vínculos que el usuario creó o confirmó (los de IMPO se calculan aparte). */
const OWN_ORIGINS = ["manual", "detectado"];

export function createLink(db: DB, input: LinkInput): string {
  if (input.fromDocumentId === input.toDocumentId && input.fromSectionId === input.toSectionId) {
    throw new Error("No se puede vincular un artículo consigo mismo.");
  }
  const same = db
    .select()
    .from(links)
    .where(and(eq(links.fromDocumentId, input.fromDocumentId), eq(links.toDocumentId, input.toDocumentId), eq(links.relation, input.relation)))
    .all()
    .some((l) => l.fromSectionId === input.fromSectionId && l.toSectionId === input.toSectionId);
  if (same) throw new Error("Ese vínculo ya existe.");
  return db
    .insert(links)
    .values({ ...input, comment: input.comment?.trim() || null, origin: input.origin ?? "manual" })
    .returning({ id: links.id })
    .get().id;
}

export function deleteLink(db: DB, id: string) {
  db.delete(links).where(and(eq(links.id, id), inArray(links.origin, OWN_ORIGINS))).run();
}

export interface ManualLinkView {
  id: string;
  relation: string;
  origin: string;
  comment: string | null;
  direction: "out" | "in";
  /** sección de este documento a la que pertenece el vínculo (null = toda la norma) */
  localSectionId: string | null;
  other: LinkEnd;
}

/** Vínculos manuales que salen de o llegan a este documento, vistos desde él. */
export function manualLinksForDocument(db: DB, documentId: string): ManualLinkView[] {
  const fromDoc = alias(documents, "from_doc");
  const toDoc = alias(documents, "to_doc");
  const fromSec = alias(sections, "from_sec");
  const toSec = alias(sections, "to_sec");
  const rows = db
    .select({
      id: links.id,
      relation: links.relation,
      origin: links.origin,
      comment: links.comment,
      fromDocumentId: links.fromDocumentId,
      fromSectionId: links.fromSectionId,
      toDocumentId: links.toDocumentId,
      toSectionId: links.toSectionId,
      fromShort: fromDoc.shortTitle,
      fromTitle: fromDoc.title,
      fromKind: fromDoc.kind,
      fromDocNumber: fromDoc.number,
      fromKey: fromSec.key,
      fromNumber: fromSec.number,
      toShort: toDoc.shortTitle,
      toTitle: toDoc.title,
      toKind: toDoc.kind,
      toDocNumber: toDoc.number,
      toKey: toSec.key,
      toNumber: toSec.number,
    })
    .from(links)
    .innerJoin(fromDoc, eq(links.fromDocumentId, fromDoc.id))
    .innerJoin(toDoc, eq(links.toDocumentId, toDoc.id))
    .leftJoin(fromSec, eq(links.fromSectionId, fromSec.id))
    .leftJoin(toSec, eq(links.toSectionId, toSec.id))
    // las instancias de un caso se muestran en la historia jurisprudencial, no acá
    .where(and(inArray(links.origin, OWN_ORIGINS), inArray(links.relation, [...MANUAL_RELATIONS]), or(eq(links.fromDocumentId, documentId), eq(links.toDocumentId, documentId))))
    .all();

  const views: ManualLinkView[] = [];
  for (const r of rows) {
    if (r.fromDocumentId === documentId) {
      views.push({
        id: r.id,
        relation: r.relation,
        origin: r.origin,
        comment: r.comment,
        direction: "out",
        localSectionId: r.fromSectionId,
        other: { documentId: r.toDocumentId, shortTitle: r.toShort, documentTitle: r.toTitle, documentKind: r.toKind, documentNumber: r.toDocNumber, sectionKey: r.toKey, sectionNumber: r.toNumber },
      });
    }
    if (r.toDocumentId === documentId) {
      views.push({
        id: r.id,
        relation: r.relation,
        origin: r.origin,
        comment: r.comment,
        direction: "in",
        localSectionId: r.toSectionId,
        other: { documentId: r.fromDocumentId, shortTitle: r.fromShort, documentTitle: r.fromTitle, documentKind: r.fromKind, documentNumber: r.fromDocNumber, sectionKey: r.fromKey, sectionNumber: r.fromNumber },
      });
    }
  }
  return views;
}
