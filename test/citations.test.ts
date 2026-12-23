import { describe, expect, it } from "vitest";
import { citationParts, detectCitations, parseArticleList, type Detected } from "@/lib/citations";

const fmt = (d: Detected) =>
  `${d.target.kind === "code" ? d.target.alias : d.target.kind === "law" ? `ley ${d.target.number}` : "propia"}:${d.relative ? (d.relative < 0 ? "anterior" : "siguiente") : d.articles.join(",")}`;
const simple = (text: string) => detectCitations(text).map(fmt);
const norm = (text: string) => detectCitations(text, { norm: true }).map(fmt);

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

describe("un enlace por artículo de una lista", () => {
  const pieces = (text: string, norm = false) =>
    detectCitations(text, { norm }).flatMap((d) => citationParts(d).map((p) => [text.slice(p.start, p.end), p.articles.join()]));

  it("cada número es un tramo; el primero lleva «artículos» y el último la norma", () => {
    expect(pieces("Según los artículos 266 a 268 del CPP.")).toEqual([
      ["artículos 266", "266"],
      ["268 del CPP", "268"],
    ]);
    expect(pieces("CP, arts. 272, 273 BIS y 274")).toEqual([
      ["CP, arts. 272", "272"],
      ["273 BIS", "273 bis"],
      ["274", "274"],
    ]);
  });

  it("los incisos no son artículos; un solo número, la cita entera", () => {
    expect(pieces("arts. 266 inc. 2 y 267 del CPP")).toEqual([
      ["arts. 266", "266"],
      ["267 del CPP", "267"],
    ]);
    expect(pieces("art. 266 inc. 2 y 3 del CPP")).toEqual([["art. 266 inc. 2 y 3 del CPP", "266"]]);
    expect(pieces("la Ley N° 19.580")).toEqual([["Ley N° 19.580", ""]]);
  });

  it("también en las normas: artículos a secas y de este Código", () => {
    expect(pieces("lo dispuesto en los artículos 71.3, 78 y 84 de este Código", true)).toEqual([
      ["artículos 71.3", "71"],
      ["78", "78"],
      ["84 de este Código", "84"],
    ]);
    expect(pieces("los artículos 127 y 128.", true)).toEqual([
      ["artículos 127", "127"],
      ["128", "128"],
    ]);
  });
});

describe("citas en el texto de una norma", () => {
  it("la propia norma: «este Código», «la presente ley», artículo a secas, anterior y siguiente", () => {
    expect(norm("Lo dispuesto en el artículo 46 de este Código y en los artículos 3 y 4 de la presente ley.")).toEqual(["propia:46", "propia:3,4"]);
    expect(norm("Se aplicará lo previsto en los artículos 266 a 268, salvo el artículo anterior.")).toEqual(["propia:266,267,268", "propia:anterior"]);
    expect(norm("En el caso del artículo siguiente")).toEqual(["propia:siguiente"]);
    expect(norm("los delitos previstos en los artículos 272, 273 bis, y 274, y en la Ley N° 17.815")).toEqual(["propia:272,273 bis,274", "ley 17815:"]);
    // ajenas que reconocemos, igual que en sentencias
    expect(norm("conforme al artículo 310 del Código Penal y al artículo 5 de la Ley N° 19.580")).toEqual(["CP:310", "ley 19580:5"]);
  });

  it("«inclusive» no corta la lista", () => {
    expect(norm("Deróganse los artículos 3° al 8° inclusive, y 10 de la ley 9.480.")).toEqual(["ley 9480:3,4,5,6,7,8,10"]);
  });

  it("no toma como propias las citas a textos que no reconoce", () => {
    expect(norm("sin perjuicio del artículo 279 B del Código Penal y los artículos 5 a 7")).toEqual(["CP:279 b", "propia:5,6,7"]);
    expect(norm("según el artículo 5 del Estatuto del Funcionario y el artículo 7 del Código Tributario")).toEqual([]);
    expect(norm("el artículo 3 de la Convención y el artículo 4 del Pacto")).toEqual([]);
    // los tratados que reconoce (por nombre o sigla) son citas a esos tratados, no a la norma propia
    expect(norm("el artículo 3 de la Convención sobre los Derechos del Niño")).toEqual(["CDN:3"]);
    expect(norm("los artículos 1 y 2 del Decreto 500/991")).toEqual([]);
    expect(norm("a favor del Estado (artículo 18 párrafo 2 del Estatuto del Funcionario)")).toEqual([]);
    expect(norm("el plazo fijado por el artículo 14, inciso segundo, de la ley citada")).toEqual([]);
    expect(norm("las disposiciones del Código Rural relativas a animales (artículos 39 a 48)")).toEqual([]);
    // un paréntesis después de una norma que sí es la propia sigue valiendo
    expect(norm("los procesos relativos a intereses difusos (artículo 42)")).toEqual(["propia:42"]);
    // «la citada ley» remite a la última citada, no a la propia
    expect(norm("la Ley N° 17.823 y el artículo 4 de la citada ley")).toEqual(["ley 17823:", "ley 17823:4"]);
    // en una sentencia, «artículo 46» a secas no se detecta
    expect(simple("el artículo 46 de este Código")).toEqual([]);
  });

  it("entre comillas, «este Código» es el código que se modifica", () => {
    const t =
      "Sustitúyese el artículo 266 del Código del Proceso Penal, por el siguiente: “ARTÍCULO 266. La solicitud se hará conforme al artículo 265 de este Código y al artículo anterior.” Lo dispuesto en el artículo 2 de la presente ley rige desde su promulgación.";
    // el rótulo «ARTÍCULO 266» del texto nuevo también es del CPP; «el artículo anterior» de otra norma se descarta
    expect(norm(t)).toEqual(["CPP:266", "CPP:266", "CPP:265", "propia:2"]);
  });
});

