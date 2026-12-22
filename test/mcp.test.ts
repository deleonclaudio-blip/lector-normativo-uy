import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { openDb } from "@/db/client";
import { migrateDb } from "@/db/migrate";
import { importNorm } from "@/lib/impo/import";
import { decodeImpoJson, parseImpoNorm } from "@/lib/impo/parse";
import { saveJudgment } from "@/lib/judgments";
import { handleRpc, validBearer, validKey } from "@/lib/mcp";
import { saveNote } from "@/lib/annotations";

const fixture = (name: string) => readFileSync(path.join(import.meta.dirname, "fixtures", name));

function setup() {
  const db = openDb(":memory:");
  migrateDb(db);
  importNorm(db, parseImpoNorm(decodeImpoJson(fixture("cpp-muestra.json"))), "https://www.impo.com.uy/bases/codigo-proceso-penal-2017/19293-2014");
  const id = saveJudgment(db, {
    court: "Tribunal Apelaciones Penal 2º Tº",
    judgmentNumber: "87/2024",
    decidedAt: "2024-03-02",
    iue: "88-22/2017",
    matter: "DERECHO PROCESAL PENAL",
    judges: "Dra. Elena Martínez",
    cpp: "2017",
    text: "La defensa apela la prisión preventiva. El riesgo de fuga no está acreditado. " + "x".repeat(50_000),
  });
  const call = (name: string, args: object) => {
    const r = handleRpc(db, { jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: args } }) as {
      result: { content: { text: string }[]; isError?: boolean };
    };
    return r.result;
  };
  return { db, id, call };
}

