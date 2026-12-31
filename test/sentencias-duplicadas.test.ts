import { describe, expect, it } from "vitest";
import { openDb } from "@/db/client";
import { migrateDb } from "@/db/migrate";
import { getJudgment, listJudgments, saveJudgment } from "@/lib/judgments";
import { judgmentNumberKey, judgmentType } from "@/lib/judgmentType";

const setup = () => {
  const db = openDb(":memory:");
  migrateDb(db);
  const guardar = (judgmentNumber: string, o: Partial<Parameters<typeof saveJudgment>[1]> = {}) =>
    saveJudgment(db, { court: "TAP 2°", judgmentNumber, decidedAt: "2023-05-10", text: "VISTOS: para sentencia definitiva.", ...o });
  return { db, guardar };
};
const INTER = "VISTOS: para sentencia interlocutoria.";

describe("número de sentencia", () => {
  const k = (n: string, f = "2023-05-10") => judgmentNumberKey(n, f).key;
  it("la misma con o sin año, ceros, puntos, espacios o «N°»", () => {
    for (const n of ["87", "87/2023", "087/2023", "87/23", " 87 / 2023 ", "N° 87/2023", "nro. 87", "Nº87", "87//2023", "i87/2023", "I 87"]) expect(k(n), n).toBe("87|2023");
    expect(k("1.234/2023")).toBe(k("1234"));
  });
  it("otro número, otro año o «bis» son otra", () => {
    for (const n of ["88", "187", "870", "87/2022", "87 bis", "87-1/2023", "8/7/2023"]) expect(k(n), n).not.toBe("87|2023");
    expect(k("87bis/2023")).toBe(k("87/2023 Bis"));
    expect(k("87/2023", "2024-02-01")).toBe("87|2023"); // manda el año del número
    expect(k("87", "2024-02-01")).toBe("87|2024");
  });
});

describe("tipo de sentencia", () => {
  const t = (text: string, n = "87/2023") => judgmentType(n, "2023-05-10", text);
  it("según lo que dice de sí misma", () => {
    expect(t("VISTOS: para sentencia definitiva de segunda instancia")).toBe("definitiva");
    expect(t("Vistos para\n\ninterlocutoria")).toBe("interlocutoria");
    expect(t("Sentencia Interlocutoria Nº 87. VISTOS")).toBe("interlocutoria");
    expect(t("cualquier texto", "i87/2023")).toBe("interlocutoria");
    expect(t("VISTOS: para interlocutoria con fuerza de definitiva")).toBe("interlocutoria");
  });
  it("no la confunde con la sentencia recurrida", () => {
    expect(t("Apelación contra la sentencia interlocutoria N° 12/2022 del juzgado")).toBeNull();
    expect(t("VISTOS: para sentencia definitiva, apelada la interlocutoria N° 870")).toBe("definitiva");
  });
});

describe("sentencias duplicadas", () => {
  it("«87» y «87/2023» del mismo tribunal son la misma, en cualquier orden", () => {
    for (const [a, b] of [["87", "87/2023"], ["87/2023", "87"]]) {
      const { db, guardar } = setup();
      guardar(a);
      expect(() => guardar(b, { court: "Tribunal Apelaciones Penal 2º Tº" })).toThrow("Ya cargaste la sentencia N° 87/2023 de TAP 2°.");
      expect(listJudgments(db)).toHaveLength(1);
    }
  });

  it("otro tribunal, año o tipo: se guardan las dos", () => {
    const { db, guardar } = setup();
    guardar("87/2023");
    guardar("87/2023", { court: "TAP 1°" });
    guardar("87", { decidedAt: "2024-05-10" });
    guardar("87", { text: INTER });
    expect(listJudgments(db)).toHaveLength(4);
    expect(() => guardar("i87/2023", { text: "sin datos" })).toThrow(/Ya cargaste/); // la interlocutoria ya estaba
  });

  it("si no se sabe el tipo, avisa cómo distinguirlas", () => {
    const { db, guardar } = setup();
    guardar("87/2023");
    expect(() => guardar("87", { text: "Texto sin tipo" })).toThrow(/poné una «i» delante/);
    guardar("i87", { text: "Texto sin tipo" });
    expect(listJudgments(db)).toHaveLength(2);
  });

  it("la «i» de la BJN es otra numeración: con otra fecha son dos; con la misma fecha y tipo, una", () => {
    const { db, guardar } = setup();
    guardar("i299/2023", { text: INTER });
    guardar("299/2023", { text: INTER, decidedAt: "2023-09-19" });
    expect(listJudgments(db)).toHaveLength(2);
    expect(() => guardar("299", { text: INTER })).toThrow(/Ya cargaste/);
  });

  it("dos que ya coincidían en la base se pueden seguir editando, sin unirlas", () => {
    const { db, guardar } = setup();
    guardar("87/2023");
    const id = guardar("88/2023");
    db.$client.prepare("update judgments set judgment_number = '87' where document_id = ?").run(id); // cargada antes de esta regla
    guardar("87", { documentId: id, matter: "Penal" });
    expect(getJudgment(db, id)?.matter).toBe("Penal");
    expect(listJudgments(db)).toHaveLength(2);
  });

  it("al editar: rechaza convertirla en otra ya cargada y no cambia nada; guardarla igual a sí misma se puede", () => {
    const { db, guardar } = setup();
    guardar("87/2023");
    const id = guardar("88/2023");
    expect(() => guardar("87", { documentId: id })).toThrow("Ya hay otra ficha de la sentencia N° 87/2023");
    expect(getJudgment(db, id)?.judgmentNumber).toBe("88/2023");
    guardar("88", { documentId: id, matter: "Penal" });
    expect(getJudgment(db, id)).toMatchObject({ judgmentNumber: "88", matter: "Penal" });
    guardar("87", { documentId: id, text: INTER });
    expect(getJudgment(db, id)?.judgmentNumber).toBe("87");
  });
});
