import { describe, expect, it } from "vitest";
import { openDb } from "@/db/client";
import { migrateDb } from "@/db/migrate";
import { runBjnBackfill } from "@/lib/bjnBackfill";
import { backfillHeaderDates } from "@/lib/dateFixes";
import { getJudgment, saveJudgment } from "@/lib/judgments";
import { handleRpc } from "@/lib/mcp";

const nueva = () => {
  const db = openDb(":memory:");
  migrateDb(db);
  return db;
};
const base = { court: "TAP 1º", judgmentNumber: "1/2025", decidedAt: "2025-01-02" };
const tipo = (db: ReturnType<typeof nueva>, id: string) => {
  const j = getJudgment(db, id)!;
  return [j.judgmentType, j.judgmentTypeAuto];
};

describe("tipo de sentencia", () => {
  it.each([
    ["los dos coinciden", "1/2025", "VISTOS para sentencia definitiva estos autos", "definitiva", true],
    ["solo uno lo reconoce", "1/2025", "VISTOS para interlocutoria de segunda instancia", "interlocutoria", true],
    ["se contradicen", "i1/2025", "VISTOS para sentencia definitiva estos autos", null, false],
    ["ninguno", "1/2025", "Texto sin más datos", null, false],
  ])("sin dato de la BJN, %s", (_, judgmentNumber, text, esperado, auto) => {
    const db = nueva();
    expect(tipo(db, saveJudgment(db, { ...base, judgmentNumber, text }))).toEqual([esperado, auto]);
  });

  it("el dato que viene manda sobre lo que dice el texto y no lleva marca", () => {
    const db = nueva();
    expect(tipo(db, saveJudgment(db, { ...base, text: "VISTOS para sentencia definitiva", judgmentType: "interlocutoria" }))).toEqual(["interlocutoria", false]);
  });

  it("las ya guardadas no cambian al editar otro dato ni al completar la fecha del encabezado", () => {
    const db = nueva();
    const text = "VISTOS para interlocutoria de segunda instancia";
    const id = saveJudgment(db, { ...base, text });
    db.$client.exec("update judgments set judgment_type = null, judgment_type_auto = null, header_date = null"); // como las de antes
    backfillHeaderDates(db);
    expect(tipo(db, id)).toEqual([null, null]);
    saveJudgment(db, { ...base, text, documentId: id, matter: "Penal", judgmentType: "" });
    expect(tipo(db, id)).toEqual([null, null]);
    saveJudgment(db, { ...base, text, documentId: id, judgmentType: "definitiva" }); // elegido a mano
    expect(tipo(db, id)).toEqual(["definitiva", false]);
  });

  it("la BJN corrige lo detectado, pero no lo guardado antes ni lo elegido a mano", async () => {
    for (const [auto, esperado] of [[1, ["definitiva", false]], [null, ["interlocutoria", null]], [0, ["interlocutoria", false]]] as const) {
      const db = nueva();
      const id = saveJudgment(db, { ...base, text: "VISTOS para interlocutoria", sourceUrl: "https://bjn.poderjudicial.gub.uy/?sentencia=abc" });
      db.$client.prepare("update judgments set judgment_type_auto = ?").run(auto);
      await runBjnBackfill(db, { delayMs: 0, sleep: async () => {}, retryMs: [], progressFile: null, directBelow: 0, search: (async () => ({ total: 1, hits: [{ _id: "abc", _source: { tipo: "DEFINITIVA" } }] })) as never });
      expect(tipo(db, id)).toEqual(esperado);
    }
  });

  it("el conector dice cuándo se detectó y cuándo no se sabe", () => {
    const db = nueva();
    const leer = (id: string) => JSON.stringify(handleRpc(db, { jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "leer_sentencia", arguments: { id } } }));
    expect(leer(saveJudgment(db, { ...base, text: "VISTOS para interlocutoria" }))).toContain("interlocutoria (detectada automáticamente)");
    expect(leer(saveJudgment(db, { ...base, judgmentNumber: "2/2025", text: "Texto" }))).toContain("Tipo: sin determinar");
  });
});
