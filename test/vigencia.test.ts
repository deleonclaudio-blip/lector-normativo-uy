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
import { normCitationSpans } from "@/lib/normCitations";
import { searchArticles } from "@/lib/search";
import { noteLines, vigencia } from "@/lib/vigencia";

describe("vigencia según las notas de IMPO", () => {
  const link = (text: string, href: string) => ({ text, href });

  it("derogado entero: sin texto y «Derogado/s por:»", () => {
    const v = vigencia(null, "Derogado/s por: Ley Nº 19.549 de 25/10/2017 artículo 36.\nTEXTO ORIGINAL: Ley Nº 19.293 de 19/12/2014 artículo 179.", [
      link("36", "/bases/leyes/19549-2017/36"),
      link("179", "/bases/leyes-originales/19293-2014/179"),
    ]);
    expect(v.status).toBe("derogado");
    expect(v.lines.map((l) => [l.text, l.links.map((k) => k.text)])).toEqual([["Derogado/s por: Ley Nº 19.549 de 25/10/2017 artículo 36.", ["36"]]]);
  });

  it("parcial: con texto y un numeral, literal o inciso derogado o suprimido", () => {
    expect(vigencia("140.1 La actividad…", "Numeral 3) derogado/s por: Ley Nº 19.831 de 18/09/2019 artículo 19.").status).toBe("parcial");
    expect(vigencia("texto", "Inciso final suprimido/s por: Ley Nº 17.897 de 14/09/2005 artículo 17.").status).toBe("parcial");
    expect(vigencia("texto", "Inciso final redacción derogada por: Ley Nº 20.280 de 25/05/2024 artículo 5.").status).toBe("parcial");
  });

  it("sin texto y con la redacción derogada: no queda texto vigente", () => {
    expect(vigencia(null, "Redacción derogada por: Ley Nº 17.835 de 23/09/2004 artículo 22.\nRedacción dada anteriormente por: Ley Nº 17.343").status).toBe("derogado");
  });

  it("la historia no es vigencia", () => {
    expect(vigencia("texto", "Derogado anteriormente por: Ley Nº 15.000 artículo 2.\nRedacción dada por: Ley Nº 16.000").status).toBe("vigente");
    expect(vigencia("texto", "Anteriormente suprimido/s por: Ley Nº 15.000 artículo 2.").status).toBe("vigente");
    expect(vigencia(null, "Este artículo dio nueva redacción a: Código Civil de 19/10/1994 artículos 214 y 215.").status).toBe("vigente");
    expect(vigencia("texto", null).status).toBe("vigente");
  });

  it("los enlaces numéricos no se ubican dentro de una fecha", () => {
    // antes el «30» del texto original quedaba sobre «30/08/2019»
    const lines = noteLines("Ordinal 2º) derogado/s por: Ley Nº 19.788 de 30/08/2019 artículo 8.\nTEXTO ORIGINAL: Ley Nº 15.982 de 18/10/1988 artículo 30.", [
      link("8", "/bases/leyes/19788-2019/8"),
      link("30", "/bases/leyes-originales/15982-1988/30"),
    ]);
    expect(lines.map((l) => l.links.map((k) => [k.text, l.text.slice(k.at, k.at + 12)]))).toEqual([[["8", "8."]], [["30", "30."]]]);
  });
});

describe("vigencia en el lector, las citas y la búsqueda", () => {
  const fixture = (name: string) => parseImpoNorm(decodeImpoJson(readFileSync(path.join(import.meta.dirname, "fixtures", name))));
  function setup() {
    const db = openDb(":memory:");
    migrateDb(db);
    const cp = importNorm(db, fixture("cp-muestra.json"), "https://www.impo.com.uy/bases/codigo-penal/9155-1933").documentId;
    const setText = (number: string, text: string) => {
      db.update(sections).set({ text }).where(and(eq(sections.documentId, cp), eq(sections.number, number))).run();
      db.update(documents).set({ title: db.select().from(documents).where(eq(documents.id, cp)).get()!.title }).where(eq(documents.id, cp)).run();
    };
    return { db, cp, setText };
  }

  it("una cita a un artículo derogado lo avisa, salvo en la oración que lo deroga", () => {
    const { db, cp, setText } = setup();
    setText("1", "Lo previsto en el artículo 310 bis y en el artículo 310. Derógase el artículo 310 bis.");
    const doc = getDocument(db, cp)!;
    const art1 = doc.sections.find((s) => s.number === "1")!;
    expect(normCitationSpans(db, cp, doc.sections).get(art1.id)!.map((s) => [art1.text!.slice(s.start, s.end), s.title, Boolean(s.derogated)])).toEqual([
      ["artículo 310 bis", "Ir a art. 310 bis (derogado)", true],
      ["artículo 310", "Ir a art. 310", false],
      ["artículo 310 bis", "Ir a art. 310 bis", false],
    ]);
  });

  it("los resultados de búsqueda traen la vigencia del artículo", () => {
    const { db } = setup();
    const hits = searchArticles(db, "derogado")!.hits; // CP 310 bis no tiene texto: se encuentra por sus notas
    expect(hits.map((h) => [h.number, h.vigencia])).toContainEqual(["310 bis", "derogado"]);
    expect(searchArticles(db, "matar")!.hits.every((h) => h.vigencia === "vigente")).toBe(true);
  });
});
