// Historia jurisprudencial: cadena de instancias de un mismo caso (1ª instancia → apelación → casación).
// Se guarda un solo sentido: un vínculo "instancia_anterior" de la sentencia que revisa a la revisada.
// El sentido inverso ("instancia posterior") se deduce; así no hay dos filas que puedan contradecirse.

import { and, eq, inArray } from "drizzle-orm";
import type { DB } from "@/db/client";
import { documents, judgments, links } from "@/db/schema";

const REL = "instancia_anterior";

export interface CaseNode {
  documentId: string;
  shortTitle: string | null;
  court: string;
  judgmentNumber: string | null;
  decidedAt: string | null;
  iue: string | null;
  /** id de la sentencia que esta revisa (null = la primera cargada del caso) */
  previousId: string | null;
  depth: number;
  instance: string | null;
}

function judgmentRow(db: DB, id: string) {
  return (
    db
      .select({
        documentId: documents.id,
        shortTitle: documents.shortTitle,
        court: judgments.court,
        judgmentNumber: judgments.judgmentNumber,
        decidedAt: judgments.decidedAt,
        iue: judgments.iue,
      })
      .from(judgments)
      .innerJoin(documents, eq(documents.id, judgments.documentId))
      .where(eq(documents.id, id))
      .get() ?? null
  );
}

/** Sentencia que esta revisa, si se cargó el vínculo. */
export function previousInstance(db: DB, documentId: string): string | null {
  return (
    db
      .select({ to: links.toDocumentId })
      .from(links)
      .where(and(eq(links.fromDocumentId, documentId), eq(links.relation, REL)))
      .get()?.to ?? null
  );
}

function nextInstances(db: DB, documentIds: string[]): Array<{ from: string; to: string }> {
  if (!documentIds.length) return [];
  return db
    .select({ from: links.fromDocumentId, to: links.toDocumentId })
    .from(links)
    .where(and(inArray(links.toDocumentId, documentIds), eq(links.relation, REL)))
    .all();
}

/** Instancia por el nombre de la sede. Es orientativo: si no se reconoce, no se dice nada. */
export function instanceOf(court: string): string | null {
  // «Tribunal Apelaciones Penal 1º Tº» y «Jdo.Ldo.» son las formas de la BJN
  const c = court.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[\s.]+/g, " ").trim().toUpperCase();
  if (/^SCJ\b|SUPREMA CORTE/.test(c)) return "Suprema Corte";
  if (/^TAP\b|^TAF\b|^TAC\b|^TAT\b|TRIBUNAL (DE )?APELACIONES/.test(c)) return "Segunda instancia";
  if (/^J[A-Z]{1,4}\b|JUZGADO|\bJDO LDO\b/.test(c)) return "Primera instancia";
  return null;
}

/** Normaliza la IUE para comparar: "2-1111/2023" = "2 - 1111 / 2023". */
export function normalizeIue(iue: string | null | undefined): string | null {
  const v = iue?.replace(/\s+/g, "").toUpperCase();
  return v || null;
}

/**
 * Todo el caso al que pertenece la sentencia: sube hasta la primera instancia cargada y baja por todas las que la
 * revisan. Ordenado como se lee el caso: cada sentencia seguida de las que la revisan.
 */
export function caseHistory(db: DB, documentId: string): CaseNode[] {
  let root = documentId;
  const seen = new Set([root]);
  for (let prev = previousInstance(db, root); prev && !seen.has(prev); prev = previousInstance(db, root)) {
    seen.add(prev);
    root = prev;
  }
  const out: CaseNode[] = [];
  const visit = (id: string, previousId: string | null, depth: number, visited: Set<string>) => {
    if (visited.has(id)) return; // defensa ante datos corruptos: nunca un ciclo infinito
    visited.add(id);
    const row = judgmentRow(db, id);
    if (!row) return;
    out.push({ ...row, previousId, depth, instance: instanceOf(row.court) });
    const children = nextInstances(db, [id])
      .map((l) => judgmentRow(db, l.from))
      .filter((r) => r !== null)
      .sort((a, b) => (a.decidedAt ?? "").localeCompare(b.decidedAt ?? ""));
    for (const c of children) visit(c.documentId, id, depth + 1, visited);
  };
  visit(root, null, 0, new Set());
  return out.length > 1 ? out : [];
}

/** Marca que `documentId` revisa a `previousId`. Reemplaza la anterior que tuviera. */
export function setPreviousInstance(db: DB, documentId: string, previousId: string) {
  if (documentId === previousId) throw new Error("Una sentencia no puede revisarse a sí misma.");
  const current = judgmentRow(db, documentId);
  const previous = judgmentRow(db, previousId);
  if (!current || !previous) throw new Error("Las dos tienen que ser sentencias cargadas.");
  if (current.decidedAt && previous.decidedAt && previous.decidedAt > current.decidedAt) {
    throw new Error(`La instancia anterior (${previous.shortTitle}) tiene fecha posterior a esta sentencia: revisá las fechas.`);
  }
  // ciclo: la nueva anterior no puede estar "debajo" de esta en la cadena
  for (let p: string | null = previousId; p; p = previousInstance(db, p)) {
    if (p === documentId) throw new Error(`${previous.shortTitle} ya figura como instancia posterior de esta sentencia.`);
  }
  db.transaction((tx) => {
    tx.delete(links).where(and(eq(links.fromDocumentId, documentId), eq(links.relation, REL))).run();
    tx.insert(links)
      .values({ fromDocumentId: documentId, fromSectionId: null, toDocumentId: previousId, toSectionId: null, relation: REL, origin: "manual" })
      .run();
  });
}

export function clearPreviousInstance(db: DB, documentId: string) {
  db.delete(links).where(and(eq(links.fromDocumentId, documentId), eq(links.relation, REL))).run();
}

/** Otras sentencias con la misma IUE que todavía no están en la cadena: probablemente el mismo caso. */
export function sameIueCandidates(db: DB, documentId: string, history: CaseNode[]) {
  const self = judgmentRow(db, documentId);
  const iue = normalizeIue(self?.iue);
  if (!self || !iue) return [];
  const inChain = new Set(history.map((n) => n.documentId));
  return db
    .select({ documentId: documents.id, shortTitle: documents.shortTitle, court: judgments.court, decidedAt: judgments.decidedAt, iue: judgments.iue })
    .from(judgments)
    .innerJoin(documents, eq(documents.id, judgments.documentId))
    .all()
    .filter((j) => j.documentId !== documentId && !inChain.has(j.documentId) && normalizeIue(j.iue) === iue)
    .map((j) => ({
      ...j,
      // la de fecha anterior se ofrece como instancia anterior; la posterior, como posterior
      suggestion: (j.decidedAt ?? "") <= (self.decidedAt ?? "") ? ("anterior" as const) : ("posterior" as const),
    }))
    .sort((a, b) => (a.decidedAt ?? "").localeCompare(b.decidedAt ?? ""));
}
