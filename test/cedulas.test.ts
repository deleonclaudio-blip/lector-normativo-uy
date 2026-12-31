import { describe, expect, it } from "vitest";
import { openDb } from "@/db/client";
import { migrateDb } from "@/db/migrate";
import { aplicarCedulas, planCedulas } from "@/lib/cedulasBase";
import { digitoValido, dudosos, enmascararCedulas } from "@/lib/cedulas";
import { saveJudgment } from "@/lib/judgments";

// Todos los números son inventados.
const OK = "9.876.543-8";
const MAL = "9.876.543-1";
const m = (t: string) => enmascararCedulas(t).texto;

describe("dígito verificador", () => {
  it("distingue válidos de inválidos, con o sin separadores", () => {
    for (const n of [OK, "98765438", "9.999.999-9"]) expect(digitoValido(n)).toBe(true);
    for (const n of [MAL, "98765431", "0.000.000-0", "123456789"]) expect(digitoValido(n)).toBe(false);
  });
});

describe("qué se enmascara", () => {
  it("a) 1.234.567-8 con dígito válido, sin referencia", () => {
    expect(enmascararCedulas(`compareció AA, ${OK}, de 40 años`)).toEqual({ texto: "compareció AA, [cédula], de 40 años", tipos: ["formato con dígito válido"] });
    expect(m("AA (9.876.543 – 8).")).toBe("AA ([cédula]).");
    expect(m(`AA, ${MAL}, declara`)).toBe(`AA, ${MAL}, declara`); // el dígito no cierra y no hay referencia
  });
  it.each([
    `C.I. ${OK}`, `C.I. ${MAL}`, `C.I ${MAL}`, `C. I. ${MAL}`, `CI ${MAL}`, `CI: 9876543`, `ci. 987654`, `C.I.:98765431`, `C.I. Nº ${MAL}`, `C.I. n° 9.876.543`,
    `cédula ${MAL}`, `cedula de identidad ${MAL}`, `Cédula de Identidad Nº ${MAL}`, `CÉDULA DE IDENTIDAD número 9876543-1`, `cédula de identidad uruguaya nro. 987.654`,
    `céd. ${MAL}`, `documento de identidad No. ${MAL}`, `titular de la cédula de identidad N.º ${MAL}`, `cédula de identidad de BB, ${MAL}`, `cédula de BB 9876543`, `documento de identidad de la República, no 9876543`, `cédulas de identidad, según dijo, n° 98765431`, `C.I. 9 876 543-1`, `C.I. 9.876.543.1`, `C.I. 9.876.543/1`,
  ])("b) con referencia, aunque el dígito no cierre: %s", (t) => {
    const r = enmascararCedulas(`AA, ${t}, domiciliado`);
    expect(r.tipos).toHaveLength(1);
    expect(r.texto).toMatch(/\[cédula\], domiciliado$/);
    expect(r.texto).not.toMatch(/\d/);
  });
  it.each([
    "C.1. 9.876.543-1", "C.1 9876.543-1", "C.l. 9.876.543-1", "C1 9876543-1", "Cl. 9.876.543/1", "c. 1. 9.876.543.1", "C.1.9.876.543-1", "C.1. 987.654-1", "C.1. 9,876,543-1",
    "C.I. 9876.543-1", "C.I. 9.876543-1", "C.I. 9,876,543-1", "cédula nº 9.876,543.1", "cédula de identidad 9,876.543/1",
  ])("«C.I.» mal escrito, o puntos que faltan o son comas: %s", (t) => {
    const r = enmascararCedulas(`AA, ${t}, domiciliado`);
    expect(r.tipos).toEqual(["con referencia, dígito que no cierra"]);
    expect(r.texto).toMatch(/\[cédula\], domiciliado$/);
    expect(r.texto).not.toMatch(/\d{3}/);
  });
  it("varias cédulas tras una sola referencia", () => {
    expect(m(`cédulas de identidad ${MAL}, 9.111.222-3 y 9.222.333-4 respectivamente`)).toBe("cédulas de identidad [cédula], [cédula] y [cédula] respectivamente");
  });
  it("clasifica por tipo", () => {
    expect(enmascararCedulas(`C.I. ${OK}; C.I. ${MAL}; C.I. 9.876.543. Además, ${OK}`).tipos.sort()).toEqual([
      "con referencia, dígito que no cierra", "con referencia, dígito válido", "con referencia, sin dígito", "formato con dígito válido",
    ]);
  });
  it("aplicarlo dos veces no cambia nada más", () => {
    const una = m(`C.I. ${OK}, 150.000 pesos; cédula ${MAL}; el 12/03/2019 a fs. 123456`);
    expect(m(una)).toBe(una);
  });
});

