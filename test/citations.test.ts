import { describe, expect, it } from "vitest";
import { detectCitations, parseArticleList } from "@/lib/citations";

const simple = (text: string) =>
  detectCitations(text).map((d) => `${d.target.kind === "code" ? d.target.alias : `ley ${d.target.number}`}:${d.articles.join(",")}`);

describe("detección de citas", () => {
  it("artículo + código por sigla o nombre", () => {
    expect(simple("según el art. 266 del CPP")).toEqual(["CPP:266"]);
    expect(simple("conforme al artículo 310 bis del Código Penal")).toEqual(["CP:310 bis"]);
    expect(simple("arts. 141 y 145 del C.P.")).toEqual(["CP:141,145"]);
    expect(simple("Arts. 5, 7 y 9 del C.P.P.")).toEqual(["CPP:5,7,9"]);
    expect(simple("art. 12 de la Constitución de la República")).toEqual(["Constitución:12"]);
    expect(simple("el art. 197 del CGP")).toEqual(["CGP:197"]);
    expect(simple("art. 74 del Código de la Niñez y la Adolescencia")).toEqual(["CNA:74"]);
  });

  it("CPP de 1980 y nuevo CPP", () => {
    expect(simple("art. 127 del C.P.P. de 1980")).toEqual(["CPP 1980:127"]);
    expect(simple("art. 127 del CPP 1980")).toEqual(["CPP 1980:127"]);
    expect(simple("art. 1 del nuevo Código del Proceso Penal")).toEqual(["CPP:1"]);
    expect(simple("art. 2 del NCPP")).toEqual(["CPP:2"]);
  });

  it("leyes con y sin artículo", () => {
    expect(simple("artículo 5 de la Ley N° 19.580")).toEqual(["ley 19580:5"]);
    expect(simple("Ley Nº 19.574, art. 34")).toEqual(["ley 19574:34"]);
    expect(simple("lo dispuesto por la ley 19.889.")).toEqual(["ley 19889:"]);
    expect(simple("Decreto-Ley 14.294")).toEqual(["ley 14294:"]);
  });

  it("orden inverso: código, art.", () => {
    expect(simple("CPP, art. 266 inc. 2")).toEqual(["CPP:266"]);
  });

  it("rangos, incisos y numerales", () => {
    expect(parseArticleList("266 inc. 2, 267 a 269 y 310 bis")).toEqual(["266", "267", "268", "269", "310 bis"]);
    expect(parseArticleList("1° num. 3 y 4")).toEqual(["1"]); // numerales 3 y 4 del art. 1
    expect(parseArticleList("5 a 400")).toEqual(["5", "400"]); // rango largo: solo extremos
    expect(simple("arts. 266 numeral 3 y 267 del CPP")).toEqual(["CPP:266,267"]);
  });

  it("'del mismo cuerpo' remite a la última norma citada", () => {
    expect(simple("art. 310 del CP y art. 46 del mismo cuerpo legal")).toEqual(["CP:310", "CP:46"]);
    expect(simple("art. 5 de la citada ley")).toEqual([]); // sin cita previa
  });

  it("no inventa citas", () => {
    expect(simple("El artículo de prensa mencionó 266 casos")).toEqual([]);
    expect(simple("art. 5 del decreto 123/2020")).toEqual([]);
    expect(simple("la CPU y el CPPS")).toEqual([]);
    expect(simple("art. 3 del reglamento")).toEqual([]);
  });

  it("posiciones exactas para enlazar el texto", () => {
    const t = "Visto el art. 266 del CPP.";
    const [d] = detectCitations(t);
    expect(t.slice(d.start, d.end)).toBe("art. 266 del CPP");
    const u = "arts. 1 y 2 del C.P.P. Luego";
    const [e] = detectCitations(u);
    expect(e.raw).toBe("arts. 1 y 2 del C.P.P.");
  });
});
