// Sentencias cuya fecha registrada no coincide con la del encabezado del texto (pasó con importaciones
// de la Base de Jurisprudencia Nacional), y su corrección por tandas que se pueden deshacer.
import { and, desc, eq, isNull, sql } from "drizzle-orm";
import type { DB } from "@/db/client";
import { documents, judgmentDateFixes, judgments } from "@/db/schema";
import { headerDate, judgmentTypeFromText } from "./judgmentText";

export interface DateMismatch {
  documentId: string;
  court: string;
  judgmentNumber: string | null;
  registered: string;
  header: string;
  context: string;
  /** caso claro: se puede corregir sin leer (ver reasons) */
  clear: boolean;
  /** por qué no es un caso claro */
  reasons: string[];
}

const days = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 86400000);

function classify(header: { iso: string; placed: boolean }, registered: string, judgmentNumber: string | null): string[] {
  const r: string[] = [];
  if (!header.placed) r.push("la fecha del texto no sigue a la ciudad («Montevideo, …»)");
  const d = days(header.iso, registered);
  if (d < 0) r.push("la fecha del texto es posterior a la registrada");
  if (Math.abs(d) > 120) r.push(`difieren ${Math.abs(d)} días`);
  const year = judgmentNumber?.match(/\/(\d{4})$/)?.[1];
  if (year && year !== header.iso.slice(0, 4)) r.push(`el número dice ${year} y la fecha del texto ${header.iso.slice(0, 4)}`);
  if (header.iso > new Date().toISOString().slice(0, 10)) r.push("la fecha del texto es futura");
  return r;
}

/** Todas las sentencias con fecha a verificar, casos claros primero (sin el pedazo de texto: ver withContext). */
export function findDateMismatches(db: DB): DateMismatch[] {
  const rows = db.$client
    .prepare(
      `select document_id as id, court, judgment_number as num, decided_at as fecha, header_date as cabecera, header_placed as ciudad
       from judgments where header_date <> '' and decided_at is not null and header_date <> decided_at`,
    )
    .all() as { id: string; court: string; num: string | null; fecha: string; cabecera: string; ciudad: number | null }[];
  return rows
    .map((r) => {
      const reasons = classify({ iso: r.cabecera, placed: Boolean(r.ciudad) }, r.fecha, r.num);
      return { documentId: r.id, court: r.court, judgmentNumber: r.num, registered: r.fecha, header: r.cabecera, context: "", clear: !reasons.length, reasons };
    })
    .sort((a, b) => Number(b.clear) - Number(a.clear) || b.registered.localeCompare(a.registered));
}

/** Agrega el pedazo de texto donde está la fecha (solo para las que se muestran). */
export function withContext(db: DB, rows: DateMismatch[]): DateMismatch[] {
  const q = db.$client.prepare(`select substr(text, 1, 2000) as t from sections where document_id = ? and key = 'sentencia'`);
  return rows.map((m) => {
    const t = (q.get(m.documentId) as { t: string } | undefined)?.t;
    return { ...m, context: (t && headerDate(t)?.context) || "" };
  });
}

/** Cuántas sentencias faltan para tener calculada la fecha del encabezado. */
export function pendingHeaderDates(db: DB): number {
  return (db.$client.prepare(`select count(*) as n from judgments where header_date is null`).get() as { n: number }).n;
}

/** Calcula la fecha del encabezado de hasta `limit` sentencias que no la tienen. Devuelve cuántas hizo. */
export function backfillHeaderDates(db: DB, limit = 200): number {
  const rows = db.$client
    .prepare(
      `select j.document_id as id, (select substr(s.text, 1, 2000) from sections s where s.document_id = j.document_id and s.key = 'sentencia') as t
       from judgments j where j.header_date is null limit ?`,
    )
    .all(limit) as { id: string; t: string | null }[];
  // el tipo solo se completa si falta: nunca pisa el que se eligió a mano
  const upd = db.$client.prepare(
    `update judgments set header_date = ?, header_placed = ?, judgment_type = coalesce(judgment_type, ?) where document_id = ?`,
  );
  db.$client.transaction(() => {
    for (const r of rows) {
      const h = r.t ? headerDate(r.t) : null;
      upd.run(h?.iso ?? "", h?.placed ? 1 : 0, r.t ? judgmentTypeFromText(r.t) : null, r.id);
    }
  })();
  return rows.length;
}

