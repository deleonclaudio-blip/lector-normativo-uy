import { mkdtempSync, existsSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { openDb } from "@/db/client";
import { migrateDb } from "@/db/migrate";
import { judgments } from "@/db/schema";
import { saveJudgment } from "@/lib/judgments";
import { BjnRateLimit, bjnSummary, bjnType, type BjnHit, type BjnSearch } from "@/lib/bjn";
import { bjnNotFoundList, bjnPending, runBjnBackfill } from "@/lib/bjnBackfill";

const fuente = (n: number, tipo: string, tem: unknown): BjnHit => ({
  _id: String(n),
  _source: { numero: `${n}/2025`, tipo, tematizaciones: tem },
});

describe("datos de la BJN", () => {
  it("lee el tipo y arma el resumen con las tematizaciones", () => {
    expect(bjnType({ tipo: "INTERLOCUTORIA" })).toBe("interlocutoria");
    expect(bjnType({ tipo: "otra" })).toBeNull();
    expect(
      bjnSummary({
        tematizaciones: [
          { ruta: "DERECHO PENAL → VIOLENCIA DOMESTICA", abstract: "" },
          { ruta: "DERECHO PROCESAL PENAL →  PRISIÓN PREVENTIVA", abstract: "PRISIÓN DOMICILIARIA" },
          { ruta: "DERECHO PENAL → VIOLENCIA DOMESTICA", abstract: "" },
        ],
      }),
    ).toBe("DERECHO PENAL → VIOLENCIA DOMESTICA\nDERECHO PROCESAL PENAL → PRISIÓN PREVENTIVA: PRISIÓN DOMICILIARIA");
    expect(bjnSummary({ tematizaciones: [] })).toBeNull();
    expect(bjnSummary({})).toBeNull();
  });
});

describe("completar desde la BJN", () => {
  function setup() {
    const db = openDb(":memory:");
    migrateDb(db);
    const save = (n: number, extra: object = {}) =>
      saveJudgment(db, {
        court: "TAP 2",
        judgmentNumber: `${n}/2025`,
        decidedAt: "2025-09-10",
        text: `Sentencia Nº ${n}\n\nMontevideo, 10 de setiembre de 2025.`,
        sourceUrl: `https://bjn.poderjudicial.gub.uy/?sentencia=${n}`,
        ...extra,
      });
    const a = save(1);
    const b = save(2, { judgmentType: "definitiva", summary: "Mi resumen" });
    const c = save(3);
    const otra = saveJudgment(db, { court: "SCJ", judgmentNumber: "9/2025", decidedAt: "2025-01-01", text: "x", sourceUrl: "https://www.poderjudicial.gub.uy/x" });
    const get = (id: string) => db.select({ t: judgments.judgmentType, s: judgments.summary, c: judgments.bjnCheckedAt }).from(judgments).where(eq(judgments.documentId, id)).get()!;
    return { db, a, b, c, otra, get };
  }

  it("completa lo que falta, no pisa lo cargado y recorre por páginas", async () => {
    const { db, a, b, c, otra, get } = setup();
    expect(bjnPending(db)).toBe(3);
    const pedidos: string[] = [];
    const search: BjnSearch = async (materia, page, _size, numero) => {
      pedidos.push(numero ? `número ${numero}` : `${materia}:${page}`);
      if (numero === "3/2025") return { hits: [fuente(33, "DEFINITIVA", []), fuente(3, "DEFINITIVA", [{ ruta: "VIEJA", abstract: "" }])], total: 2 };
      if (materia !== "DERECHO PENAL") return { hits: [], total: 0 };
      const pages = [[fuente(1, "INTERLOCUTORIA", [{ ruta: "DERECHO PENAL → HURTO", abstract: "" }]), fuente(99, "DEFINITIVA", [])], [fuente(2, "INTERLOCUTORIA", [{ ruta: "OTRA", abstract: "" }])]];
      return { hits: pages[page - 1] ?? [], total: 4 };
    };
    const st = await runBjnBackfill(db, { search, size: 2, delayMs: 0, sleep: async () => {}, directBelow: 0 });
    expect(st.error).toBeUndefined();
    expect(get(a)).toMatchObject({ t: "interlocutoria", s: "DERECHO PENAL → HURTO" });
    expect(get(a).c).toBeTruthy();
    expect(get(b)).toMatchObject({ t: "definitiva", s: "Mi resumen" }); // no se pisa
    expect(get(c)).toMatchObject({ t: "definitiva", s: "VIEJA" }); // fuera del recorrido: se encontró por número
    expect(get(otra).c).toBeNull();
    expect(st).toMatchObject({ matched: 3, types: 2, summaries: 2 });
    expect(bjnPending(db)).toBe(0);
    expect(pedidos).toEqual(["DERECHO PENAL:1", "DERECHO PENAL:2", "DERECHO PROCESAL PENAL:1", "número 3/2025"]);
  });

  it("ante «demasiadas consultas» espera y reintenta; si pide captcha, se detiene sin perder lo hecho", async () => {
    const { db, a, get } = setup();
    let n = 0;
    const esperas: number[] = [];
    const search: BjnSearch = async (_m, page) => {
      n++;
      if (n === 1) throw new BjnRateLimit(false);
      if (page === 1) return { hits: [fuente(1, "DEFINITIVA", [])], total: 2 };
      throw new BjnRateLimit(true);
    };
    const st = await runBjnBackfill(db, { search, size: 1, delayMs: 5, retryMs: [7], sleep: async (ms) => void esperas.push(ms), directBelow: 0 });
    expect(esperas).toEqual([7, 5]);
    expect(st.error).toMatch(/robot/);
    expect(get(a)).toMatchObject({ t: "definitiva", s: null });
    expect(get(a).c).toBeTruthy();
    expect(st.running).toBe(false);
  });

  it("si se corta, la próxima vez sigue desde la página en que quedó", async () => {
    const { db, a, b, c, get } = setup();
    const file = path.join(mkdtempSync(path.join(tmpdir(), "bjn-")), "bjn-progreso.json");
    const pedidos: string[] = [];
    let bloqueada = true;
    const search: BjnSearch = async (materia, page, _size, numero) => {
      pedidos.push(numero ? `número ${numero}` : `${materia}:${page}`);
      if (materia !== "DERECHO PENAL" || numero) return { hits: [], total: 0 };
      if (page === 2 && bloqueada) throw new BjnRateLimit(true);
      return { hits: [fuente(page, "DEFINITIVA", [{ ruta: `P${page}`, abstract: "" }])], total: 3 };
    };
    const opts = { search, size: 1, delayMs: 0, sleep: async () => {}, progressFile: file, directBelow: 0 };
    const st = await runBjnBackfill(db, opts);
    expect(st.error).toMatch(/robot/);
    expect(JSON.parse(readFileSync(file, "utf8"))).toEqual({ materia: 0, page: 2 });
    bloqueada = false;
    pedidos.length = 0;
    await runBjnBackfill(db, opts);
    expect(pedidos[0]).toBe("DERECHO PENAL:2"); // no repite la página 1
    expect(get(a).s).toBe("P1");
    expect(get(b).s).toBe("Mi resumen");
    expect(get(c).s).toBe("P3");
    expect(existsSync(file)).toBe(false); // vuelta completa: se borra
  });

  it("con pocas pendientes va directo por número y marca las que la BJN no tiene", async () => {
    const { db, a, c, get } = setup();
    const pedidos: string[] = [];
    const search: BjnSearch = async (materia, page, _size, numero) => {
      pedidos.push(numero ? `número ${numero}` : `${materia}:${page}`);
      return numero === "1/2025" ? { hits: [fuente(1, "INTERLOCUTORIA", [{ ruta: "R", abstract: "" }])], total: 1 } : { hits: [], total: 0 };
    };
    const st = await runBjnBackfill(db, { search, delayMs: 0, sleep: async () => {}, progressFile: null });
    expect(pedidos).toEqual(["número 1/2025", "número 2/2025", "número 3/2025"]); // sin recorrer páginas
    expect(get(a).s).toBe("R");
    expect(st).toMatchObject({ matched: 1, notFound: 2 });
    expect(bjnPending(db)).toBe(0);
    expect(get(c).c).toBeTruthy();
    expect(bjnNotFoundList(db).map((r) => r.id).sort()).toHaveLength(2);
  });

  it("por número recorre todas las páginas de resultados hasta encontrarla", async () => {
    const { db, a, get } = setup();
    const pedidos: string[] = [];
    const search: BjnSearch = async (_m, page, _size, numero) => {
      pedidos.push(`${numero}:${page}`);
      if (numero !== "1/2025") return { hits: [], total: 0 };
      // 250 resultados para «1»: la buscada está en la página 2
      return page === 2 ? { hits: [fuente(77, "DEFINITIVA", []), fuente(1, "INTERLOCUTORIA", [{ ruta: "R2", abstract: "" }])], total: 250 } : { hits: [fuente(70 + page, "DEFINITIVA", [])], total: 250 };
    };
    const st = await runBjnBackfill(db, { search, delayMs: 0, sleep: async () => {}, progressFile: null });
    expect(pedidos.filter((p) => p.startsWith("1/2025"))).toEqual(["1/2025:1", "1/2025:2"]); // para al encontrarla
    expect(get(a).s).toBe("R2");
    expect(st.notFound).toBe(2);
  });
});
