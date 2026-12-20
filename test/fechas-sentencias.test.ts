import { describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { openDb } from "@/db/client";
import { migrateDb } from "@/db/migrate";
import { documents, judgments } from "@/db/schema";
import { saveJudgment } from "@/lib/judgments";
import { applyDateFixes, findDateMismatches, lastDateFixBatch, undoDateFixes } from "@/lib/dateFixes";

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
    expect(m[0].context).toContain("Montevideo, 10 de setiembre de 2025");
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
});