describe("conector de Claude", () => {
  it("la clave se compara exacta y solo como Bearer", () => {
    const t = "a".repeat(40);
    expect(validBearer(`Bearer ${t}`, t)).toBe(true);
    expect(validBearer(`bearer ${t}`, t)).toBe(true);
    expect(validBearer(`Bearer ${t}x`, t)).toBe(false);
    expect(validBearer(t, t)).toBe(false);
    expect(validBearer(null, t)).toBe(false);
    expect(validKey(new Headers({ "x-api-key": t }), t)).toBe(true);
    expect(validKey(new Headers({ "x-api-key": "otra" }), t)).toBe(false);
    expect(validKey(new Headers(), t)).toBe(false);
  });

  it("se presenta y lista solo herramientas de lectura", () => {
    const { db } = setup();
    const init = handleRpc(db, { jsonrpc: "2.0", id: 0, method: "initialize", params: { protocolVersion: "2025-06-18" } }) as {
      result: { protocolVersion: string };
    };
    expect(init.result.protocolVersion).toBe("2025-06-18");
    expect(handleRpc(db, { jsonrpc: "2.0", method: "notifications/initialized" })).toBeNull();
    const list = handleRpc(db, { jsonrpc: "2.0", id: 2, method: "tools/list" }) as { result: { tools: { name: string; annotations: { readOnlyHint: boolean } }[] } };
    expect(list.result.tools.map((t) => t.name)).toEqual(["buscar_sentencias", "leer_sentencia", "buscar_temas", "buscar_normas", "leer_articulo"]);
    // buscar_normas no tiene campos de sentencias
    const normas = (list.result.tools as unknown as { name: string; inputSchema: { properties: object } }[]).find((t) => t.name === "buscar_normas")!;
    expect(Object.keys(normas.inputSchema.properties)).toEqual(["consulta", "limite"]);
    expect(list.result.tools.every((t) => t.annotations.readOnlyHint)).toBe(true);
  });

  it("busca sentencias por número, IUE, sede o texto", () => {
    const { call, id } = setup();
    for (const q of ["Sentencia N° 87/24", "IUE 88-22/2017", "TAP 2", "riesgo de fuga", "martinez"]) {
      expect(call("buscar_sentencias", { consulta: q }).content[0].text, q).toContain(`id ${id}`);
    }
    expect(call("buscar_sentencias", { consulta: "riesgo de fuga" }).content[0].text).toContain("«");
    expect(call("buscar_sentencias", { consulta: "TAP 2", desde: "2025" }).content[0].text).toContain("Ninguna");
  });

  it("lee la sentencia completa por partes", () => {
    const { call, id } = setup();
    const p1 = call("leer_sentencia", { id }).content[0].text;
    expect(p1).toContain("IUE: 88-22/2017");
    expect(p1).toContain("CPP 2017");
    expect(p1).toContain("Parte 1 de 2");
    expect(call("leer_sentencia", { id, parte: 2 }).content[0].text).toContain("Parte 2 de 2");
    expect(call("leer_sentencia", { id: "no-existe" }).isError).toBe(true);
  });

  it("lee artículos con su fuente y fecha de copia, y no inventa los que faltan", () => {
    const { call } = setup();
    const a = call("leer_articulo", { referencia: "CPP 1" }).content[0].text;
    expect(a).toContain("art. 1");
    expect(a).toMatch(/texto según IMPO al \d{4}-\d{2}-\d{2}/);
    expect(a).toContain("impo.com.uy/bases/codigo-proceso-penal-2017/19293-2014/1");
    expect(call("leer_articulo", { referencia: "CPP 9999" }).content[0].text).toContain("No encontré");
    expect(call("buscar_normas", { consulta: "proceso" }).content[0].text).toContain("CPP");
  });

  it("no expone notas propias", () => {
    const { db, call, id } = setup();
    saveNote(db, { documentId: id, sectionKey: null, kind: "nota", body: "SECRETO-DEL-DUEÑO" } as never);
    for (const [n, a] of [["buscar_sentencias", { consulta: "SECRETO" }], ["leer_sentencia", { id }], ["buscar_normas", { consulta: "SECRETO" }]] as const) {
      expect(JSON.stringify(call(n, a))).not.toContain("SECRETO-DEL-DUEÑO");
    }
  });

  it("rechaza métodos y herramientas desconocidas", () => {
    const { db } = setup();
    expect(handleRpc(db, { jsonrpc: "2.0", id: 3, method: "resources/list" })).toMatchObject({ error: { code: -32601 } });
    expect(handleRpc(db, { jsonrpc: "2.0", id: 4, method: "tools/call", params: { name: "borrar" } })).toMatchObject({ error: { code: -32602 } });
  });

  it("con sede y palabras ordena por pertinencia dentro de esa sede, con fragmento", () => {
    const { db, call, id } = setup();
    const otro = saveJudgment(db, { court: "TAP 1°", judgmentNumber: "5/2024", decidedAt: "2024-06-01", text: "Prisión preventiva prisión preventiva prisión preventiva." });
    const r = call("buscar_sentencias", { consulta: "TAP 2 prisión preventiva" }).content[0].text;
    expect(r).toContain(`id ${id}`);
    expect(r).not.toContain(`id ${otro}`);
    expect(r).toContain("por pertinencia");
    expect(r).toMatch(/«[^»]*prisión[^»]*»/);
  });

  it("avisa si la fecha cargada no coincide con la del encabezado", () => {
    const { db, call } = setup();
    const x = saveJudgment(db, { court: "TAP 2°", judgmentNumber: "473/2025", decidedAt: "2025-09-17", text: "Sentencia Nº 473\n\nMontevideo, 10 de setiembre de 2025.\n\nVISTOS: ..." });
    expect(call("leer_sentencia", { id: x }).content[0].text).toContain("ATENCIÓN: la fecha registrada (17 de setiembre de 2025) no coincide con la del encabezado del texto (10 de setiembre de 2025)");
    const y = saveJudgment(db, { court: "TAP 2°", judgmentNumber: "474/2025", decidedAt: "2025-09-10", text: "Sentencia Nº 474\n\nMontevideo, 10 de setiembre de 2025.\n\nVISTOS: ..." });
    expect(call("leer_sentencia", { id: y }).content[0].text).not.toContain("ATENCIÓN");
    // y se pueden listar las que tienen la fecha a verificar, con o sin consulta
    const lista = call("buscar_sentencias", { fecha_dudosa: true }).content[0].text;
    expect(lista).toMatch(/^1 sentencia\(s\) coinciden/);
    expect(lista).toContain(x);
    expect(lista).not.toContain(y);
    expect(call("buscar_sentencias", { consulta: "TAP 2", fecha_dudosa: true }).content[0].text).toContain(x);
    expect(call("buscar_sentencias", { consulta: "VISTOS", fecha_dudosa: true }).content[0].text).not.toContain(y);
    expect(call("buscar_sentencias", {}).isError).toBe(true);
  });
  it("muestra el tipo y el resumen, y busca por el resumen", () => {
    const { db, call } = setup();
    const id = saveJudgment(db, {
      court: "Tribunal Apelaciones Penal 1º Tº",
      judgmentNumber: "473/2025",
      decidedAt: "2025-09-10",
      judgmentType: "interlocutoria",
      summary: "Se revoca la   prisión preventiva por falta de arraigo probado.",
      text: "Montevideo, 10 de setiembre de 2025. VISTOS: estos autos.",
    });
    const leida = call("leer_sentencia", { id }).content[0].text;
    expect(leida).toContain("Tipo: sentencia interlocutoria");
    expect(leida).toContain("Resumen (no es parte del fallo):\nSe revoca la prisión preventiva por falta de arraigo probado.");
    const lista = call("buscar_sentencias", { consulta: "arraigo" }).content[0].text;
    expect(lista).toContain(`id ${id}`);
    expect(lista).toContain("Sentencia interlocutoria N° 473/2025");
  });


  it("filtra por tipo y por tema, y lista los temas", () => {
    const { db, call } = setup();
    const resumen = "DERECHO PROCESAL PENAL → MEDIDAS CAUTELARES → PRISIÓN PREVENTIVA\nDERECHO PENAL → DE LAS PENAS → MONTO: REDUCCIÓN";
    const a = saveJudgment(db, { court: "TAP 1", judgmentNumber: "10/2025", decidedAt: "2025-05-01", judgmentType: "interlocutoria", summary: resumen, text: "Texto uno." });
    const b = saveJudgment(db, { court: "TAP 1", judgmentNumber: "11/2025", decidedAt: "2025-05-02", judgmentType: "definitiva", summary: resumen, text: "Texto dos." });
    const c = saveJudgment(db, { court: "TAP 1", judgmentNumber: "12/2025", decidedAt: "2025-05-03", judgmentType: "interlocutoria", summary: "DERECHO PENAL → HURTO", text: "Texto tres." });
    // sin tildes y en minúsculas
    const porTema = call("buscar_sentencias", { tema: "prision preventiva" }).content[0].text;
    expect(porTema).toContain(`id ${a}`);
    expect(porTema).toContain(`id ${b}`);
    expect(porTema).not.toContain(`id ${c}`);
    const ambos = call("buscar_sentencias", { tema: "prisión preventiva", tipo: "interlocutoria" }).content[0].text;
    expect(ambos).toContain(`id ${a}`);
    expect(ambos).not.toContain(`id ${b}`);
    // con palabras del texto, dentro del tema
    const conPalabra = call("buscar_sentencias", { consulta: "dos", tema: "preventiva" }).content[0].text;
    expect(conPalabra).toContain(`id ${b}`);
    expect(conPalabra).not.toContain(`id ${a}`);
    const temas = call("buscar_temas", { consulta: "preventiva" }).content[0].text;
    expect(temas).toContain("- MEDIDAS CAUTELARES → PRISIÓN PREVENTIVA (2)");
    expect(call("buscar_temas", { consulta: "monto" }).content[0].text).toContain("- DE LAS PENAS → MONTO (2)");
    expect(call("buscar_sentencias", {}).isError).toBe(true);
  });
});

