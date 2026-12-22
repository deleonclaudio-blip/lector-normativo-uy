import { describe, expect, it } from "vitest";
import { openDb } from "@/db/client";
import { migrateDb } from "@/db/migrate";
import { courtKey } from "@/lib/courts";
import { judgmentSnippets, parseJudgmentQuery, saveJudgment, searchJudgments, suggestJudgments } from "@/lib/judgments";

function setup() {
  const db = openDb(":memory:");
  migrateDb(db);
  const J = [
    { court: "Suprema Corte de Justicia", judgmentNumber: "1234/2023", decidedAt: "2023-05-10", matter: "DERECHO PENAL", iue: "2-12345/2020", judges: "Dra. Elena Martínez (Redactora)", text: "VISTOS: autos «AA – Homicidio especialmente agravado – CASACIÓN PENAL». La legítima defensa no se configura." },
    { court: "Tribunal Apelaciones Penal 2º Tº", judgmentNumber: "87/2024", decidedAt: "2024-03-02", matter: "DERECHO PROCESAL PENAL", iue: "88-22/2017", text: "La defensa apela la prisión preventiva (art. 224 CPP)." },
    { court: "TAP 1°", judgmentNumber: "512", decidedAt: "2022-11-20", matter: "Penal", iue: "475-1001/2021", text: "Se confirma la condena por estafa." },
    { court: "SCJ", judgmentNumber: "1234/2021", decidedAt: "2021-02-01", matter: "Penal", iue: "9-9/2019", text: "Inconstitucionalidad de la Ley 19.889." },
  ];
  for (const j of J) saveJudgment(db, j);
  const find = (q: string) => searchJudgments(db, { q }).rows.map((r) => `${r.court} ${r.judgmentNumber}`);
  return { db, find };
}

describe("sede: nombre largo y abreviado", () => {
  it("dan la misma clave", () => {
    expect(courtKey("Tribunal Apelaciones Penal 2º Tº")).toBe("tap 2");
    expect(courtKey("TAP 2°")).toBe("tap 2");
    expect(courtKey("Tribunal de Apelaciones en lo Penal de 3er Turno")).toBe("tap 3");
    expect(courtKey("Suprema Corte de Justicia")).toBe(courtKey("SCJ"));
    expect(courtKey("Tribunal Apelaciones Penal 10º Tº")).toBe("tap 10");
    // abreviaturas y ordinales con punto
    expect(courtKey("Trib.Apel. Penal 1 T")).toBe("tap 1");
    expect(courtKey("Tribunal Apelaciones Civil 2ºTº")).toBe("tac 2");
    expect(courtKey("Tribunal de Apelaciones en lo Penal de 1er. Turno")).toBe("tap 1");
    expect(courtKey("Juzgado Letrado de Primera Instancia en lo Penal de 16º Turno")).toBe("jlp 16");
    expect(courtKey("Juzg.Letr. Penal 16 T")).toBe("jlp 16");
    expect(courtKey("Juzgado Letrado de Primera Instancia en lo Penal Especializado en Crimen Organizado de 2º Turno")).toBe("jlco 2");
    expect(courtKey("Tribunal de lo Contencioso Administrativo")).toBe("tca");
    // departamento o especialidad: otra sede
    expect(courtKey("Juzgado Letrado de Primera Instancia de Paysandú en lo Penal de 1er Turno")).toBe("jlp 1 paysandu");
    expect(courtKey("Juzgado Letrado de Primera Instancia en lo Penal de Adolescentes de 3º Turno")).toBe("jlp 3 adolescentes");
    // lo que no se reconoce queda casi igual, sin tildes ni signos
    expect(courtKey("Juzgado de Paz Departamental de Rivera de 2º Turno")).toBe("juzgado de paz departamental de rivera de 2 turno");
  });
});

