import { describe, expect, it } from "vitest";
import { openDb } from "@/db/client";
import { migrateDb } from "@/db/migrate";
import { runBjnBackfill } from "@/lib/bjnBackfill";
import { runBjnNew } from "@/lib/bjnNew";
import { aplicarCedulas, planCedulas } from "@/lib/cedulasBase";
import { saveJudgment } from "@/lib/judgments";
import { handleRpc } from "@/lib/mcp";

// Todas las vías que guardan o muestran sentencias, con un número inventado.
const CEDULA = "9.876.543-8";
const nueva = () => {
  const db = openDb(":memory:");
  migrateDb(db);
  return db;
};
const sinCedulas = (db: ReturnType<typeof nueva>) => {
  const textos = db.$client.prepare("select text from sections union all select summary from judgments").pluck().all().join("\n");
  expect(textos).toContain("[cédula]");
  expect(textos).not.toContain(CEDULA);
};
const ficha = (extra: object = {}) => ({
  _id: "abc",
  _source: {
    sede: "Juzgado Letrado Penal de 1º Tº", numero: "12/2025", fecha: "2025-03-04", iue: "2-3/2024", materia: "DERECHO PENAL",
    textoSensible: `<p>VISTOS: AA, C.I. ${CEDULA}, imputado.</p>`, tematizaciones: [{ ruta: "PENA", abstract: `Se condena a AA, C.I. ${CEDULA}.` }], ...extra,
  },
});
const opciones = { delayMs: 0, sleep: async () => {}, retryMs: [] };

describe("las cédulas no se guardan ni se muestran por ninguna vía", () => {
  it("carga común: texto y resumen", () => {
    const db = nueva();
    const id = saveJudgment(db, { court: "TAP 1º", judgmentNumber: "1/2025", decidedAt: "2025-01-02", text: `AA, C.I. ${CEDULA}, apela.`, summary: `Apela AA (${CEDULA}).` });
    sinCedulas(db);
    // el conector lee la misma base, ya enmascarada
    for (const [name, args] of [["leer_sentencia", { id }], ["buscar_sentencias", { consulta: "apela" }]] as const) {
      const r = JSON.stringify(handleRpc(db, { jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: args } }));
      expect(r).toContain("apela");
      expect(r).not.toContain(CEDULA);
    }
  });

  it("búsqueda semanal en la BJN y carga posterior del resumen", async () => {
    const db = nueva();
    const search = async () => ({ total: 1, hits: [ficha()] });
    const r = await runBjnNew(db, { ...opciones, search: search as never });
    expect(r.error).toBeUndefined();
    expect(r.saved).toBe(1);
    sinCedulas(db);
    db.$client.exec("update judgments set summary = null, bjn_checked_at = null");
    const b = await runBjnBackfill(db, { ...opciones, search: search as never, progressFile: null, directBelow: 0 });
    expect(b.summaries).toBe(1);
    sinCedulas(db);
  });

  it("los resúmenes guardados antes también se corrigen", () => {
    const db = nueva();
    saveJudgment(db, { court: "TAP 1º", judgmentNumber: "1/2025", decidedAt: "2025-01-02", text: "Texto.", summary: "x" });
    db.$client.prepare("update judgments set summary = ?").run(`AA, C.I. ${CEDULA}`);
    expect(planCedulas(db.$client).cambios).toHaveLength(1);
    aplicarCedulas(db.$client);
    sinCedulas(db);
  });
});
