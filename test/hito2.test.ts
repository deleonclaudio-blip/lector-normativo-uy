import { readFileSync } from "node:fs";
import path from "node:path";
import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { openDb } from "@/db/client";
import { migrateDb } from "@/db/migrate";
import { sections } from "@/db/schema";
import { deleteNote, listFavorites, listNotes, noteCounts, saveNote, toggleFavorite } from "@/lib/annotations";
import { highlight, termsOf } from "@/lib/highlight";
import { importNorm } from "@/lib/impo/import";
import { cleanNotes, decodeImpoJson, parseImpoNorm } from "@/lib/impo/parse";
import { loadedDocumentPaths, resolveImpoHref } from "@/lib/impoLinks";
import { anchorFor, searchNotes } from "@/lib/search";

const fixture = (name: string) => readFileSync(path.join(import.meta.dirname, "fixtures", name));
const CPP_URL = "https://www.impo.com.uy/bases/codigo-proceso-penal-2017/19293-2014";

function setup() {
  const db = openDb(":memory:");
  migrateDb(db);
  const { documentId } = importNorm(db, parseImpoNorm(decodeImpoJson(fixture("cpp-muestra.json"))), CPP_URL);
  const section = (key: string) => db.select().from(sections).where(eq(sections.key, key)).get()!;
  return { db, documentId, section };
}

describe("enlaces de las notas de IMPO", () => {
  it("separa el texto de los enlaces y conserva el orden", () => {
    const r = cleanNotes(
      '<b>Redacción dada por:</b> Ley Nº 19.549 de 25/10/2017 artículo <a class="linkFicha" href="/bases/leyes/19549-2017/24" >24</a>.\r\n<b>Ver en esta norma, artículo:</b> <a href="/bases/codigo-proceso-penal-2017/19293-2014/81_BIS">81 - BIS</a>.',
    );
    expect(r.text).toBe("Redacción dada por: Ley Nº 19.549 de 25/10/2017 artículo 24.\nVer en esta norma, artículo: 81 - BIS.");
    expect(r.links).toEqual([
      { text: "24", href: "/bases/leyes/19549-2017/24" },
      { text: "81 - BIS", href: "/bases/codigo-proceso-penal-2017/19293-2014/81_BIS" },
    ]);
  });

  it("los enlaces a normas cargadas abren el lector; el resto va a IMPO", () => {
    const { db, documentId } = setup();
    const loaded = loadedDocumentPaths(db);
    expect(resolveImpoHref("/bases/codigo-proceso-penal-2017/19293-2014/81_BIS", loaded)).toEqual({
      href: `/doc/${documentId}#art-81-bis`,
      internal: true,
    });
    expect(resolveImpoHref("/bases/codigo-proceso-penal-2017/19293-2014", loaded).href).toBe(`/doc/${documentId}`);
    expect(resolveImpoHref("/bases/leyes/19549-2017/24", loaded)).toEqual({
      href: "https://www.impo.com.uy/bases/leyes/19549-2017/24",
      internal: false,
    });
  });

  it("el ancla del enlace coincide con el ancla del artículo en el lector", () => {
    expect(anchorFor("art:81-bis")).toBe("art-81-bis");
    expect(anchorFor("h:LIBRO II|TÍTULO I")).toBe("h-libro-ii-titulo-i");
  });
});

describe("resaltado en el documento", () => {
  it("ignora tildes y mayúsculas y conserva el texto original", () => {
    const segs = highlight("La FORMALIZACIÓN de la investigación", termsOf("formalizacion investigacion"));
    expect(segs.filter((s) => s.hit).map((s) => s.text)).toEqual(["FORMALIZACIÓN", "investigación"]);
    expect(segs.map((s) => s.text).join("")).toBe("La FORMALIZACIÓN de la investigación");
  });

  it("frases exactas y términos superpuestos", () => {
    expect(highlight("sentencia ejecutoriada", termsOf('"sentencia ejecutoriada" sentencia')).filter((s) => s.hit)).toHaveLength(1);
    expect(termsOf("a pena*")).toEqual(["pena"]);
  });
});

