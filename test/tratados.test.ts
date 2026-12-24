import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { openDb } from "@/db/client";
import { migrateDb } from "@/db/migrate";
import { detectCitations, findDocument, targetKey } from "@/lib/citations";
import { decodeImpoJson } from "@/lib/impo/parse";
import { parseTreaty, splitTreatyText } from "@/lib/impo/treaty";
import { lawUrlCandidates, pendingBatchItems, readBatch, startImpoBatch, topUnloadedLaws, treatyStatus } from "@/lib/impoBatch";
import { startImpoRevision } from "@/lib/impoRevision";

const URL = "https://www.impo.com.uy/bases/leyes-internacional/15737-1985";
const bytes = readFileSync(path.join(import.meta.dirname, "fixtures", "tratado-muestra.json"));
const fetcher = async (u: string) => {
  if (u === URL) return new Uint8Array(bytes);
  throw new Error("IMPO respondió 404");
};

describe("tratados de IMPO", () => {
  it("separa la página en instrumentos y artículos, con capítulos y epígrafes", () => {
    const [cadh, pidcp, ...rest] = parseTreaty(decodeImpoJson(bytes) as never, URL);
    expect(rest).toEqual([]);
    expect([cadh.shortTitle, cadh.number, cadh.year, cadh.kind]).toEqual(["CADH", "15737-1985", 1985, "otro"]);
    expect(cadh.sourceLegend).toContain("Ley Nº 15.737");
    const a1 = cadh.items.find((i) => i.key === "art:1")!;
    expect(a1.heading).toBe("Obligación de Respetar los Derechos");
    expect(a1.parentKey).toBe("h:PARTE I|CAPITULO I");
    expect(cadh.items.find((i) => i.key === "art:3")!.text).toBe("Toda persona tiene derecho al reconocimiento de su personalidad jurídica");
    expect(cadh.items.find((i) => i.key === "h:PARTE I|CAPITULO II")!.heading).toBe("Derechos civiles y políticos");
    expect(cadh.items[0]).toMatchObject({ key: "preambulo", heading: "Preámbulo" });
    // el título del Pacto no queda pegado al art. 3 de la Convención; «Artículo I» es el 1
    expect([pidcp.shortTitle, pidcp.number]).toEqual(["PIDCP", "15737-1985/3"]);
    expect(pidcp.items.filter((i) => i.level === "articulo" && i.number).map((i) => i.number)).toEqual(["1", "2", "3"]);
    expect(pidcp.items.find((i) => i.key === "preambulo")!.text).toContain("Los Estados Partes en el presente Pacto");
  });

  it("no toma un índice inicial ni menciones de artículos como encabezados", () => {
    const raw = ["Capítulo I", " Artículo 1      Ámbito", " Artículo 2      Alcance", "", "TEXTO", "", "Artículo 1", "Ámbito", "", "Texto uno, según el", "Artículo 5 del Código.", "", "Artículo 2", "", "Texto dos."].join("\r\n");
    const [one] = splitTreatyText(raw)!;
    expect(one.items.filter((i) => i.number).map((i) => [i.number, i.heading])).toEqual([["1", "Ámbito"], ["2", null]]);
  });

  it("carga en lote: el tratado (con sus instrumentos), y la revisión semanal no ve cambios falsos", async () => {
    const db = openDb(":memory:");
    migrateDb(db);
    const items = pendingBatchItems(db, 0).filter((i) => i.urls[0] === URL);
    const rec = await startImpoBatch(db, items, fetcher, 0);
    expect(rec!.last!.loaded.map((l) => l.title)).toEqual([
      "Convención Americana sobre Derechos Humanos (Pacto de San José de Costa Rica)",
      "Pacto Internacional de Derechos Civiles y Políticos",
    ]);
    expect(readBatch(db).last!.failed).toEqual([]);
    expect(treatyStatus(db).find((t) => t.url === URL)!.documentId).toBeTruthy();
    const rev = await startImpoRevision(db, fetcher, 0);
    expect(rev!.last!).toMatchObject({ checked: 2, changes: [], failed: [] });

    // las sentencias que citan «art. 8 de la Convención Americana» llegan al tratado cargado
    const [c] = detectCitations("según el art. 2 del Pacto Internacional de Derechos Civiles y Políticos");
    expect(findDocument(db, c.target)!.title).toBe("Pacto Internacional de Derechos Civiles y Políticos");
  });

  it("reconoce los tratados por nombre o sigla, no «la Convención» a secas", () => {
    const keys = (t: string) => detectCitations(t).map((c) => `${targetKey(c.target)} [${c.articles.join(",")}]`);
    expect(keys("art. 8.2 lit. h) del Pacto de San José de Costa Rica")).toEqual(["c:CADH [8]"]);
    expect(keys("art. 8 de la CADH")).toEqual(["c:CADH [8]"]);
    expect(keys("art. 14 del Pacto Internacional de Derechos Civiles y Políticos")).toEqual(["c:PIDCP [14]"]);
    expect(keys("art. 7 de la Convención de Belém do Pará")).toEqual(["c:Belém do Pará [7]"]);
    expect(keys("artículo 3 de la Convención sobre los Derechos del Niño")).toEqual(["c:CDN [3]"]);
    expect(keys("art. 7 del Estatuto de Roma")).toEqual(["c:Estatuto de Roma [7]"]);
    expect(keys("art. 7o. de la Convención")).toEqual([]);
  });

  it("leyes más citadas que faltan, y dónde buscarlas en IMPO sin saber el año", () => {
    const db = openDb(":memory:");
    migrateDb(db);
    const j = db.$client.prepare("insert into documents (id, kind, title, source, created_at, updated_at) values (?, 'sentencia', 's', 'bjn', 0, 0)");
    const c = db.$client.prepare("insert into judgment_citations (judgment_id, target, article, count) values (?, ?, null, 1)");
    for (let i = 0; i < 6; i++) {
      j.run(`s${i}`);
      c.run(`s${i}`, "l:19580");
      if (i < 2) c.run(`s${i}`, "l:17514");
      if (i === 0) c.run(`s${i}`, "l:18026"); // citada en una sola: queda afuera
    }
    expect(topUnloadedLaws(db)).toEqual([{ number: "19580", judgments: 6 }, { number: "17514", judgments: 2 }]);
    expect(lawUrlCandidates("19580")[0]).toBe("https://www.impo.com.uy/bases/leyes/19580-2017");
    expect(lawUrlCandidates("14294").slice(0, 2)).toEqual(["https://www.impo.com.uy/bases/decretos-ley/14294-1974", "https://www.impo.com.uy/bases/leyes/14294-1974"]);
    expect(lawUrlCandidates("17514")).toContain("https://www.impo.com.uy/bases/leyes/17514-2002");
    expect(lawUrlCandidates("10272")).toContain("https://www.impo.com.uy/bases/decretos-ley/10272-1942");
  });
});

