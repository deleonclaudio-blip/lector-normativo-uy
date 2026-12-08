import { readFileSync } from "node:fs";
import path from "node:path";
import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { openDb } from "@/db/client";
import { migrateDb } from "@/db/migrate";
import { documents, favorites, links, notes, sections, textCitations } from "@/db/schema";
import { deleteNorm } from "@/lib/documents";
import { importNorm } from "@/lib/impo/import";
import { decodeImpoJson, parseImpoNorm } from "@/lib/impo/parse";
import { ensureCitationIndex } from "@/lib/normCitations";

const load = (f: string) => parseImpoNorm(decodeImpoJson(readFileSync(path.join(import.meta.dirname, "fixtures", f))));

function setup() {
  const db = openDb(":memory:");
  migrateDb(db);
  const cpp = importNorm(db, load("cpp-muestra.json"), "https://www.impo.com.uy/bases/codigo-proceso-penal-2017/19293-2014").documentId;
  const cp = importNorm(db, load("cp-muestra.json"), "https://www.impo.com.uy/bases/codigo-penal/9155-1933").documentId;
  const first = (doc: string) => db.select().from(sections).where(eq(sections.documentId, doc)).all().find((s) => s.level === "articulo")!;
  return { db, cpp, cp, a: first(cpp), b: first(cp) };
}

describe("deleteNorm", () => {
  it("borra la norma con sus artículos, citas indexadas y vínculos automáticos", () => {
    const { db, cpp, cp, a, b } = setup();
    db.insert(links).values({ fromDocumentId: cp, fromSectionId: b.id, toDocumentId: cpp, toSectionId: a.id, relation: "cita", origin: "detectado" }).run();
    ensureCitationIndex(db, cpp);
    deleteNorm(db, cpp);
    expect(db.select().from(documents).where(eq(documents.id, cpp)).get()).toBeUndefined();
    expect(db.select().from(sections).where(eq(sections.documentId, cpp)).all()).toHaveLength(0);
    expect(db.select().from(links).all()).toHaveLength(0);
    expect(db.select().from(textCitations).where(eq(textCitations.fromDocumentId, cpp)).all()).toHaveLength(0);
    expect(db.select().from(documents).where(eq(documents.id, cp)).get()).toBeDefined();
  });

  it("se niega si hay trabajo tuyo y no toca nada", () => {
    const { db, cpp, cp, a, b } = setup();
    db.insert(notes).values({ documentId: cpp, sectionId: a.id, body: "x" }).run();
    db.insert(favorites).values({ documentId: cpp, sectionId: a.id }).run();
    db.insert(links).values({ fromDocumentId: cp, fromSectionId: b.id, toDocumentId: cpp, toSectionId: a.id, relation: "cita", origin: "manual" }).run();
    expect(() => deleteNorm(db, cpp)).toThrow("tiene 1 nota, 1 favorito, 1 vínculo hecho a mano");
    expect(db.select().from(sections).where(eq(sections.documentId, cpp)).all().length).toBeGreaterThan(0);
    expect(db.select().from(links).all()).toHaveLength(1);
  });
});
