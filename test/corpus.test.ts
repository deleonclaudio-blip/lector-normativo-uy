import { describe, expect, it } from "vitest";
import { citations } from "@/lib/cite";
import { parseImpoNorm } from "@/lib/impo/parse";
import { docLabel } from "@/lib/labels";
import { parseDirectRef } from "@/lib/search";

const art = (n: string, titulos?: string) => ({
  nroArticulo: n,
  secArticulo: "",
  tituloArticulo: `Artículo ${n}`,
  urlArticulo: "",
  textoArticulo: `Texto ${n}.`,
  notasArticulo: "",
  ...(titulos ? { titulosArticulo: titulos } : {}),
});

const headings = (p: ReturnType<typeof parseImpoNorm>) =>
  p.items.filter((i) => i.level !== "articulo").map((i) => ({ key: i.key, parentKey: i.parentKey }));

describe("jerarquía según la norma", () => {
  it("en la Constitución el capítulo va dentro de la sección y no colisiona entre secciones", () => {
    const p = parseImpoNorm({
      tipoNorma: "CONSTITUCION DE LA REPUBLICA",
      fechaPublicacion: "02/02/1967",
      articulos: [
        art("1", " SECCION I - DE LA NACION<br>CAPITULO I<br> "),
        art("4", " CAPITULO II<br> "),
        art("7", " SECCION II - DERECHOS<br>CAPITULO I<br> "),
        art("104", " SECCION VI - DE LAS SESIONES DISPOSICIONES COMUNES\r\nA AMBAS CAMARAS<br>CAPITULO I<br> "),
        art("105", " SECCION VI - DE LAS SESIONES DISPOSICIONES COMUNES\r\nA AMBAS CAMARAS<br>CAPITULO II<br> "),
      ],
    } as never);
    expect(headings(p)).toEqual([
      { key: "h:SECCION I", parentKey: null },
      { key: "h:SECCION I|CAPITULO I", parentKey: "h:SECCION I" },
      { key: "h:SECCION I|CAPITULO II", parentKey: "h:SECCION I" },
      { key: "h:SECCION II", parentKey: null },
      { key: "h:SECCION II|CAPITULO I", parentKey: "h:SECCION II" },
      { key: "h:SECCION VI", parentKey: null },
      { key: "h:SECCION VI|CAPITULO I", parentKey: "h:SECCION VI" },
      { key: "h:SECCION VI|CAPITULO II", parentKey: "h:SECCION VI" },
    ]);
    expect(p.items.find((i) => i.key === "h:SECCION VI")?.heading).toBe("DE LAS SESIONES DISPOSICIONES COMUNES A AMBAS CAMARAS");
    expect(p.title).toBe("Constitución de la República");
    expect(p.year).toBe(1967);
  });

  it("en los códigos la sección sigue yendo dentro del capítulo", () => {
    const p = parseImpoNorm({
      tipoNorma: "Código del Proceso Penal",
      articulos: [art("1", "LIBRO I<br>TITULO I<br>CAPITULO I<br>SECCION I<br>"), art("2", "LIBRO I<br>TITULO I<br>CAPITULO I<br>SECCION II<br>")],
    } as never);
    expect(headings(p).at(-1)).toEqual({ key: "h:LIBRO I|TITULO I|CAPITULO I|SECCION II", parentKey: "h:LIBRO I|TITULO I|CAPITULO I" });
  });

  it("«I - De la filiación» es una subdivisión del capítulo, no parte de su nombre", () => {
    const p = parseImpoNorm({
      tipoNorma: "Código de la Niñez y la Adolescencia",
      articulos: [art("23", " CAPITULO VII<br>I - De la filiación<br> "), art("34", " II - De la tenencia<br> ")],
    } as never);
    const items = p.items.filter((i) => i.level !== "articulo");
    expect(items.map((i) => [i.level, i.number, i.heading, i.parentKey])).toEqual([
      ["capitulo", "VII", null, null],
      ["otro", null, "I - De la filiación", "h:CAPITULO VII"],
      ["otro", null, "II - De la tenencia", "h:CAPITULO VII"],
    ]);
    expect(p.shortTitle).toBe("CNA");
  });
});