describe("conector: leer_articulo de un tratado", () => {
  it("entiende «CADH 1» y «art. 2 del PIDCP»", async () => {
    const { callTool } = await import("@/lib/mcp");
    const db = openDb(":memory:");
    migrateDb(db);
    await startImpoBatch(db, pendingBatchItems(db, 0).filter((i) => i.urls[0] === URL), fetcher, 0);
    const read = (referencia: string) => (callTool(db, "leer_articulo", { referencia }) as { content: { text: string }[] }).content[0].text;
    expect(read("CADH 1")).toContain("Obligación de Respetar los Derechos");
    expect(read("art. 2 del PIDCP")).toContain("Cada uno de los Estados Partes en el presente Pacto");
    expect(read("CADH 1")).toContain(`Fuente: ${URL} —`);
  });
});

describe("leyes sin año conocido", () => {
  it("si IMPO responde una página web (año equivocado), prueba el año siguiente", async () => {
    const { fetchImpoNorm } = await import("@/lib/impoRevision");
    const { vi } = await import("vitest");
    const db = openDb(":memory:");
    migrateDb(db);
    const json = readFileSync(path.join(import.meta.dirname, "fixtures", "cp-muestra.json"));
    const asked: string[] = [];
    vi.stubGlobal("fetch", async (u: string) => {
      asked.push(u);
      const ok = u.includes("-1933");
      return new Response(ok ? json : "<!DOCTYPE html><html></html>", { status: 200, headers: { "content-type": `${ok ? "application/json" : "text/html"}; charset=ISO-8859-1` } });
    });
    try {
      const urls = ["https://www.impo.com.uy/bases/leyes/9155-1934", "https://www.impo.com.uy/bases/leyes/9155-1933"];
      const rec = await startImpoBatch(db, [{ label: "Ley 9.155", urls }], fetchImpoNorm, 0);
      expect(rec!.last!.failed).toEqual([]);
      expect(rec!.last!.loaded).toHaveLength(1);
      expect(asked).toHaveLength(2);
    } finally {
      vi.unstubAllGlobals();
    }
  });
});

describe("listas de artículos de tratados", () => {
  it("«literal f y 9»: el 9 es otro artículo; «8.2 h» es el art. 8", async () => {
    const { detectCitations } = await import("@/lib/citations");
    const one = (t: string) => detectCitations(t).map((d) => d.articles);
    expect(one("artículos 7 literal f y 9 de la Convención de Belém do Pará")).toEqual([["7", "9"]]);
    expect(one("artículo 8.2 h de la Convención Americana sobre Derechos Humanos")).toEqual([["8"]]);
    expect(one("artículos 8.2 y 25 de la Convención Americana sobre Derechos Humanos")).toEqual([["8", "25"]]);
    expect(one("art. 266 literales a y b del CPP")).toEqual([["266"]]);
    expect(one("art. 266 inc. 2 y 3 del CPP")).toEqual([["266"]]);
  });
});
