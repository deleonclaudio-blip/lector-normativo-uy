import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { openDb } from "@/db/client";
import { migrateDb } from "@/db/migrate";
import { importNorm } from "@/lib/impo/import";
import { decodeImpoJson, parseImpoNorm } from "@/lib/impo/parse";
import { saveJudgment, searchJudgments } from "@/lib/judgments";
import { citeCountsForNorm, citeTargetFor, parseArticleRef, startJudgmentCitationIndex, staleJudgmentIds } from "@/lib/judgmentCitations";
import { handleRpc } from "@/lib/mcp";

const fixture = (name: string) => readFileSync(path.join(import.meta.dirname, "fixtures", name));

function setup() {
  const db = openDb(":memory:");
  migrateDb(db);
  importNorm(db, parseImpoNorm(decodeImpoJson(fixture("cpp-muestra.json"))), "https://www.impo.com.uy/bases/codigo-proceso-penal-2017/19293-2014");
  const cpp = db.$client.prepare("select id from documents where short_title = 'CPP'").pluck().get() as string;
  const a = saveJudgment(db, {
    court: "TAP 1",
    judgmentNumber: "1/2024",
    decidedAt: "2024-03-01",
    cpp: "2017",
    judgmentType: "definitiva",
    text: "Se aplica el art. 266 del CPP y los arts. 81 bis y 179 del CPP. Se reitera el art. 266 del CPP.",
  });
  // causa sin código indicado, de 2015: «CPP» es el de 1980 (no cuenta para el de 2017)
  const b = saveJudgment(db, { court: "TAP 1", judgmentNumber: "2/2015", decidedAt: "2015-03-01", text: "Conforme al art. 266 del CPP." });
  const c = saveJudgment(db, {
    court: "TAP 2",
    judgmentNumber: "3/2024",
    decidedAt: "2024-05-01",
    cpp: "2017",
    judgmentType: "interlocutoria",
    text: "Según el artículo 266 del Código del Proceso Penal, se confirma.",
  });
  const call = (name: string, args: object) =>
    (handleRpc(db, { jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: args } }) as { result: { content: { text: string }[]; isError?: boolean } }).result;
  return { db, cpp, a, b, c, call };
}

describe("qué sentencias citan cada artículo", () => {
  it("cuenta por artículo, distingue el CPP de 1980 por la fecha y filtra la lista", () => {
    const { db, cpp, a, b, c } = setup();
    const counts = citeCountsForNorm(db, cpp);
    expect(counts.get("266")).toBe(2); // a y c; b es del CPP de 1980
    expect(counts.get("81 bis")).toBe(1);
    expect(counts.get("179")).toBe(1);
    expect(counts.get("1")).toBeUndefined();
    const t = citeTargetFor(db, cpp, "266")!;
    expect(t.label).toMatch(/art\. 266$/);
    expect(t.href).toMatch(new RegExp(`^/doc/${cpp}#art-266$`));
    const ids = (f: Parameters<typeof searchJudgments>[1]) => searchJudgments(db, f).rows.map((r) => r.documentId).sort();
    expect(ids({ cites: t })).toEqual([a, c].sort());
    expect(ids({ cites: t, type: "interlocutoria" })).toEqual([c]);
    expect(ids({ cites: t })).not.toContain(b);
  });

  it("al editar una sentencia se rehacen sus citas; las viejas se indexan en segundo plano", async () => {
    const { db, cpp, a } = setup();
    saveJudgment(db, { documentId: a, court: "TAP 1", judgmentNumber: "1/2024", decidedAt: "2024-03-01", cpp: "2017", text: "Ya no cita nada." });
    expect(citeCountsForNorm(db, cpp).get("81 bis")).toBeUndefined();
    // como si las sentencias se hubieran cargado antes de existir el índice
    db.$client.prepare("delete from citation_index_state where document_id in (select id from documents where kind = 'sentencia')").run();
    db.$client.prepare("delete from judgment_citations").run();
    expect(staleJudgmentIds(db)).toHaveLength(3);
    await startJudgmentCitationIndex(db, 2);
    expect(staleJudgmentIds(db)).toHaveLength(0);
    expect(citeCountsForNorm(db, cpp).get("266")).toBe(1);
  });

  it("el conector busca por artículo citado", () => {
    const { db, a, b, c, call } = setup();
    for (const ref of ["art. 266 del CPP", "CPP 266", "266 CPP", "artículo 266 del Código del Proceso Penal"]) expect(parseArticleRef(db, ref)?.article).toBe("266");
    const r = call("buscar_sentencias", { articulo: "art. 266 del CPP" }).content[0].text;
    expect(r).toContain(`id ${a}`);
    expect(r).toContain(`id ${c}`);
    expect(r).not.toContain(`id ${b}`);
    expect(r).toContain("cita detectada");
    const r2 = call("buscar_sentencias", { articulo: "CPP 266", tipo: "interlocutoria" }).content[0].text;
    expect(r2).toContain(`id ${c}`);
    expect(r2).not.toContain(`id ${a}`);
    expect(call("buscar_sentencias", { articulo: "art. 5 de la Ley 99.999" }).isError).toBe(true);
    // al leer el artículo, Claude ve la jurisprudencia de la base
    const art = call("leer_articulo", { referencia: "CPP 266" }).content[0].text;
    expect(art).toMatch(/Jurisprudencia en CADEF: 2 sentencia\(s\)/);
    expect(art.indexOf(`id ${c}`)).toBeLessThan(art.indexOf(`id ${a}`)); // más reciente primero
    expect(art).not.toContain(`id ${b}`);
    expect(call("leer_articulo", { referencia: "CPP 1" }).content[0].text).toContain("ninguna sentencia de la base cita");
    // la sugerencia que da el conector la entiende el mismo conector
    expect(parseArticleRef(db, "art. 266 del CPP")?.article).toBe("266");
  });
});
