import { describe, expect, it } from "vitest";
import { openDb } from "@/db/client";
import { migrateDb } from "@/db/migrate";
import { JUDGMENTS_PAGE_SIZE, judgmentFacets, saveJudgment, searchJudgments, suggestJudgments } from "@/lib/judgments";

function setup(n = 120) {
  const db = openDb(":memory:");
  migrateDb(db);
  for (let i = 1; i <= n; i++) {
    saveJudgment(db, {
      court: i % 3 ? "TAP 1º" : "SCJ",
      judgmentNumber: `${i}/20${10 + (i % 5)}`,
      decidedAt: `20${10 + (i % 5)}-0${1 + (i % 9)}-1${i % 10}`,
      iue: `${i}-${i * 7}/2010`,
      matter: i % 2 ? "DERECHO PENAL" : "DERECHO PROCESAL PENAL",
      text: `Texto ${i}`,
    });
  }
  return db;
}

describe("listado de sentencias", () => {
  it("pagina de a 50, de la más reciente a la más antigua, y no se pasa de la última página", () => {
    const db = setup();
    const p1 = searchJudgments(db, {});
    expect(p1).toMatchObject({ total: 120, page: 1, pages: 3 });
    expect(p1.rows).toHaveLength(JUDGMENTS_PAGE_SIZE);
    const dates = p1.rows.map((r) => r.decidedAt!);
    expect([...dates].sort().reverse()).toEqual(dates);
    const last = searchJudgments(db, { page: 99 });
    expect(last).toMatchObject({ page: 3 });
    expect(last.rows).toHaveLength(20);
    const ids = new Set([...p1.rows, ...searchJudgments(db, { page: 2 }).rows, ...last.rows].map((r) => r.documentId));
    expect(ids.size).toBe(120);
  });

  it("filtra por tribunal, año y texto, y los filtros se combinan", () => {
    const db = setup();
    expect(searchJudgments(db, { court: "SCJ" }).total).toBe(40);
    expect(searchJudgments(db, { year: "2012" }).total).toBe(24);
    expect(searchJudgments(db, { court: "SCJ", year: "2012" }).total).toBe(8);
    expect(searchJudgments(db, { q: "procesal" }).total).toBe(60);
    expect(searchJudgments(db, { q: "7-49/2010" }).rows.map((r) => r.iue)).toEqual(["7-49/2010"]);
    // los comodines de LIKE se buscan como texto
    expect(searchJudgments(db, { q: "%" }).total).toBe(0);
    const f = judgmentFacets(db);
    expect(f.courts).toEqual([{ court: "TAP 1º", n: 80 }, { court: "SCJ", n: 40 }]);
    expect(f.years.map((y) => y.year)).toEqual(["2014", "2013", "2012", "2011", "2010"]);
  });

  it("las sugerencias traen pocas, excluyen la propia y respetan la fecha tope", () => {
    const db = setup();
    expect(suggestJudgments(db, "s")).toEqual([]);
    const all = suggestJudgments(db, "Sentencia: TAP");
    expect(all).toHaveLength(20);
    const [first] = suggestJudgments(db, "N° 7/2012");
    expect(first.title).toBe("Sentencia N° 7/2012 – TAP 1º");
    expect(first.label).toContain("IUE 7-49/2010");
    expect(suggestJudgments(db, "7/2012", { exclude: first.documentId }).some((s) => s.documentId === first.documentId)).toBe(false);
    expect(suggestJudgments(db, "TAP", { until: "2010-12-31", limit: 50 }).every((s) => s.label.includes("2010"))).toBe(true);
  });
});
