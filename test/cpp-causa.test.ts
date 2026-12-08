import { describe, expect, it } from "vitest";
import { openDb } from "@/db/client";
import { migrateDb } from "@/db/migrate";
import { citationProposals, detectCitations } from "@/lib/citations";
import { guessCpp } from "@/lib/judgmentText";
import { getJudgment, saveJudgment, validateJudgment } from "@/lib/judgments";

const label = (text: string, cpp1980 = false) =>
  detectCitations(text, { cpp1980 }).map((d) => `${d.target.kind === "code" ? d.target.alias : d.target.kind === "law" ? `ley ${d.target.number}` : "propia"}:${d.articles.join(",")}`);

describe("qué CPP rige la causa: sugerencia", () => {
  it("IUE anterior a 2017 y vocabulario del proceso viejo: CPP de 1980", () => {
    expect(guessCpp("Se dispuso el procesamiento con prisión del imputado. Concluido el sumario…", "2-12345/2015")).toEqual({
      cpp: "1980",
      why: "IUE de 2015, «auto de procesamiento», «sumario»",
    });
  });

  it("formalización e IUE posterior: CPP de 2017", () => {
    expect(guessCpp("En audiencia de formalización la Fiscalía solicitó…", "2-555/2019")).toEqual({ cpp: "2017", why: "IUE de 2019, «formalización»" });
    expect(guessCpp("Conforme al art. 272 de la Ley N° 19.293…")).toEqual({ cpp: "2017", why: "cita el CPP de 2017" });
  });

  it("sin pistas o con pistas contradictorias no sugiere nada", () => {
    expect(guessCpp("Texto sin datos procesales.", "2-1/2017")).toBeNull(); // 2017: pudo empezar antes o después de noviembre
    expect(guessCpp("auto de procesamiento… luego la formalización…")).toBeNull();
    expect(guessCpp("Texto", undefined)).toBeNull();
  });
});

describe("qué CPP rige la causa: citas", () => {
  it("en una causa del CPP de 1980, «CPP» a secas es ese; «nuevo CPP» y la Ley 19.293 siguen siendo el de 2017", () => {
    const text = "Art. 136 del CPP y art. 140 del mismo cuerpo. Ver el art. 272 del nuevo CPP y el art. 5 de la Ley N° 19.293.";
    expect(label(text)).toEqual(["CPP:136", "CPP:140", "CPP:272", "ley 19293:5"]);
    expect(label(text, true)).toEqual(["CPP 1980:136", "CPP 1980:140", "CPP:272", "ley 19293:5"]);
  });

  it("se guarda con la sentencia y decide las citas propuestas", () => {
    const db = openDb(":memory:");
    migrateDb(db);
    const base = { court: "TAP 1º", judgmentNumber: "10/2019", decidedAt: "2019-03-01", text: "Conforme al art. 136 del CPP." };
    expect(validateJudgment({ ...base, cpp: "1990" })).toMatch(/2017 o el de 1980/);
    const id = saveJudgment(db, { ...base, cpp: "1980" });
    expect(getJudgment(db, id)!.cpp).toBe("1980");
    expect(citationProposals(db, id, base.text).proposals.map((p) => [p.label, p.status])).toEqual([["CPP 1980, art. 136", "no_cargada"]]);
    // cambiarlo a «sin indicar» vuelve al de 2017
    saveJudgment(db, { ...base, documentId: id, cpp: "" });
    expect(getJudgment(db, id)!.cpp).toBeNull();
    expect(citationProposals(db, id, base.text).proposals[0].label).toBe("CPP, art. 136");
  });
});