/** En el servidor: completa en segundo plano, de a tandas cortas para no frenar las páginas. */
export function startHeaderDateBackfill(db: DB) {
  const tick = () => {
    try {
      if (backfillHeaderDates(db, 200) > 0) setTimeout(tick, 100);
    } catch (e) {
      console.error("No pude calcular las fechas de encabezado:", e);
    }
  };
  setTimeout(tick, 2000);
}

/**
 * Pasa a la fecha del encabezado las sentencias elegidas. La fecha nueva se vuelve a calcular acá
 * (no se confía en lo que manda el formulario) y se guarda la anterior para poder deshacer.
 */
export function applyDateFixes(db: DB, ids: string[]): { batchId: string; fixed: number } {
  const wanted = new Set(ids);
  const batchId = crypto.randomUUID();
  let fixed = 0;
  db.transaction((tx) => {
    for (const m of findDateMismatches(db)) {
      if (!wanted.has(m.documentId)) continue;
      const r = tx.update(judgments).set({ decidedAt: m.header }).where(and(eq(judgments.documentId, m.documentId), eq(judgments.decidedAt, m.registered))).run();
      if (!r.changes) continue;
      // la ficha del documento repite la fecha (año y fecha, para filtrar y ordenar como las normas)
      tx.update(documents).set({ promulgatedAt: m.header, year: Number(m.header.slice(0, 4)) }).where(eq(documents.id, m.documentId)).run();
      tx.insert(judgmentDateFixes).values({ batchId, documentId: m.documentId, oldDate: m.registered, newDate: m.header }).run();
      fixed++;
    }
  });
  return { batchId, fixed };
}

/** La última tanda sin deshacer. */
export function lastDateFixBatch(db: DB): { batchId: string; count: number; fixedAt: Date } | null {
  const r = db
    .select({ batchId: judgmentDateFixes.batchId, count: sql<number>`count(*)`, fixedAt: sql<number>`max(${judgmentDateFixes.fixedAt})` })
    .from(judgmentDateFixes)
    .where(isNull(judgmentDateFixes.undoneAt))
    .groupBy(judgmentDateFixes.batchId)
    .orderBy(desc(sql`max(${judgmentDateFixes.fixedAt})`))
    .limit(1)
    .get();
  return r ? { batchId: r.batchId, count: r.count, fixedAt: new Date(r.fixedAt) } : null;
}

/** Vuelve a la fecha anterior las sentencias de una tanda (solo las que nadie cambió después). */
export function undoDateFixes(db: DB, batchId: string): number {
  let undone = 0;
  db.transaction((tx) => {
    const rows = tx.select().from(judgmentDateFixes).where(and(eq(judgmentDateFixes.batchId, batchId), isNull(judgmentDateFixes.undoneAt))).all();
    for (const f of rows) {
      const r = tx.update(judgments).set({ decidedAt: f.oldDate }).where(and(eq(judgments.documentId, f.documentId), eq(judgments.decidedAt, f.newDate))).run();
      undone += r.changes;
      if (r.changes && f.oldDate)
        tx.update(documents).set({ promulgatedAt: f.oldDate, year: Number(f.oldDate.slice(0, 4)) }).where(eq(documents.id, f.documentId)).run();
      tx.update(judgmentDateFixes).set({ undoneAt: new Date() }).where(eq(judgmentDateFixes.id, f.id)).run();
    }
  });
  return undone;
}
