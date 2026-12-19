import { describe, expect, it } from "vitest";
import { openDb } from "@/db/client";
import { migrateDb } from "@/db/migrate";
import { documents, sectionHistory, sections } from "@/db/schema";
import { listDocumentHistory, listSectionHistory } from "@/lib/sectionHistory";

describe("historial de una norma en una consulta", () => {
  it("da lo mismo que pedir artículo por artículo: las 5 últimas, de la más nueva a la más vieja", () => {
    const db = openDb(":memory:");
    migrateDb(db);
    const doc = db.insert(documents).values({ kind: "ley", number: "1", year: 2000, title: "Ley 1", source: "manual" }).returning().get();
    const other = db.insert(documents).values({ kind: "ley", number: "2", year: 2000, title: "Ley 2", source: "manual" }).returning().get();
    const sec = (documentId: string, key: string, position: number) =>
      db.insert(sections).values({ documentId, level: "articulo", key, number: key, text: "t", position }).returning().get();
    const a = sec(doc.id, "1", 0), b = sec(doc.id, "2", 1), c = sec(doc.id, "3", 2), x = sec(other.id, "1", 0);
    const add = (s: { id: string; documentId: string }, n: number) => {
      for (let i = 0; i < n; i++) db.insert(sectionHistory).values({ sectionId: s.id, documentId: s.documentId, text: `v${i}`, savedAt: new Date(1_000_000 + i * 1000) }).run();
    };
    add(a, 7); add(b, 2); add(x, 3);
    const all = listDocumentHistory(db, doc.id);
    expect(all.get(a.id)).toEqual(listSectionHistory(db, a.id));
    expect(all.get(a.id)!.map((h) => h.text)).toEqual(["v6", "v5", "v4", "v3", "v2"]);
    expect(all.get(b.id)).toEqual(listSectionHistory(db, b.id));
    expect(all.has(c.id)).toBe(false);
    expect(all.has(x.id)).toBe(false);
  });
});
