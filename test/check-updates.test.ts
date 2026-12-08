import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { openDb } from "@/db/client";
import { migrateDb } from "@/db/migrate";
import { notes, sections } from "@/db/schema";
import { diffNorm, hasChanges } from "@/lib/impo/diff";
import { importNorm } from "@/lib/impo/import";
import { decodeImpoJson, parseImpoNorm } from "@/lib/impo/parse";
import { STALE_DAYS, staleDays } from "@/lib/stale";
import { and, eq } from "drizzle-orm";

const CPP_URL = "https://www.impo.com.uy/bases/codigo-proceso-penal-2017/19293-2014";
const parsed = parseImpoNorm(decodeImpoJson(readFileSync(path.join(import.meta.dirname, "fixtures", "cpp-muestra.json"))));

describe("diffNorm (npm run check-updates)", () => {
  it("sin cambios no informa nada y no escribe", () => {
    const db = openDb(":memory:");
    migrateDb(db);
    const { documentId } = importNorm(db, parsed, CPP_URL);
    const before = JSON.stringify(db.select().from(sections).all());
    const d = diffNorm(db, documentId, parsed);
    expect(hasChanges(d)).toBe(false);
    expect(JSON.stringify(db.select().from(sections).all())).toBe(before);
  });

  it("lista artículos cambiados, nuevos y desaparecidos, y avisa si tienen notas tuyas", () => {
    const db = openDb(":memory:");
    migrateDb(db);
    const { documentId } = importNorm(db, parsed, CPP_URL);
    const a1 = db.select().from(sections).where(and(eq(sections.documentId, documentId), eq(sections.key, "art:1"))).get()!;
    db.insert(notes).values({ documentId, sectionId: a1.id, body: "Mi nota" }).run();

    const arts = parsed.items.filter((i) => i.level === "articulo");
    const gone = arts[arts.length - 1];
    const changed = {
      ...parsed,
      items: [
        ...parsed.items
          .filter((i) => i.key !== gone.key)
          .map((i) => (i.key === "art:1" ? { ...i, sourceNotes: "Derogado/s por: Ley Nº 99.999 de 01/01/2026 artículo 1." } : i)),
        { ...arts[0], key: "art:9999", number: "9999", position: 99999 },
      ],
    };
    const d = diffNorm(db, documentId, changed);
    expect(d.changed).toEqual(["1"]);
    expect(d.added).toEqual(["9999"]);
    expect(d.missing).toEqual([gone.number]);
    expect(d.withNotes).toEqual(["1"]);
  });
});

describe("staleDays", () => {
  const now = new Date("2026-12-08T12:00:00Z");
  it(`marca textos de más de ${STALE_DAYS} días`, () => {
    expect(staleDays(new Date("2026-11-01T00:00:00Z"), now)).toBeNull();
    expect(staleDays(new Date("2026-08-01T00:00:00Z"), now)).toBe(129);
    expect(staleDays(null, now)).toBeNull();
  });
});
