import { describe, expect, it } from "vitest";
import { openDb } from "@/db/client";
import { migrateDb } from "@/db/migrate";
import { applyCourtMerge, courtGroups, lastCourtMerge, undoCourtMerge } from "@/lib/courtMerge";
import { saveJudgment } from "@/lib/judgments";

function setup() {
  const db = openDb(":memory:");
  migrateDb(db);
  const c = db.$client;
  // se cargan con el nombre tal cual (como quedaron en la base antes de unificar)
  const add = (court: string, num: string, year = 2024) => {
    const id = saveJudgment(db, { court: `X${num}${year}`, judgmentNumber: num, decidedAt: `${year}-03-01`, text: `Texto ${num}.` });
    c.prepare("update judgments set court = ? where document_id = ?").run(court, id);
    c.prepare("update documents set number = ?, title = ?, short_title = ? where id = ?").run(`${court} ${num}`, `Sentencia N° ${num} – ${court}`, `${court} ${num}`, id);
    return id;
  };
  const court = (id: string) => (c.prepare("select court from judgments where document_id = ?").get(id) as { court: string }).court;
  const title = (id: string) => (c.prepare("select title from documents where id = ?").get(id) as { title: string }).title;
  return { db, add, court, title };
}

describe("unificar nombres de sedes", () => {
  it("propone el nombre más usado, deja aparte las ambiguas y las de otro departamento", () => {
    const { db, add } = setup();
    add("Tribunal Apelaciones Penal 1º Tº", "1/2024");
    add("Tribunal Apelaciones Penal 1º Tº", "2/2024");
    add("Trib.Apel. Penal 1 T", "3/2024");
    add("Juzgado Letrado de Primera Instancia en lo Penal de 1º Turno", "4/2024");
    add("Juzgado Letrado de Primera Instancia de Paysandú en lo Penal de 1º Turno", "5/2024");
    add("Tribunal de Apelaciones en lo Penal", "6/2024"); // sin turno: no se sabe cuál
    add("TAP", "7/2024");
    const { groups, conflicts } = courtGroups(db);
    expect(groups).toEqual([
      {
        key: "tap 1",
        name: "Tribunal Apelaciones Penal 1º Tº",
        variants: [
          { court: "Tribunal Apelaciones Penal 1º Tº", n: 2 },
          { court: "Trib.Apel. Penal 1 T", n: 1 },
        ],
        renamed: 1,
      },
    ]);
    expect(conflicts).toEqual([]);
  });

  it("aplica, no toca las repetidas, y se puede deshacer", () => {
    const { db, add, court, title } = setup();
    const a = add("Tribunal Apelaciones Penal 1º Tº", "1/2024");
    add("Tribunal Apelaciones Penal 1º Tº", "2/2024");
    const b = add("Trib.Apel. Penal 1 T", "3/2024");
    // la misma sentencia cargada dos veces con nombres distintos
    const d1 = add("Tribunal Apelaciones Penal 1º Tº", "9/2024");
    const d2 = add("Trib.Apel. Penal 1 T", "9/2024");
    expect(courtGroups(db).conflicts).toEqual([
      { key: "tap 1", judgmentNumber: "9/2024", year: 2024, items: expect.arrayContaining([{ documentId: d1, court: expect.any(String) }, { documentId: d2, court: "Trib.Apel. Penal 1 T" }]) },
    ]);
    const r = applyCourtMerge(db);
    expect(r).toMatchObject({ renamed: 1, skipped: 2 });
    expect(court(b)).toBe("Tribunal Apelaciones Penal 1º Tº");
    expect(title(b)).toBe("Sentencia N° 3/2024 – Tribunal Apelaciones Penal 1º Tº");
    expect(court(d2)).toBe("Trib.Apel. Penal 1 T");
    expect(court(a)).toBe("Tribunal Apelaciones Penal 1º Tº");
    // nuevas con otra forma de escribir la sede: toman el nombre existente
    const n = saveJudgment(db, { court: "TAP 1°", judgmentNumber: "50/2024", decidedAt: "2024-05-01", text: "Nueva." });
    expect(court(n)).toBe("Tribunal Apelaciones Penal 1º Tº");
    const last = lastCourtMerge(db)!;
    expect(last.count).toBe(1);
    expect(undoCourtMerge(db, last.batchId)).toBe(1);
    expect(court(b)).toBe("Trib.Apel. Penal 1 T");
    expect(title(b)).toBe("Sentencia N° 3/2024 – Trib.Apel. Penal 1 T");
    expect(lastCourtMerge(db)).toBeNull();
  });
});