describe("qué no se toca", () => {
  it.each([
    "IUE 2-12345/2020", "IUE: 98-765/2019", "IUE 100-123456/2018", "ficha 123-456/2017", "cédula de notificación, IUE 2-123456/2020", "cédula (IUE 2-12345/2020)",
    "el 12/03/2019", "cédula de identidad expedida el 12/03/2019", "C.I. vencida el 12.03.2019", "2019-03-12",
    "$ 1.234.567", "$ 9.876.543-8", "U$S 150.000", "la suma de 9.876.543 pesos", "9.876.543,50", "presentó su cédula y pagó $ 150.000", "cédula y 150.000 pesos", "cédula y abonó 150.000", "cédula de BB del 12.03.2019",
    "art. 5 C.1. 1.234", "apartado C.1. 123.456", "apartado C.1. 9876543", "C.1. 9.876.543", "C.l. 987654", "C1 98765431", "C.1. la causa 9.876.543-1", "C.1. nº 9.876.543-1", "inc.1. 9876543-1",
    "$ 1,234,567", "cédula y pagó 1,234,567", "cédula 1,234,567", "cédulas 101, 102, 103", "C.1. $ 9.876.543,50", "9,876,543-8", "9876.543-8", "9.876543-8",
    "C.1. IUE 2-12345/2020", "C.1. 2-12345/2020", "C.1. 123-456/2020", "C.1. fs. 123456", "C.1. fojas 987654-5", "C.1. Ley 19.889", "C.1. 12/03/2019", "C.1. 12.03.2019", "C.1. 9.876.543-1/2020", "C.I. 2-12345/2020",
    "fs. 123-456", "fojas 1234 a 1238", "a fs. 987654", "cédula de identidad (fs. 123-456)", "cédula de fs. 987654", "cédula a fojas 123456",
    "Ley 19.889", "Ley Nº 19.293", "Decreto-Ley 14.294", "Decreto 500/991", "artículos 310 a 312", "Ley 19.889 de 9.7.2020",
    "sentencia 123/2021", "9876543", "98765438", "teléfono 099 123 456", "la CIDH 123456", "CIA 987654", "crucial 987654", "9.876.543-81", "19.876.543-8", "9.876.543-8/2020",
  ])("%s", (t) => {
    expect(enmascararCedulas(`Que ${t} según consta.`)).toEqual({ texto: `Que ${t} según consta.`, tipos: [] });
  });
});

describe("para revisar a mano", () => {
  it("cuenta otros formatos con dígito válido y referencias que no se taparon, sin tocarlos", () => {
    expect(m("AA 9876543-8")).toBe("AA 9876543-8");
    expect(dudosos("AA 9876543-8").otroFormatoValido).toBe(1);
    expect(dudosos("AA 9876543-1, 2-12345/2020, $ 9.876.543").otroFormatoValido).toBe(0);
    expect(dudosos(m("cédula de identidad de BB, hijo de CC, 987.654")).referenciaSinTapar).toBe(1);
    expect(dudosos(m(`C.I. ${OK}`))).toEqual({ otroFormatoValido: 0, formatoInvalido: 0, referenciaSinTapar: 0 });
    expect(dudosos(m(`AA, ${MAL}`)).formatoInvalido).toBe(1);
  });
});

