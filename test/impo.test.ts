import { readFileSync } from "node:fs";
import path from "node:path";
import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { openDb } from "@/db/client";
import { migrateDb } from "@/db/migrate";
import { notes, sections } from "@/db/schema";
import { importNorm } from "@/lib/impo/import";
import { decodeImpoJson, normalizeImpoUrl, parseImpoNorm, splitEpigraph } from "@/lib/impo/parse";
import { parseDirectRef, resolveDirectRef, searchArticles, toFtsQuery } from "@/lib/search";

const fixture = (name: string) => readFileSync(path.join(import.meta.dirname, "fixtures", name));
const CPP_URL = "https://www.impo.com.uy/bases/codigo-proceso-penal-2017/19293-2014";

function freshDb() {
  const db = openDb(":memory:");
  migrateDb(db);
  return db;
}

describe("parseImpoNorm", () => {
  const cpp = parseImpoNorm(decodeImpoJson(fixture("cpp-muestra.json")));
  const cp = parseImpoNorm(decodeImpoJson(fixture("cp-muestra.json")));
  const art = (n: ReturnType<typeof parseImpoNorm>, k: string) => n.items.find((i) => i.key === k)!;

  it("lee los datos del documento desde Latin-1", () => {
    expect(cpp).toMatchObject({
      kind: "codigo",
      number: "19293",
      year: 2014,
      title: "Código del Proceso Penal 2017",
      shortTitle: "CPP",
      promulgatedAt: "2014-12-19",
      publishedAt: "2015-01-09",
    });
    expect(cp.shortTitle).toBe("CP");
  });

  it("separa el epígrafe y une las líneas cortadas", () => {
    const a1 = art(cpp, "art:1");
    expect(a1.heading).toBe("Debido proceso legal");
    expect(a1.text).toMatch(/^No se aplicarán penas/);
    expect(a1.text).not.toMatch(/\n/);
    expect(art(cp, "art:310").text).toContain("con intención de matar, diere muerte a alguna persona");
  });

  it("arma la jerarquía tanto si viene completa (CPP) como si viene solo cuando cambia (CP)", () => {
    expect(art(cpp, "art:266").parentKey).toBe("h:LIBRO II|TITULO I|CAPITULO I");
    expect(art(cp, "art:2").parentKey).toBe("h:LIBRO I|TITULO I|CAPITULO I");
    // en el CPP la ruta se repite en cada artículo: no debe duplicar títulos
    const keys = cpp.items.map((i) => i.key);
    expect(new Set(keys).size).toBe(keys.length);
  });

  it("distingue artículos bis y trata '(*)' como marca de nota, no como epígrafe", () => {
    expect(art(cpp, "art:81-bis").number).toBe("81 bis");
    const derogado = art(cpp, "art:179");
    expect(derogado.heading).toBeNull();
    expect(derogado.sourceNotes).toMatch(/Derogado/);
    expect(splitEpigraph("(*)")).toEqual({ heading: null, body: "" });
  });

  it("normaliza URLs de IMPO y rechaza otras", () => {
    expect(normalizeImpoUrl(`${CPP_URL}/266?json=true`)).toBe(CPP_URL);
    expect(() => normalizeImpoUrl("https://example.com/bases/x/1-2000")).toThrow();
  });
});

describe("importNorm", () => {
  it("reimportar lo mismo no cambia nada", () => {
    const db = freshDb();
    const parsed = parseImpoNorm(decodeImpoJson(fixture("cpp-muestra.json")));
    const first = importNorm(db, parsed, CPP_URL);
    expect(first.created).toBe(true);
    const again = importNorm(db, parsed, CPP_URL);
    expect(again).toMatchObject({ created: false, sectionsAdded: 0, sectionsChanged: 0, sectionsMissing: 0 });
  });

  it("no borra artículos que desaparecen de la fuente y avisa si tenían notas", () => {
    const db = freshDb();
    const parsed = parseImpoNorm(decodeImpoJson(fixture("cpp-muestra.json")));
    const { documentId } = importNorm(db, parsed, CPP_URL);
    const a266 = db.select().from(sections).where(eq(sections.key, "art:266")).get()!;
    db.insert(notes).values({ documentId, sectionId: a266.id, body: "Mi nota" }).run();

    const without266 = { ...parsed, items: parsed.items.filter((i) => i.key !== "art:266") };
    const r = importNorm(db, without266, CPP_URL);
    expect(r.sectionsMissing).toBe(1);
    expect(r.changedWithNotes).toEqual(["266"]);
    const after = db.select().from(sections).where(eq(sections.id, a266.id)).get()!;
    expect(after.sourceState).toBe("missing_in_source");
    expect(db.select().from(notes).all()).toHaveLength(1);

    // si vuelve a aparecer, queda presente otra vez con la misma identidad (y la nota sigue colgada de él)
    importNorm(db, parsed, CPP_URL);
    expect(db.select().from(sections).where(eq(sections.id, a266.id)).get()!.sourceState).toBe("present");
  });

  it("la base impide borrar un artículo con notas", () => {
    const db = freshDb();
    const { documentId } = importNorm(db, parseImpoNorm(decodeImpoJson(fixture("cpp-muestra.json"))), CPP_URL);
    const a1 = db.select().from(sections).where(eq(sections.key, "art:1")).get()!;
    db.insert(notes).values({ documentId, sectionId: a1.id, body: "x" }).run();
    expect(() => db.delete(sections).where(eq(sections.id, a1.id)).run()).toThrow(/FOREIGN KEY/);
  });
});

describe("búsqueda", () => {
  const db = freshDb();
  importNorm(db, parseImpoNorm(decodeImpoJson(fixture("cpp-muestra.json"))), CPP_URL);
  importNorm(db, parseImpoNorm(decodeImpoJson(fixture("cp-muestra.json"))), "https://www.impo.com.uy/bases/codigo-penal/9155-1933");

  it("ignora tildes y exige todas las palabras", () => {
    expect(searchArticles(db, "formalizacion investigacion")!.hits.map((h) => h.number)).toContain("266");
    expect(searchArticles(db, "homicidio inexistente")!.total).toBe(0);
  });

  it("frase exacta y prefijo", () => {
    expect(searchArticles(db, '"intención de matar"')!.hits[0].number).toBe("310");
    expect(searchArticles(db, "formaliz*")!.total).toBeGreaterThan(0);
  });

  it("no rompe con sintaxis rara", () => {
    expect(toFtsQuery('AND ( "" OR *')).toBe('"AND" "OR"');
    expect(() => searchArticles(db, 'NEAR( "abc')).not.toThrow();
    expect(toFtsQuery("  ")).toBeNull();
  });

  it("reconoce referencias directas", () => {
    expect(parseDirectRef("CPP art. 266")).toEqual({ type: "article", doc: "CPP", article: "266" });
    expect(parseDirectRef("cp artículo 310 bis")).toEqual({ type: "article", doc: "CP", article: "310 bis" });
    expect(parseDirectRef("ley 19.293")).toEqual({ type: "document", number: "19293" });
    expect(parseDirectRef("homicidio")).toBeNull();
    expect(parseDirectRef("2024")).toBeNull();
    expect(resolveDirectRef(db, { type: "article", doc: "CP", article: "310 bis" })?.sectionKey).toBe("art:310-bis");
    expect(resolveDirectRef(db, { type: "article", doc: "CPP", article: "9999" })).toBeNull();
  });
});
