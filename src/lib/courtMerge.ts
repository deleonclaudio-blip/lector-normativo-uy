import { and, desc, eq, isNull, sql } from "drizzle-orm";
import type { DB } from "@/db/client";
import { courtRenames, documents, judgments } from "@/db/schema";
import { courtKey } from "@/lib/courts";

/**
 * La misma sede figura con varios nombres («Tribunal Apelaciones Penal 1º Tº», «Trib.Apel. Penal 1 T»): se juntan
 * por su clave bajo el nombre más usado. Nunca se juntan claves ambiguas (un tipo de sede sin turno: «tap» solo).
 */

const AMBIGUOUS = new Set(["tap", "tac", "tat", "taf", "jlp", "jlco"]);

export interface CourtGroup {
  key: string;
  /** el nombre que queda: el más usado (a igual uso, el más largo) */
  name: string;
  variants: { court: string; n: number }[];
  /** sentencias que cambian de nombre */
  renamed: number;
}

export interface CourtConflict {
  key: string;
  judgmentNumber: string;
  year: number;
  items: { documentId: string; court: string }[];
}

function courtCounts(db: DB) {
  return db.$client.prepare("select court, count(*) n from judgments group by court").all() as { court: string; n: number }[];
}

function pickName(variants: { court: string; n: number }[]) {
  return [...variants].sort((a, b) => b.n - a.n || b.court.length - a.court.length || a.court.localeCompare(b.court))[0]!.court;
}

/** Qué nombres se juntarían y bajo cuál, y las sentencias que quedarían repetidas (no se tocan: hay que borrar una). */
export function courtGroups(db: DB): { groups: CourtGroup[]; conflicts: CourtConflict[] } {
  const byKey = new Map<string, { court: string; n: number }[]>();
  for (const c of courtCounts(db)) {
    const k = courtKey(c.court);
    if (AMBIGUOUS.has(k)) continue;
    byKey.set(k, [...(byKey.get(k) ?? []), c]);
  }
  const groups: CourtGroup[] = [];
  for (const [key, variants] of byKey) {
    if (variants.length < 2) continue;
    const name = pickName(variants);
    groups.push({
      key,
      name,
      variants: variants.sort((a, b) => b.n - a.n),
      renamed: variants.filter((v) => v.court !== name).reduce((a, v) => a + v.n, 0),
    });
  }
  groups.sort((a, b) => b.renamed - a.renamed || a.name.localeCompare(b.name, "es"));

  // la misma sentencia (número y año) cargada con dos nombres de la misma sede
  const conflicts: CourtConflict[] = [];
  if (groups.length) {
    const names = new Map(groups.flatMap((g) => g.variants.map((v) => [v.court, g.key] as const)));
    const rows = db.$client
      .prepare("select j.document_id id, j.court, j.judgment_number num, d.year from judgments j join documents d on d.id = j.document_id")
      .all() as { id: string; court: string; num: string; year: number }[];
    const seen = new Map<string, CourtConflict>();
    for (const r of rows) {
      const key = names.get(r.court);
      if (!key) continue;
      const k = `${key}|${r.num}|${r.year}`;
      const c = seen.get(k) ?? { key, judgmentNumber: r.num, year: r.year, items: [] };
      c.items.push({ documentId: r.id, court: r.court });
      seen.set(k, c);
    }
    for (const c of seen.values()) if (c.items.length > 1) conflicts.push(c);
  }
  return { groups, conflicts };
}

/** El nombre ya usado para esa sede (el más usado), o el que vino si es una sede nueva o ambigua. */
export function canonicalCourt(db: DB, court: string, exceptDocumentId?: string): string {
  const key = courtKey(court);
  if (AMBIGUOUS.has(key)) return court;
  const rows = (
    exceptDocumentId
      ? db.$client.prepare("select court, count(*) n from judgments where document_id <> ? group by court").all(exceptDocumentId)
      : courtCounts(db)
  ) as { court: string; n: number }[];
  const same = rows.filter((r) => courtKey(r.court) === key);
  return same.length ? pickName(same) : court;
}

function rename(tx: Parameters<Parameters<DB["transaction"]>[0]>[0], documentId: string, num: string, court: string) {
  tx.update(judgments).set({ court }).where(eq(judgments.documentId, documentId)).run();
  tx.update(documents)
    .set({ number: `${court} ${num}`, title: `Sentencia N° ${num} – ${court}`, shortTitle: `${court} ${num}` })
    .where(eq(documents.id, documentId))
    .run();
}

/** Junta los nombres; deja sin tocar las sentencias repetidas. Devuelve la tanda (para deshacer) y cuántas cambió. */
export function applyCourtMerge(db: DB): { batchId: string; renamed: number; skipped: number } {
  const { groups, conflicts } = courtGroups(db);
  const skip = new Set(conflicts.flatMap((c) => c.items.map((i) => i.documentId)));
  const to = new Map(groups.flatMap((g) => g.variants.filter((v) => v.court !== g.name).map((v) => [v.court, g.name] as const)));
  const batchId = crypto.randomUUID();
  let renamed = 0;
  if (!to.size) return { batchId, renamed, skipped: skip.size };
  const rows = db.$client.prepare("select document_id id, court, judgment_number num from judgments").all() as { id: string; court: string; num: string }[];
  db.transaction((tx) => {
    for (const r of rows) {
      const name = to.get(r.court);
      if (!name || skip.has(r.id)) continue;
      rename(tx, r.id, r.num, name);
      tx.insert(courtRenames).values({ batchId, documentId: r.id, oldCourt: r.court, newCourt: name }).run();
      renamed++;
    }
  });
  return { batchId, renamed, skipped: skip.size };
}

export function lastCourtMerge(db: DB): { batchId: string; count: number; at: Date } | null {
  const r = db
    .select({ batchId: courtRenames.batchId, count: sql<number>`count(*)`, at: sql<number>`max(${courtRenames.renamedAt})` })
    .from(courtRenames)
    .where(isNull(courtRenames.undoneAt))
    .groupBy(courtRenames.batchId)
    .orderBy(desc(sql`max(${courtRenames.renamedAt})`))
    .limit(1)
    .get();
  return r ? { batchId: r.batchId, count: r.count, at: new Date(r.at) } : null;
}

/** Devuelve su nombre anterior a las sentencias de una tanda (solo a las que nadie cambió después). */
export function undoCourtMerge(db: DB, batchId: string): number {
  let undone = 0;
  db.transaction((tx) => {
    const rows = tx.select().from(courtRenames).where(and(eq(courtRenames.batchId, batchId), isNull(courtRenames.undoneAt))).all();
    for (const f of rows) {
      const j = tx.select({ court: judgments.court, num: judgments.judgmentNumber }).from(judgments).where(eq(judgments.documentId, f.documentId)).get();
      if (j && j.court === f.newCourt) {
        rename(tx, f.documentId, j.num ?? "", f.oldCourt);
        undone++;
      }
      tx.update(courtRenames).set({ undoneAt: new Date() }).where(eq(courtRenames.id, f.id)).run();
    }
  });
  return undone;
}