describe("al guardar", () => {
  const S = { court: "Tribunal de prueba 1º", judgmentNumber: "7/2020", decidedAt: "2020-05-05", iue: "2-12345/2019", sourceUrl: "https://bjn.poderjudicial.gub.uy/?sentencia=x", text: `AA, C.I. ${MAL}.\nBB, ${OK}. IUE 2-12345/2019, Ley 19.293.` };
  const setup = () => {
    const db = openDb(":memory:");
    migrateDb(db);
    const textos = () => db.$client.prepare("select text from sections").pluck().all();
    const hay = (q: string) => db.$client.prepare("select count(*) from sections_fts where sections_fts match ?").pluck().get(q);
    return { db, textos, hay };
  };
  const LIMPIO = "AA, C.I. [cédula].\n\nBB, [cédula]. IUE 2-12345/2019, Ley 19.293.";
  it("guarda y edita sin la cédula, tampoco en el índice de búsqueda", () => {
    const { db, textos, hay } = setup();
    const id = saveJudgment(db, S);
    expect(textos()).toEqual([LIMPIO]);
    expect(hay('"876"')).toBe(0);
    saveJudgment(db, { ...S, documentId: id });
    expect(textos()).toEqual([LIMPIO]);
    expect(db.$client.prepare("select iue from judgments").pluck().get()).toBe("2-12345/2019");
  });
  it("volver a importar no restaura la cédula ni duplica la sentencia", () => {
    const { db, textos } = setup();
    saveJudgment(db, S);
    expect(() => saveJudgment(db, S)).toThrow(/Ya cargaste/);
    expect(textos()).toEqual([LIMPIO]);
    expect(db.$client.prepare("select count(*) from documents").pluck().get()).toBe(1);
  });
});

describe("corregir lo ya guardado", () => {
  const TEXTO = `AA, C.I. ${MAL}, y BB, ${OK}. IUE 2-12345/2019.`;
  const setup = () => {
    const db = openDb(":memory:");
    migrateDb(db);
    const c = db.$client;
    const id = saveJudgment(db, { court: "Tribunal de prueba 1º", judgmentNumber: "7/2020", decidedAt: "2020-05-05", text: "x" });
    const limpia = saveJudgment(db, { court: "Tribunal de prueba 1º", judgmentNumber: "8/2020", decidedAt: "2020-05-05", text: "Sin números." });
    c.prepare("update sections set text = ? where document_id = ?").run(TEXTO, id); // como quedó antes de este cambio
    const sec = c.prepare("select id from sections where document_id = ?").pluck().get(id);
    c.prepare("insert into section_history (id, section_id, document_id, text, saved_at) values ('h', ?, ?, ?, 1)").run(sec, id, TEXTO);
    c.prepare("insert into notes (id, document_id, kind, body, created_at, updated_at) values ('n', ?, 'nota', ?, 1, 1)").run(id, `Mi nota: C.I. ${OK}`);
    return { c, id, limpia };
  };
  it("la simulación cuenta sin escribir", () => {
    const { c, id } = setup();
    const antes = c.prepare("select total_changes()").pluck().get();
    const p = planCedulas(c);
    expect(p.cambios.map((x) => [x.tabla, x.documentId, x.tipos.length])).toEqual([["sections", id, 2], ["section_history", id, 2]]);
    expect(p.soloContar).toEqual({ "notes.body": { filas: 1, numeros: 1 } });
    expect(c.prepare("select total_changes()").pluck().get()).toBe(antes);
  });
  it("corrige texto, historial e índice; no toca notas ni las demás sentencias; repetirlo no cambia nada", () => {
    const { c, id, limpia } = setup();
    const otra = () => c.prepare("select * from sections where document_id = ?").get(limpia);
    const antes = otra();
    aplicarCedulas(c);
    const limpio = "AA, C.I. [cédula], y BB, [cédula]. IUE 2-12345/2019.";
    expect(c.prepare("select text from sections where document_id = ?").pluck().get(id)).toBe(limpio);
    expect(c.prepare("select text from section_history").pluck().get()).toBe(limpio);
    expect(c.prepare("select body from notes").pluck().get()).toBe(`Mi nota: C.I. ${OK}`);
    expect(c.prepare("select count(*) from sections_fts where sections_fts match '\"876\"'").pluck().get()).toBe(0);
    expect(otra()).toEqual(antes);
    expect(planCedulas(c).cambios).toEqual([]);
    expect(aplicarCedulas(c).cambios).toEqual([]);
  });
  it("si algo falla a mitad de camino no queda nada a medias", () => {
    const { c, id } = setup();
    c.exec("create trigger falla before update on section_history begin select raise(abort, 'falla'); end");
    expect(() => aplicarCedulas(c)).toThrow(/falla/);
    expect(c.prepare("select text from sections where document_id = ?").pluck().get(id)).toBe(TEXTO);
  });
});
