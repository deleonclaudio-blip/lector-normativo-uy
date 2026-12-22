import { describe, expect, it } from "vitest";
import { openDb } from "@/db/client";
import { migrateDb } from "@/db/migrate";
import { saveJudgment, searchJudgments } from "@/lib/judgments";
import { topicFacets, topicsOf } from "@/lib/judgmentTopics";

describe("temas de las sentencias", () => {
  it("toma los dos últimos tramos de cada voz, sin la frase ni repetidos", () => {
    expect(
      topicsOf("DERECHO PENAL → DE LAS PENAS → MONTO: REDUCCIÓN\nDERECHO PENAL →  DE LAS PENAS → MONTO\nDERECHO PENAL\nSin flecha"),
    ).toEqual(["DE LAS PENAS → MONTO"]);
    expect(topicsOf(null)).toEqual([]);
  });

  it("cuenta las voces y se actualiza al cambiar los resúmenes; el filtro de la lista combina tema y tipo", () => {
    const db = openDb(":memory:");
    migrateDb(db);
    const s = (n: number, summary: string, judgmentType = "definitiva") =>
      saveJudgment(db, { court: "SCJ", judgmentNumber: `${n}/2024`, decidedAt: "2024-01-01", text: `T ${n}`, summary, judgmentType });
    s(1, "A → B → PRISIÓN PREVENTIVA");
    s(2, "A → B → PRISIÓN PREVENTIVA\nX → HURTO", "interlocutoria");
    expect(topicFacets(db)).toEqual([
      { topic: "B → PRISIÓN PREVENTIVA", n: 2 },
      { topic: "X → HURTO", n: 1 },
    ]);
    s(3, "X → HURTO");
    s(4, "A → B → PRISION PREVENTIVA"); // sin tilde: la misma voz
    expect(topicFacets(db).find((t) => t.topic === "X → HURTO")?.n).toBe(2);
    expect(topicFacets(db)[0]).toEqual({ topic: "B → PRISIÓN PREVENTIVA", n: 3 });
    expect(searchJudgments(db, { topic: "prision preventiva" }).total).toBe(3);
    expect(searchJudgments(db, { topic: "prision preventiva", type: "interlocutoria" }).total).toBe(1);
    expect(searchJudgments(db, { topic: "50%_" }).total).toBe(0);
  });
});