describe("leyes", () => {
  const ley = parseImpoNorm({ tipoNorma: "Ley", nroNorma: "19574", anioNorma: 2017, nombreNorma: "LEY INTEGRAL CONTRA EL LAVADO DE ACTIVOS", articulos: [art("5")] } as never);
  const dl = parseImpoNorm({ tipoNorma: "Decreto Ley", nroNorma: "14294", anioNorma: 1974, articulos: [art("31")] } as never);

  it("título con punto de miles y Decreto-Ley con guion", () => {
    expect(ley.title).toBe("Ley N° 19.574 – LEY INTEGRAL CONTRA EL LAVADO DE ACTIVOS");
    expect(dl.title).toBe("Decreto-Ley N° 14.294");
    expect(ley.number).toBe("19574"); // el número guardado sigue sin punto: lo usa la búsqueda directa
  });

  it("etiqueta corta para listas y vínculos", () => {
    expect(docLabel({ kind: "ley", shortTitle: null, number: "19574", title: ley.title })).toBe("Ley 19.574");
    expect(docLabel({ kind: "decreto_ley", shortTitle: null, number: "14294", title: dl.title })).toBe("Decreto-Ley 14.294");
    expect(docLabel({ kind: "codigo", shortTitle: "CNA", number: "17823", title: "x" })).toBe("CNA");
  });

  it("cita corta con el artículo y preposición correcta", () => {
    const base = { shortTitle: null, fetchedAt: null, source: "impo" };
    const section = { level: "articulo", number: "5", text: "x" };
    expect(citations({ ...base, kind: "ley", title: ley.title, number: "19574" }, section).corta).toBe("art. 5 de la Ley N° 19.574");
    expect(citations({ ...base, kind: "decreto_ley", title: dl.title, number: "14294" }, section).corta).toBe("art. 5 del Decreto-Ley N° 14.294");
    expect(citations({ ...base, kind: "constitucion", title: "Constitución de la República", number: null, shortTitle: "Constitución" }, section).corta).toBe(
      "art. 5 de la Constitución",
    );
  });

  it("«cna 74» es una referencia directa", () => {
    expect(parseDirectRef("cna 74")).toEqual({ type: "article", doc: "CNA", article: "74" });
  });
});

describe("CPP de 1980", () => {
  const old = parseImpoNorm({
    tipoNorma: "Código del Proceso Penal",
    nroNorma: "15032",
    anioNorma: 1980,
    nombreNorma: "APROBADO POR DECRETO LEY N° 15.032",
    fechaPromulgacion: "07/07/1980",
    articulos: [art("1")],
  } as never);

  it("no comparte nombre ni sigla con el CPP vigente", () => {
    expect(old.title).toBe("Código del Proceso Penal 1980");
    expect(old.shortTitle).toBe("CPP 1980");
  });

  it("se cita como aprobado por decreto-ley; el vigente, por ley", () => {
    const section = { level: "articulo", number: "1", text: "x" };
    const c = citations({ kind: "codigo", title: old.title, shortTitle: "CPP 1980", number: "15032", fetchedAt: null, source: "impo", promulgatedAt: "1980-07-07" }, section);
    expect(c.completa).toBe("Código del Proceso Penal (Decreto-Ley N° 15.032), art. 1");
    expect(c.corta).toBe("art. 1 del CPP 1980");
    const now = citations({ kind: "codigo", title: "Código del Proceso Penal 2017", shortTitle: "CPP", number: "19293", fetchedAt: null, source: "impo", promulgatedAt: "2014-12-19" }, section);
    expect(now.completa).toBe("Código del Proceso Penal (Ley N° 19.293), art. 1");
  });

  it("referencias directas: «cpp 1980 art. 5», «cpp80 5»; «cpp 5» sigue siendo el vigente", () => {
    expect(parseDirectRef("cpp 1980 art. 5")).toEqual({ type: "article", doc: "CPP 1980", article: "5" });
    expect(parseDirectRef("CPP80 5")).toEqual({ type: "article", doc: "CPP 1980", article: "5" });
    expect(parseDirectRef("cpp de 1980 artículo 127")).toEqual({ type: "article", doc: "CPP 1980", article: "127" });
    expect(parseDirectRef("cpp 5")).toEqual({ type: "article", doc: "CPP", article: "5" });
    expect(parseDirectRef("cpp 80")).toEqual({ type: "article", doc: "CPP", article: "80" });
  });
});

it("«cpp 1980» a secas abre el código anterior", () => {
  expect(parseDirectRef("cpp 1980")).toEqual({ type: "document", number: "15032" });
});