describe("lo que se escribe para buscar una sentencia", () => {
  it("reconoce número, IUE y sede, y descarta el ruido", () => {
    const q = parseJudgmentQuery("Sentencia N° 87/24 IUE 88 - 22/2017 TAP 2º turno");
    expect(q.numbers).toEqual([{ num: "87", year: "2024" }]);
    expect(q.iues).toEqual(["88-22-2017"]);
    expect(q.courts).toEqual([{ key: "tap 2", exact: true }]);
    expect(q.words).toEqual(["turno"]);
  });
});

describe("búsqueda en Sentencias", () => {
  it("encuentra por número escrito de distintas formas", () => {
    const { find } = setup();
    expect(find("1234/2023")).toEqual(["Suprema Corte de Justicia 1234/2023"]);
    expect(find("Sentencia N° 1234/2023")).toEqual(["Suprema Corte de Justicia 1234/2023"]);
    expect(find("Nº 87/24")).toEqual(["Tribunal Apelaciones Penal 2º Tº 87/2024"]);
    // número cargado sin año: se reconoce con el año de la fecha
    expect(find("512/2022")).toEqual(["TAP 1° 512"]);
  });

  it("encuentra por IUE con cualquier separador", () => {
    const { find } = setup();
    for (const q of ["88-22/2017", "IUE 88-22/2017", "88-22-2017", "88 - 22 / 2017", "88-22"]) {
      expect(find(q), q).toEqual(["Tribunal Apelaciones Penal 2º Tº 87/2024"]);
    }
  });

  it("la sede vale abreviada o larga", () => {
    const { find } = setup();
    // la cargada como «SCJ» toma el nombre que la sede ya tenía en la base
    expect(find("SCJ 1234")).toEqual(["Suprema Corte de Justicia 1234/2023", "Suprema Corte de Justicia 1234/2021"]);
    expect(find("Suprema Corte 1234/2021")).toEqual(["Suprema Corte de Justicia 1234/2021"]);
    expect(find("TAP 2")).toEqual(["Tribunal Apelaciones Penal 2º Tº 87/2024"]);
    expect(find("TAP 1")).toEqual(["TAP 1° 512"]);
    expect(find("TAP").length).toBe(2);
  });

  it("busca palabras sin tildes en redactor, materia y texto", () => {
    const { find } = setup();
    expect(find("martinez")).toEqual(["Suprema Corte de Justicia 1234/2023"]);
    expect(find("homicidio")).toEqual(["Suprema Corte de Justicia 1234/2023"]);
    expect(find("legitima defensa")).toEqual(["Suprema Corte de Justicia 1234/2023"]);
    expect(find("prision preventiva TAP 2")).toEqual(["Tribunal Apelaciones Penal 2º Tº 87/2024"]);
    expect(find("homicidio TAP")).toEqual([]);
  });

  it("solo ruido no devuelve todas", () => {
    const { find } = setup();
    expect(find("sentencia")).toEqual([]);
  });

  it("el autocompletado usa la misma lógica", () => {
    const { db } = setup();
    expect(suggestJudgments(db, "SCJ 1234/2023").map((s) => s.title)).toEqual(["Sentencia N° 1234/2023 – Suprema Corte de Justicia"]);
  });

  it("no deja cargar dos veces la misma sentencia con la sede escrita de otra forma", () => {
    const { db } = setup();
    expect(() =>
      saveJudgment(db, { court: "Suprema Corte de Justicia", judgmentNumber: "1234/2021", decidedAt: "2021-02-01", text: "otra copia" }),
    ).toThrow(/Ya cargaste/);
  });

  it("muestra dónde aparecen las palabras buscadas", () => {
    const { db } = setup();
    const r = searchJudgments(db, { q: "TAP 2 prision preventiva" });
    const snip = judgmentSnippets(db, r.rows.map((x) => x.documentId), "TAP 2 prision preventiva", "[", "]");
    expect([...snip.values()][0]).toContain("[prisión] [preventiva]");
    expect(judgmentSnippets(db, r.rows.map((x) => x.documentId), "TAP 2", "[", "]").size).toBe(0);
  });
});
