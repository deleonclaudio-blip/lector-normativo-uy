import { readFileSync } from "node:fs";
import path from "node:path";
import { and, eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { openDb } from "@/db/client";
import { migrateDb } from "@/db/migrate";
import { documents, sections } from "@/db/schema";
import { getDocument } from "@/lib/documents";
import { importNorm } from "@/lib/impo/import";
import { decodeImpoJson, parseImpoNorm } from "@/lib/impo/parse";
import { ensureCitationIndex, incomingTextRefs, normCitationSpans } from "@/lib/normCitations";

const fixture = (name: string) => parseImpoNorm(decodeImpoJson(readFileSync(path.join(import.meta.dirname, "fixtures", name))));
const CPP_URL = "https://www.impo.com.uy/bases/codigo-proceso-penal-2017/19293-2014";
const CP_URL = "https://www.impo.com.uy/bases/codigo-penal/9155-1933";

function setup() {
  const db = openDb(":memory:");
  migrateDb(db);
  const cpp = importNorm(db, fixture("cpp-muestra.json"), CPP_URL).documentId;
  const cp = importNorm(db, fixture("cp-muestra.json"), CP_URL).documentId;
  const setText = (documentId: string, number: string, text: string) => {
    db.update(sections).set({ text }).where(and(eq(sections.documentId, documentId), eq(sections.number, number))).run();
    db.update(documents).set({ title: db.select().from(documents).where(eq(documents.id, documentId)).get()!.title }).where(eq(documents.id, documentId)).run(); // toca updated_at
  };
  setText(cpp, "1", "Ver el artículo 2, el artículo siguiente, el artículo 310 del Código Penal, el artículo 5 del Estatuto de Roma y la Ley N° 19.580.");
  setText(cp, "2", "Conforme al artículo anterior y a los artículos 266 y 999 de la Ley N° 19.293.");
  return { db, cpp, cp };
}

describe("citas en el texto de las normas", () => {
  it("enlaces dentro del artículo", () => {
    const { db, cpp, cp } = setup();
    const doc = getDocument(db, cpp)!;
    const art1 = doc.sections.find((s) => s.number === "1")!;
    const spans = normCitationSpans(db, cpp, doc.sections).get(art1.id)!;
    expect(spans.map((s) => [art1.text!.slice(s.start, s.end), s.href, s.title])).toEqual([
      ["artículo 2", "#art-2", "Ir a art. 2"],
      ["artículo siguiente", "#art-2", "Ir a art. 2"],
      ["artículo 310 del Código Penal", `/doc/${cp}#art-310`, "Ir a CP, art. 310"],
      ["artículo 5 del Estatuto de Roma", null, "Estatuto de Roma: no está cargada"],
      ["Ley N° 19.580", null, "Ley 19.580: no está cargada"],
    ]);
    // una ley citada por número que es un código cargado; un enlace por artículo de la lista,
    // y el que no está en la base lleva a la norma
    const cpDoc = getDocument(db, cp)!;
    const cp2 = cpDoc.sections.find((s) => s.number === "2")!;
    expect(normCitationSpans(db, cp, cpDoc.sections).get(cp2.id)!.map((s) => [cp2.text!.slice(s.start, s.end), s.href, s.title])).toEqual([
      ["artículo anterior", "#art-1", "Ir a art. 1"],
      ["artículos 266", `/doc/${cpp}#art-266`, "Ir a CPP, art. 266"],
      ["999 de la Ley N° 19.293", `/doc/${cpp}`, "Ir a CPP, art. 999 (no está en la base)"],
    ]);
  });

  it("índice: se arma solo, se rehace al cambiar la norma y alimenta «citado en el texto de»", () => {
    const { db, cpp, cp } = setup();
    expect(ensureCitationIndex(db)).toBe(2);
    expect(ensureCitationIndex(db)).toBe(0);
    const toCp = incomingTextRefs(db, cp);
    expect(toCp.get("art:310")!.map((r) => [r.shortTitle, r.sectionNumber])).toEqual([["CPP", "1"]]);
    expect(toCp.get("art:1")!.map((r) => [r.shortTitle, r.sectionNumber])).toEqual([["CP", "2"]]); // «el artículo anterior»
    const toCpp = incomingTextRefs(db, cpp);
    expect(toCpp.get("art:2")!.map((r) => r.sectionNumber)).toEqual(["1"]); // propia
    expect(toCpp.get("art:266")!.map((r) => [r.shortTitle, r.sectionNumber])).toEqual([["CP", "2"]]); // por número de ley

    // reimportar el CP (aquí: borrarlo y volver a cargarlo) no exige reindexar el CPP: la cita se guarda sin resolver
    db.delete(documents).where(eq(documents.id, cp)).run();
    const cp2 = importNorm(db, fixture("cp-muestra.json"), CP_URL).documentId;
    expect(ensureCitationIndex(db)).toBe(1);
    expect(incomingTextRefs(db, cp2).get("art:310")!.map((r) => r.shortTitle)).toEqual(["CPP"]);
  });
  it("«Código del Proceso Penal» en un texto anterior a la Ley 19.293 es el CPP de 1980", () => {
    const { db, cp } = setup();
    const set = (number: string, fields: { text: string; sourceNotes?: string | null }) =>
      db.update(sections).set(fields).where(and(eq(sections.documentId, cp), eq(sections.number, number))).run();
    // el CP es de 1933: el CPP de 2017 no existía
    set("1", { text: "Según el artículo 266 del Código del Proceso Penal.", sourceNotes: null });
    // el mismo texto con redacción de la LUC habla del CPP de 2017
    set("2", { text: "Según el artículo 266 del Código del Proceso Penal.", sourceNotes: "Redacción dada por: Ley Nº 19.889 de 09/07/2020 artículo 1." });
    const doc = getDocument(db, cp)!;
    const spans = normCitationSpans(db, cp, doc.sections);
    const of = (n: string) => spans.get(doc.sections.find((s) => s.number === n)!.id)!.map((s) => [s.href, s.title]);
    expect(of("1")).toEqual([[null, "CPP 1980: no está cargada"]]);
    expect(of("2")[0][1]).toBe("Ir a CPP, art. 266");
    ensureCitationIndex(db);
    const targets = db.$client.prepare("select target from text_citations where from_document_id = ? and article = '266' order by target").all(cp);
    expect(targets).toEqual([{ target: "c:CPP" }, { target: "c:CPP 1980" }]);
  });
});
