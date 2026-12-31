import { describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { openDb } from "@/db/client";
import { migrateDb } from "@/db/migrate";
import { documents, judgments } from "@/db/schema";
import { saveJudgment } from "@/lib/judgments";
import { applyDateFixes, backfillHeaderDates, findDateMismatches, lastDateFixBatch, pendingHeaderDates, undoDateFixes, withContext } from "@/lib/dateFixes";
import { searchJudgments } from "@/lib/judgments";

function base() {
  const db = openDb(":memory:");
  migrateDb(db);
  const s = (num: string, decidedAt: string, text: string) => saveJudgment(db, { court: "TAP 2°", judgmentNumber: num, decidedAt, text });
  return {
    db,
    // caso claro: la fecha sigue a la ciudad, una semana antes de la registrada, mismo año del número
    claro: s("473/2025", "2025-09-17", "Sentencia Nº 473/2025\n\nMontevideo, 10 de setiembre de 2025.\n\nVISTOS: ..."),
    // bien: coincide
    bien: s("474/2025", "2025-09-10", "Sentencia Nº 474\n\nMontevideo, 10 de setiembre de 2025.\n\nVISTOS: ..."),
    // dudoso: la fecha no sigue a la ciudad (puede ser una fecha citada)
    dudoso: s("475/2025", "2025-09-17", "Sentencia Nº 475\n\nVISTOS: el hecho del 3 de marzo de 2024 ..."),
    // dudoso: el texto es posterior a la registrada
    posterior: s("476/2025", "2025-09-01", "Sentencia Nº 476\n\nMontevideo, 20 de setiembre de 2025.\n\nVISTOS: ..."),
  };
}

const fecha = (db: ReturnType<typeof base>["db"], id: string) => ({
  j: db.select({ d: judgments.decidedAt }).from(judgments).where(eq(judgments.documentId, id)).get()!.d,
  doc: db.select({ d: documents.promulgatedAt, y: documents.year }).from(documents).where(eq(documents.id, id)).get()!,
});

describe("corrección de fechas de sentencias", () => {
  it("encuentra las que no coinciden y separa los casos claros", () => {
    const { db, claro, bien, dudoso, posterior } = base();
    const m = findDateMismatches(db);
    const ids = m.map((x) => x.documentId);
    expect(ids).not.toContain(bien);
    expect(ids).toEqual(expect.arrayContaining([claro, dudoso, posterior]));
    expect(m[0]).toMatchObject({ documentId: claro, clear: true, header: "2025-09-10", registered: "2025-09-17" });
    expect(withContext(db, [m[0]])[0].context).toContain("Montevideo, 10 de setiembre de 2025");
    expect(m.find((x) => x.documentId === dudoso)!.reasons.join()).toMatch(/no sigue a la ciudad/);
    expect(m.find((x) => x.documentId === posterior)!.reasons.join()).toMatch(/posterior/);
  });

  it("corrige solo las elegidas, también en la ficha del documento, y se puede deshacer", () => {
    const { db, claro, dudoso } = base();
    const { fixed, batchId } = applyDateFixes(db, [claro]);
    expect(fixed).toBe(1);
    expect(fecha(db, claro)).toEqual({ j: "2025-09-10", doc: { d: "2025-09-10", y: 2025 } });
    expect(fecha(db, dudoso).j).toBe("2025-09-17");
    expect(findDateMismatches(db).map((x) => x.documentId)).not.toContain(claro);
    expect(lastDateFixBatch(db)).toMatchObject({ batchId, count: 1 });

    expect(undoDateFixes(db, batchId)).toBe(1);
    expect(fecha(db, claro)).toEqual({ j: "2025-09-17", doc: { d: "2025-09-17", y: 2025 } });
    expect(lastDateFixBatch(db)).toBeNull();
    expect(undoDateFixes(db, batchId)).toBe(0); // dos veces no hace nada
  });

  it("no confía en ids que no están a verificar", () => {
    const { db, bien } = base();
    expect(applyDateFixes(db, [bien, "inventado"]).fixed).toBe(0);
    expect(fecha(db, bien).j).toBe("2025-09-10");
  });

  it("deshacer no pisa una fecha que se cambió después a mano", () => {
    const { db, claro } = base();
    const { batchId } = applyDateFixes(db, [claro]);
    db.update(judgments).set({ decidedAt: "2025-09-11" }).where(eq(judgments.documentId, claro)).run();
    expect(undoDateFixes(db, batchId)).toBe(0);
    expect(fecha(db, claro).j).toBe("2025-09-11");
  });

  it("las cargadas antes de este cambio se completan solas, de a tandas", () => {
    const { db, claro } = base();
    db.$client.exec("update judgments set header_date = null, header_placed = null");
    expect(findDateMismatches(db)).toEqual([]);
    expect(pendingHeaderDates(db)).toBe(4);
    expect(backfillHeaderDates(db, 3)).toBe(3);
    expect(backfillHeaderDates(db, 3)).toBe(1);
    expect(backfillHeaderDates(db, 3)).toBe(0);
    expect(pendingHeaderDates(db)).toBe(0);
    expect(findDateMismatches(db).find((m) => m.documentId === claro)?.clear).toBe(true);
    expect(searchJudgments(db, { dateCheck: true }).total).toBe(3);
  });
});

describe("tipo y resumen de la sentencia", () => {
  it("toma el tipo de la cabecera si no se indica, y guarda el resumen", () => {
    const db = openDb(":memory:");
    migrateDb(db);
    const a = saveJudgment(db, { court: "SCJ", judgmentNumber: "10/2024", decidedAt: "2024-03-01", text: "SENTENCIA INTERLOCUTORIA Nº 10\n\nMontevideo, 1 de marzo de 2024." });
    const b = saveJudgment(db, { court: "SCJ", judgmentNumber: "11/2024", decidedAt: "2024-03-01", text: "Sentencia Nº 11", judgmentType: "definitiva", summary: "  Casación  rechazada.  " });
    const c = saveJudgment(db, { court: "SCJ", judgmentNumber: "12/2024", decidedAt: "2024-03-01", text: "Sentencia Nº 12" });
    const get = (id: string) => db.select({ t: judgments.judgmentType, s: judgments.summary }).from(judgments).where(eq(judgments.documentId, id)).get();
    expect(get(a)).toEqual({ t: "interlocutoria", s: null });
    expect(get(b)).toEqual({ t: "definitiva", s: "Casación rechazada." });
    expect(get(c)).toEqual({ t: null, s: null });
  });
  it("el tipo sale de «Para sentencia…» o de un título, no de la resolución apelada", async () => {
    const { judgmentTypeFromText } = await import("@/lib/judgmentText");
    expect(judgmentTypeFromText("Sentencia Nº 473\n\nMontevideo, 10 de setiembre de 2025.\n\nVISTOS:\n\nPara sentencia interlocutoria de segunda instancia esta causa")).toBe("interlocutoria");
    expect(judgmentTypeFromText("Sentencia Nº 9\n\nVISTOS: el recurso contra la sentencia interlocutoria Nro. 2014/2025 dictada")).toBeNull();
    expect(judgmentTypeFromText("SENTENCIA DEFINITIVA Nº 12\nMontevideo")).toBe("definitiva");
    expect(judgmentTypeFromText("Interlocutoria N° 55/2024\nMontevideo")).toBe("interlocutoria");
    expect(judgmentTypeFromText("Para sentencia definitiva, autos contra la\ndefinitiva Nº 12/2024 del Tribunal")).toBe("definitiva");
  });

  it("las ya cargadas conservan el tipo que tenían, o ninguno, al completar la fecha en segundo plano", () => {
    const db = openDb(":memory:");
    migrateDb(db);
    const texto = "Sentencia Nº 1\n\nMontevideo, 1 de marzo de 2024.\n\nVISTOS: Para sentencia interlocutoria.";
    const a = saveJudgment(db, { court: "SCJ", judgmentNumber: "1/2024", decidedAt: "2024-03-01", text: texto });
    const b = saveJudgment(db, { court: "SCJ", judgmentNumber: "2/2024", decidedAt: "2024-03-01", text: texto, judgmentType: "definitiva" });
    // como quedaron las cargadas antes de esta versión
    db.$client.exec("update judgments set judgment_type = null, header_date = null where document_id = '" + a + "'");
    db.$client.exec("update judgments set header_date = null where document_id = '" + b + "'");
    while (backfillHeaderDates(db, 1) > 0);
    const tipo = (id: string) => db.select({ t: judgments.judgmentType }).from(judgments).where(eq(judgments.documentId, id)).get()?.t;
    expect(tipo(a)).toBeNull();
    expect(tipo(b)).toBe("definitiva");
  });

});