describe("notas propias", () => {
  it("guarda, edita, lista por tipo y borra", () => {
    const { db, documentId, section } = setup();
    const a266 = section("art:266");
    const id = saveNote(db, { documentId, sectionId: a266.id, kind: "docencia", body: "  Caso práctico para la clase 3  " });
    saveNote(db, { documentId, sectionId: null, kind: "revisar", body: "Ver reforma de 2025" });
    expect(noteCounts(db)).toEqual({ nota: 0, docencia: 1, revisar: 1 });
    expect(listNotes(db, "docencia")[0]).toMatchObject({ body: "Caso práctico para la clase 3", sectionNumber: "266" });

    saveNote(db, { id, documentId, sectionId: a266.id, kind: "nota", body: "Editada" });
    expect(listNotes(db, "nota")[0].body).toBe("Editada");

    deleteNote(db, id);
    expect(listNotes(db)).toHaveLength(1);
  });

  it("rechaza notas vacías y artículos de otra norma", () => {
    const { db, documentId, section } = setup();
    expect(() => saveNote(db, { documentId, sectionId: null, kind: "nota", body: "   " })).toThrow(/vacía/);
    expect(() => saveNote(db, { documentId: "otro", sectionId: section("art:1").id, kind: "nota", body: "x" })).toThrow(
      /no pertenece/,
    );
  });

  it("se buscan sin importar tildes", () => {
    const { db, documentId, section } = setup();
    saveNote(db, { documentId, sectionId: section("art:266").id, kind: "nota", body: "Criterio del TAP 2º sobre formalización" });
    const hits = searchNotes(db, "formalizacion");
    expect(hits).toHaveLength(1);
    expect(hits[0].sectionNumber).toBe("266");
  });
});

describe("favoritos", () => {
  it("la estrella agrega y quita, para artículo y para norma", () => {
    const { db, documentId, section } = setup();
    const a1 = section("art:1").id;
    expect(toggleFavorite(db, documentId, a1)).toBe(true);
    expect(toggleFavorite(db, documentId, null)).toBe(true);
    expect(listFavorites(db)).toHaveLength(2);
    expect(toggleFavorite(db, documentId, a1)).toBe(false);
    expect(listFavorites(db).map((f) => f.sectionId)).toEqual([null]);
  });
});

describe("capítulos arrastrados por IMPO", () => {
  it("descarta un capítulo repetido bajo otro título (caso real CPP arts. 99-106)", () => {
    const path = (titulo: string, cap?: string) =>
      ` LIBRO I\r\nDISPOSICIONES GENERALES<br>${titulo}<br>${cap ? `${cap}<br>` : ""} `;
    const cap2 = "CAPÍTULO II - EXCEPCIONES AL PRINCIPIO DE OBLIGATORIEDAD";
    const parsed = parseImpoNorm({
      tipoNorma: "Código del Proceso Penal 2017",
      articulos: [
        { nroArticulo: "100", titulosArticulo: path("TÍTULO III - DE LA ACCIÓN PENAL", cap2), textoArticulo: "a" },
        { nroArticulo: "101", titulosArticulo: path("TÍTULO IV - DE LA ACCIÓN CIVIL", cap2), textoArticulo: "b" },
        { nroArticulo: "102", titulosArticulo: path("TÍTULO IV - DE LA ACCIÓN CIVIL", cap2), textoArticulo: "b2" },
        { nroArticulo: "106", titulosArticulo: path("TÍTULO V - DE LA ACTIVIDAD PROCESAL", "CAPÍTULO I - REQUISITOS"), textoArticulo: "c" },
      ],
    });
    const parentOf = (k: string) => parsed.items.find((i) => i.key === k)!.parentKey;
    expect(parentOf("art:100")).toBe("h:LIBRO I|TITULO III|CAPITULO II");
    expect(parentOf("art:101")).toBe("h:LIBRO I|TITULO IV");
    expect(parentOf("art:102")).toBe("h:LIBRO I|TITULO IV");
    expect(parentOf("art:106")).toBe("h:LIBRO I|TITULO V|CAPITULO I");
    expect(parsed.items.filter((i) => i.level === "capitulo")).toHaveLength(2);
  });
});
