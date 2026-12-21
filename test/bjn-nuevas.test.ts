import { describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { openDb } from "@/db/client";
import { migrateDb } from "@/db/migrate";
import { documents, judgments } from "@/db/schema";
import { saveJudgment } from "@/lib/judgments";
import { BjnRateLimit, bjnDate, bjnToJudgment, type BjnHit, type BjnSearch } from "@/lib/bjn";
import { runBjnNew, startBjnNew } from "@/lib/bjnNew";
import { startBjnBackfill } from "@/lib/bjnBackfill";

const hit = (id: number, numero = `${id}/2026`, extra: Record<string, unknown> = {}): BjnHit => ({
  _id: String(id),
  _source: {
    numero,
    fecha: "1758078000000",
    tipo: "INTERLOCUTORIA",
    ficha: "585-269/2025",
    sede: "Tribunal Apelaciones Penal 2º Tº",
    materias: ["DERECHO PENAL"],
    firmantes: ["Dr. A", "Dra. B"],
    tematizaciones: [{ ruta: "DERECHO PENAL → HURTO", abstract: "" }],
    textoSensible: `<p>Sentencia Nº ${numero.split("/")[0]}</p>\n<p>Montevideo, 10 de setiembre de 2025.</p>\n<p>VISTOS: Para sentencia interlocutoria.</p>`,
    ...extra,
  },
});

const opts = { delayMs: 0, sleep: async () => {} };

describe("sentencias nuevas de la BJN", () => {
  it("convierte un resultado de la BJN, con la fecha de Montevideo", () => {
    expect(bjnDate("1758078000000")).toBe("2025-09-17");
    expect(bjnDate("2025-09-17T00:00:00")).toBe("2025-09-17");
    const j = bjnToJudgment(hit(106554, "473/2025"))!;
    expect(j).toMatchObject({
      court: "Tribunal Apelaciones Penal 2º Tº",
      judgmentNumber: "473/2025",
      decidedAt: "2025-09-17",
      iue: "585-269/2025",
      judges: "Dr. A; Dra. B",
      sourceUrl: "https://bjn.poderjudicial.gub.uy/?sentencia=106554",
      judgmentType: "interlocutoria",
      summary: "DERECHO PENAL → HURTO",
    });
    expect(bjnToJudgment(hit(1, "1/2026", { textoSensible: "" }))).toBeNull();
  });

  it("guarda solo las que faltan y no duplica las cargadas por otra vía", async () => {
    const db = openDb(":memory:");
    migrateDb(db);
    saveJudgment(db, { court: "TAP 2", judgmentNumber: "1/2026", decidedAt: "2025-09-17", text: "x", sourceUrl: "https://bjn.poderjudicial.gub.uy/?sentencia=1" });
    // la misma sentencia cargada a mano, con la sede abreviada y sin enlace
    saveJudgment(db, { court: "TAP 2º", judgmentNumber: "2/2025", decidedAt: "2025-09-17", text: "y" });
    const search: BjnSearch = async (materia, page) =>
      materia === "DERECHO PENAL" && page === 1
        ? { hits: [hit(1), hit(2, "2/2025"), hit(3), hit(4, "4/2026", { sede: "" })], total: 4 }
        : { hits: [], total: 0 };
    const st = await runBjnNew(db, { ...opts, search, size: 50 });
    expect(st).toMatchObject({ saved: 1, known: 2, incomplete: 1, failed: 0 });
    expect(st.error).toBeUndefined();
    const doc = db.select().from(documents).where(eq(documents.sourceUrl, "https://bjn.poderjudicial.gub.uy/?sentencia=3")).get()!;
    const j = db.select().from(judgments).where(eq(judgments.documentId, doc.id)).get()!;
    expect(j).toMatchObject({ judgmentType: "interlocutoria", summary: "DERECHO PENAL → HURTO", decidedAt: "2025-09-17", cpp: "2017" });
    expect(j.bjnCheckedAt).toBeTruthy();
    expect(j.headerDate).toBe("2025-09-10"); // aparecerá en «revisar y corregir»
  });

  it("la búsqueda normal para tras 3 páginas sin novedades; el recorrido completo sigue", async () => {
    const db = openDb(":memory:");
    migrateDb(db);
    for (let i = 1; i <= 4; i++)
      saveJudgment(db, { court: "TAP 2", judgmentNumber: `${i}/2026`, decidedAt: "2025-09-17", text: "x", sourceUrl: `https://bjn.poderjudicial.gub.uy/?sentencia=${i}` });
    const pedidos: string[] = [];
    // páginas 1 a 4 ya cargadas; la 5 trae una nueva
    const search: BjnSearch = async (materia, page) => {
      pedidos.push(`${materia}:${page}`);
      return materia === "DERECHO PENAL" ? { hits: [hit(page)], total: 5 } : { hits: [], total: 0 };
    };
    const normal = await runBjnNew(db, { ...opts, search, size: 1 });
    expect(normal.saved).toBe(0);
    expect(pedidos.filter((p) => p.startsWith("DERECHO PENAL:"))).toEqual(["DERECHO PENAL:1", "DERECHO PENAL:2", "DERECHO PENAL:3"]);
    const completo = await runBjnNew(db, { ...opts, search, size: 1, full: true });
    expect(completo.saved).toBe(1);
  });

  it("si la BJN pide captcha se detiene sin perder lo guardado", async () => {
    const db = openDb(":memory:");
    migrateDb(db);
    const search: BjnSearch = async (_m, page) => {
      if (page === 2) throw new BjnRateLimit(true);
      return { hits: [hit(page)], total: 3 };
    };
    const st = await runBjnNew(db, { ...opts, search, size: 1 });
    expect(st.error).toMatch(/robot/);
    expect(st.saved).toBe(1);
    expect(st.running).toBe(false);
  });

  it("nunca corre a la vez que la carga de tipo y resumen", () => {
    const db = openDb(":memory:");
    migrateDb(db);
    const g = globalThis as unknown as { __bjnBackfill?: { running: boolean }; __bjnNew?: { running: boolean } };
    const antes = { b: g.__bjnBackfill, n: g.__bjnNew };
    g.__bjnBackfill = { running: true };
    expect(startBjnNew(db)).toBe(false);
    g.__bjnBackfill = undefined;
    g.__bjnNew = { running: true };
    expect(startBjnBackfill(db)).toBe(false);
    g.__bjnBackfill = antes.b;
    g.__bjnNew = antes.n;
  });
});
