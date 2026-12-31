import { mkdtempSync, rmSync } from "node:fs";
import { readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import Database from "better-sqlite3";
import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { openDb } from "@/db/client";
import { migrateDb } from "@/db/migrate";
import { documents, sections } from "@/db/schema";
import { saveNote } from "@/lib/annotations";
import { backupDb, listBackups } from "@/lib/backup";
import { citations, documentCitation, lawNumber } from "@/lib/cite";
import { exportNotesMarkdown } from "@/lib/export";
import { importNorm } from "@/lib/impo/import";
import { decodeImpoJson, parseImpoNorm } from "@/lib/impo/parse";
import { deleteJudgment, getJudgment, listJudgments, saveJudgment, validateJudgment } from "@/lib/judgments";
import { citationProposals, dismissCitation, parseTargetKey, restoreCitation } from "@/lib/citations";
import { caseHistory, clearPreviousInstance, instanceOf, sameIueCandidates, setPreviousInstance } from "@/lib/history";
import { createLink, deleteLink, incomingImpoRefs, manualLinksForDocument } from "@/lib/links";
import { parseDirectRef, resolveDirectRef, searchArticles, searchByDocument } from "@/lib/search";

const fixture = (name: string) => readFileSync(path.join(import.meta.dirname, "fixtures", name));
const CPP_URL = "https://www.impo.com.uy/bases/codigo-proceso-penal-2017/19293-2014";
const CP_URL = "https://www.impo.com.uy/bases/codigo-penal/9155-1933";

function setup() {
  const db = openDb(":memory:");
  migrateDb(db);
  const cpp = importNorm(db, parseImpoNorm(decodeImpoJson(fixture("cpp-muestra.json"))), CPP_URL).documentId;
  const cp = importNorm(db, parseImpoNorm(decodeImpoJson(fixture("cp-muestra.json"))), CP_URL).documentId;
  const section = (documentId: string, key: string) =>
    db.select().from(sections).all().find((s) => s.documentId === documentId && s.key === key)!;
  const doc = (id: string) => db.select().from(documents).where(eq(documents.id, id)).get()!;
  return { db, cpp, cp, section, doc };
}

const JUDGMENT = {
  court: "SCJ",
  judgmentNumber: "1234/2024",
  decidedAt: "2024-05-13",
  iue: "2-1111/2023",
  matter: "Penal",
  text: "VISTOS:\r\nPara sentencia definitiva.\n\nRESULTANDO:   I) Que la defensa…",
};

describe("citas", () => {
  it("formatea el número de ley con punto de miles", () => {
    expect(lawNumber("19293")).toBe("19.293");
    expect(lawNumber("9155")).toBe("9.155");
    expect(lawNumber("123")).toBe("123");
  });

  it("cita el código con su ley y sin el año que agrega IMPO", () => {
    const { db, cpp, section, doc } = setup();
    const d = doc(cpp);
    expect(documentCitation(d)).toBe("Código del Proceso Penal (Ley N° 19.293)");
    const c = citations(d, section(cpp, "art:266"), null);
    expect(c.corta).toBe("art. 266 del CPP");
    expect(c.completa).toBe("Código del Proceso Penal (Ley N° 19.293), art. 266");
    expect(c.conFuente).toMatch(/^Código del Proceso Penal \(Ley N° 19\.293\), art\. 266 \(texto según IMPO al .+\)$/);
    expect(c.conTexto).toMatch(/^«.+» \(art\. 266 del CPP\)$/s);
    db.$client.close();
  });

  it("cita una sentencia con sede, número, fecha e IUE", () => {
    const { db } = setup();
    const id = saveJudgment(db, JUDGMENT);
    const d = db.select().from(documents).where(eq(documents.id, id)).get()!;
    expect(documentCitation(d, getJudgment(db, id))).toBe("SCJ, Sentencia N° 1234/2024 de 13 de mayo de 2024, IUE 2-1111/2023");
  });
});

describe("vínculos", () => {
  it("las remisiones de las notas de IMPO se ven desde el artículo citado", () => {
    const { db, cpp } = setup();
    const refs = incomingImpoRefs(db, cpp);
    expect(refs.get("art:266")?.map((r) => r.sectionNumber)).toEqual(["81"]);
    expect(refs.get("art:81")?.map((r) => r.sectionNumber)).toEqual(["266"]);
    expect(refs.get("art:403")?.map((r) => r.sectionNumber)).toEqual(["1", "2", "81", "266"]);
    expect(refs.get("art:295-bis")?.map((r) => r.sectionNumber)).toEqual(["266"]);
    // la ley original (leyes-originales/19293-2014) no es este documento
    expect(refs.get("art:179")).toBeUndefined();
  });

  it("un vínculo manual aparece en ambos extremos y se puede quitar", () => {
    const { db, cpp, cp, section } = setup();
    const from = section(cpp, "art:266");
    const to = section(cp, "art:1");
    const id = createLink(db, { fromDocumentId: cpp, fromSectionId: from.id, toDocumentId: cp, toSectionId: to.id, relation: "aplica", comment: " ejemplo " });
    const out = manualLinksForDocument(db, cpp);
    expect(out).toHaveLength(1);
    expect(out[0]).toMatchObject({ direction: "out", localSectionId: from.id, comment: "ejemplo", other: { documentId: cp, sectionNumber: "1" } });
    const inc = manualLinksForDocument(db, cp);
    expect(inc[0]).toMatchObject({ direction: "in", localSectionId: to.id, other: { shortTitle: "CPP", sectionNumber: "266" } });
    expect(() => createLink(db, { fromDocumentId: cpp, fromSectionId: from.id, toDocumentId: cp, toSectionId: to.id, relation: "aplica" })).toThrow(/ya existe/);
    deleteLink(db, id);
    expect(manualLinksForDocument(db, cpp)).toHaveLength(0);
  });

  it("no vincula un artículo consigo mismo", () => {
    const { db, cpp, section } = setup();
    const s = section(cpp, "art:266");
    expect(() => createLink(db, { fromDocumentId: cpp, fromSectionId: s.id, toDocumentId: cpp, toSectionId: s.id, relation: "cita" })).toThrow(/consigo mismo/);
  });
});

describe("sentencias", () => {
  it("valida los datos obligatorios y la fecha", () => {
    expect(validateJudgment({ ...JUDGMENT, court: " " })).toMatch(/tribunal/);
    expect(validateJudgment({ ...JUDGMENT, decidedAt: "13/05/2024" })).toMatch(/AAAA-MM-DD/);
    expect(validateJudgment({ ...JUDGMENT, decidedAt: "2024-02-30" })).toMatch(/no existe/);
    expect(validateJudgment({ ...JUDGMENT, text: "  \n " })).toMatch(/texto/);
    expect(validateJudgment({ ...JUDGMENT, sourceUrl: "ftp://x" })).toMatch(/http/);
    expect(validateJudgment(JUDGMENT)).toBeNull();
  });

  it("guarda, se busca por texto, rechaza duplicados y se edita", () => {
    const { db } = setup();
    const id = saveJudgment(db, { ...JUDGMENT, sourceUrl: "https://bjn.poderjudicial.gub.uy/BJNPUBLICA/x" });
    const d = db.select().from(documents).where(eq(documents.id, id)).get()!;
    expect(d).toMatchObject({ kind: "sentencia", source: "bjn", promulgatedAt: "2024-05-13", year: 2024 });
    const text = db.select().from(sections).where(eq(sections.documentId, id)).get()!.text;
    expect(text).toBe("VISTOS:\n\nPara sentencia definitiva.\n\nRESULTANDO: I) Que la defensa…");
    expect(searchArticles(db, "resultando defensa")!.hits.map((h) => h.documentId)).toEqual([id]);
    expect(() => saveJudgment(db, JUDGMENT)).toThrow(/Ya cargaste/);
    saveJudgment(db, { ...JUDGMENT, documentId: id, matter: "Penal adolescente" });
    expect(getJudgment(db, id)?.matter).toBe("Penal adolescente");
    expect(listJudgments(db)).toHaveLength(1);
  });

  it("no se borra si tiene notas; sin notas se borra con sus vínculos", () => {
    const { db, cpp } = setup();
    const id = saveJudgment(db, JUDGMENT);
    createLink(db, { fromDocumentId: id, fromSectionId: null, toDocumentId: cpp, toSectionId: null, relation: "interpreta" });
    const note = saveNote(db, { documentId: id, sectionId: null, kind: "docencia", body: "Caso para clase" });
    expect(() => deleteJudgment(db, id)).toThrow(/1 nota/);
    db.$client.prepare("delete from notes where id = ?").run(note);
    deleteJudgment(db, id);
    expect(listJudgments(db)).toHaveLength(0);
    expect(manualLinksForDocument(db, cpp)).toHaveLength(0);
  });
});

describe("búsqueda: filtros, orden y referencias", () => {
  it("filtra por norma y por año, y ordena por fecha", () => {
    const { db, cpp, cp } = setup();
    const all = searchArticles(db, "pena")!;
    expect(new Set(all.hits.map((h) => h.documentId))).toEqual(new Set([cpp, cp]));
    expect(searchArticles(db, "pena", { documentId: cp })!.hits.every((h) => h.documentId === cp)).toBe(true);
    expect(searchArticles(db, "pena", { fromYear: 2000 })!.hits.every((h) => h.documentId === cpp)).toBe(true);
    expect(searchArticles(db, "pena", { toYear: 1950 })!.hits.every((h) => h.documentId === cp)).toBe(true);
    const recent = searchArticles(db, "pena", { order: "reciente" })!.hits;
    expect(recent[0].documentId).toBe(cpp);
    expect(recent.at(-1)!.documentId).toBe(cp);
    expect(searchArticles(db, "pena", { kind: "sentencia" })!.total).toBe(0);
  });

  it("agrupa por norma con el mismo total y filtros", () => {
    const { db, cpp, cp } = setup();
    const all = searchArticles(db, "pena")!;
    const g = searchByDocument(db, "pena", { perGroup: 2 })!;
    expect(g.total).toBe(all.total);
    expect(g.groups.map((x) => x.documentId).sort()).toEqual([cpp, cp].sort());
    expect(g.groups.reduce((n, x) => n + x.count, 0)).toBe(all.total);
    // por relevancia: primero la norma con más artículos que coinciden
    expect(g.groups[0].count).toBeGreaterThanOrEqual(g.groups[1].count);
    for (const x of g.groups) {
      expect(x.top.length).toBe(Math.min(2, x.count));
      expect(x.top.every((h) => h.documentId === x.documentId && h.snippet.length > 0)).toBe(true);
    }
    // el mejor artículo de cada norma es el mismo que encabeza la vista por artículo filtrada a esa norma
    for (const x of g.groups) expect(x.top[0].sectionId).toBe(searchArticles(db, "pena", { documentId: x.documentId })!.hits[0].sectionId);
    expect(searchByDocument(db, "pena", { order: "antigua" })!.groups.map((x) => x.documentId)).toEqual([cp, cpp]);
    expect(searchByDocument(db, "pena", { toYear: 1950 })!.groups.map((x) => x.documentId)).toEqual([cp]);
    expect(searchByDocument(db, "palabrainexistentexyz")).toEqual({ total: 0, groups: [] });
    expect(searchByDocument(db, "  ")).toBeNull();
    // BUG-004: artículos sin texto propio (solo nota de IMPO) daban un fragmento nulo y la página fallaba
    const sinTexto = searchArticles(db, "artículo", { limit: 100 })!.hits;
    expect(sinTexto.every((h) => typeof h.snippet === "string")).toBe(true);
    expect(searchByDocument(db, "artículo")!.groups.flatMap((g) => g.top).every((h) => typeof h.snippet === "string")).toBe(true);
  });

  it("reconoce «ley N art. M» y la resuelve al artículo del código", () => {
    const { db, cpp } = setup();
    const ref = parseDirectRef("Ley N° 19.293, art. 266");
    expect(ref).toEqual({ type: "lawArticle", number: "19293", article: "266" });
    expect(resolveDirectRef(db, ref!)).toEqual({ documentId: cpp, sectionKey: "art:266" });
    expect(parseDirectRef("ley 19293 articulo 81 bis")).toEqual({ type: "lawArticle", number: "19293", article: "81 bis" });
  });
});

describe("respaldo y exportación", () => {
  it("exporta las notas agrupadas por norma, con el texto si se pide", () => {
    const { db, cpp, section } = setup();
    saveNote(db, { documentId: cpp, sectionId: section(cpp, "art:266").id, kind: "revisar", body: "Ver plazo" });
    saveNote(db, { documentId: cpp, sectionId: null, kind: "nota", body: "General" });
    const now = new Date("2026-12-07T12:00:00Z");
    const md = exportNotesMarkdown(db, { now });
    expect(md).toContain("2 notas");
    expect(md).toContain("## CPP – ");
    expect(md).toContain("### Sobre toda la norma");
    expect(md).toMatch(/### Artículo 266[^\n]*\n\n\*\*Revisar\*\*/);
    expect(md).not.toContain("> ");
    const withText = exportNotesMarkdown(db, { now, withText: true });
    expect(withText).toMatch(/### Artículo 266[^\n]*\n\n> /);
  });

  it("el respaldo es una copia que se puede abrir", async () => {
    const { db, cpp } = setup();
    saveNote(db, { documentId: cpp, sectionId: null, kind: "nota", body: "Debe estar en la copia" });
    const dir = mkdtempSync(path.join(tmpdir(), "lector-respaldo-"));
    try {
      const file = await backupDb(db, dir, new Date("2026-12-07T15:04:00Z"));
      expect(path.basename(file)).toBe("lector-2026-12-07-15-04.db");
      const copy = new Database(file, { readonly: true });
      expect(copy.prepare("select body from notes").pluck().all()).toEqual(["Debe estar en la copia"]);
      copy.close();
      expect(listBackups(dir).map((b) => path.basename(b.file))).toEqual(["lector-2026-12-07-15-04.db"]);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe("citas detectadas en sentencias", () => {
  it("propone, vincula, descarta y restaura", () => {
    const { db, cpp, cp, section } = setup();
    const id = saveJudgment(db, {
      ...JUDGMENT,
      text: "Se aplican los arts. 266 y 81 bis del CPP. Además el art. 310 del Código Penal y el art. 999 del CP.\nVer Ley N° 19.889 y art. 46 del mismo cuerpo.",
    });
    const text = db.select().from(sections).all().find((s) => s.documentId === id)!.text!;
    const keyOf = (doc: string, key: string | null) => `${doc}|${key ? section(doc, key).id : ""}`;
    let { proposals, spans } = citationProposals(db, id, text);
    const st = () => Object.fromEntries(citationProposals(db, id, text).proposals.map((p) => [p.label, p.status]));
    expect(proposals.map((p) => p.label)).toEqual([
      "CPP, art. 266",
      "CPP, art. 81 bis",
      "CP, art. 310",
      "CP, art. 999",
      "Ley 19.889",
      "Ley 19.889, art. 46",
    ]);
    expect(st()).toMatchObject({ "CPP, art. 266": "propuesta", "CP, art. 999": "sin_articulo", "Ley 19.889": "no_cargada" });
    // un enlace por artículo de la lista; norma no cargada: sin enlace; artículo que falta: a la norma
    expect(spans.map((s) => [text.slice(s.start, s.end), s.href])).toEqual([
      ["arts. 266", `/doc/${cpp}#art-266`],
      ["81 bis del CPP", `/doc/${cpp}#art-81-bis`],
      ["art. 310 del Código Penal", `/doc/${cp}#art-310`],
      ["art. 999 del CP", `/doc/${cp}`],
      ["Ley N° 19.889", null],
      ["art. 46 del mismo cuerpo", null],
    ]);
    expect(proposals.find((p) => p.label === "CP, art. 310")!.key).toBe(keyOf(cp, "art:310"));

    const target = parseTargetKey(db, keyOf(cpp, "art:266"))!;
    createLink(db, { fromDocumentId: id, fromSectionId: null, ...{ toDocumentId: target.documentId, toSectionId: target.sectionId }, relation: "cita", origin: "detectado" });
    expect(st()["CPP, art. 266"]).toBe("vinculada");
    expect(manualLinksForDocument(db, cpp)[0]).toMatchObject({ origin: "detectado", direction: "in" });

    dismissCitation(db, id, keyOf(cp, "art:310"));
    dismissCitation(db, id, keyOf(cp, "art:310")); // idempotente
    expect(st()["CP, art. 310"]).toBe("descartada");
    restoreCitation(db, id, keyOf(cp, "art:310"));
    expect(st()["CP, art. 310"]).toBe("propuesta");

    expect(parseTargetKey(db, "?l:19889|")).toBeNull();
    expect(parseTargetKey(db, `${cpp}|no-existe`)).toBeNull();
    deleteJudgment(db, id); // se lleva descartes y vínculos
  });
});

describe("historia jurisprudencial", () => {
  const J = (court: string, judgmentNumber: string, decidedAt: string, iue = "2-1111/2023") => ({ court, judgmentNumber, decidedAt, iue, text: `Sentencia de ${court}.` });
  it("arma la cadena del caso, valida fechas y ciclos y sugiere por IUE", () => {
    const { db, cpp } = setup();
    const primera = saveJudgment(db, J("JLP 3º", "10/2023", "2023-03-01"));
    const tap = saveJudgment(db, J("TAP 2º", "200/2023", "2023-09-15", "2 - 1111 / 2023"));
    const scj = saveJudgment(db, J("SCJ", "50/2024", "2024-04-02"));
    const otra = saveJudgment(db, J("TAP 1º", "1/2024", "2024-01-01", "9-9/2020"));

    expect(caseHistory(db, tap)).toEqual([]); // sola no es una cadena
    expect(sameIueCandidates(db, tap, []).map((c) => [c.court, c.suggestion])).toEqual([
      ["JLP 3º", "anterior"],
      ["SCJ", "posterior"],
    ]);

    setPreviousInstance(db, tap, primera);
    setPreviousInstance(db, scj, tap);
    const h = caseHistory(db, primera);
    expect(h.map((n) => [n.court, n.depth, n.instance])).toEqual([
      ["JLP 3º", 0, "Primera instancia"],
      ["TAP 2º", 1, "Segunda instancia"],
      ["SCJ", 2, "Suprema Corte"],
    ]);
    expect(caseHistory(db, scj).map((n) => n.documentId)).toEqual(h.map((n) => n.documentId)); // desde cualquier punto
    expect(sameIueCandidates(db, tap, caseHistory(db, tap))).toEqual([]);

    expect(() => setPreviousInstance(db, primera, scj)).toThrow(/fecha posterior/);
    expect(() => setPreviousInstance(db, tap, tap)).toThrow(/sí misma/);
    expect(() => setPreviousInstance(db, tap, cpp)).toThrow(/sentencias cargadas/);
    // ciclo con fechas iguales
    const a = saveJudgment(db, J("TAP 3º", "5/2024", "2024-05-05", ""));
    const b = saveJudgment(db, J("SCJ", "6/2024", "2024-05-05", ""));
    setPreviousInstance(db, b, a);
    expect(() => setPreviousInstance(db, a, b)).toThrow(/instancia posterior/);

    // reemplazar la anterior y quitarla
    setPreviousInstance(db, scj, otra);
    expect(caseHistory(db, scj).map((n) => n.court)).toEqual(["TAP 1º", "SCJ"]);
    clearPreviousInstance(db, scj);
    expect(caseHistory(db, scj)).toEqual([]);

    // no aparecen entre los vínculos comunes
    expect(manualLinksForDocument(db, tap)).toEqual([]);
    expect(instanceOf("Juzgado Letrado de Rivera 2º")).toBe("Primera instancia");
    expect(instanceOf("Tribunal de Apelaciones en lo Penal 4º")).toBe("Segunda instancia");
    expect(instanceOf("Fiscalía")).toBeNull();
    // las formas de la BJN, con y sin tildes, puntos y espacios
    for (const t of ["Tribunal Apelaciones Penal 1º Tº", "Tribunal Apelaciones Familia 2 T", "TRIBUNAL DE APELACIONES EN LO CIVIL DE 1º TURNO", "Tribunal  Apelaciones Trabajo 2ºT", "TAC 7°"]) {
      expect(instanceOf(t), t).toBe("Segunda instancia");
    }
    for (const t of ["Jdo.Ldo.Tacuarembó 1º Tº", "Jdo. Ldo. De Florida de 4° T", "Jdo Ldo Tacuarembo 1", "Juzgado Letrado de Tacuarembó", "JUZGADO LETRADO DE TACUAREMBO", "Sr. Jdo. Ldo. Paysandú"]) {
      expect(instanceOf(t), t).toBe("Primera instancia");
    }
    expect(instanceOf("Suprema Corte de Justicia")).toBe("Suprema Corte");
    expect(instanceOf("Tribunal de lo Contencioso Administrativo")).toBeNull();
  });
});

describe("rutas de prueba", () => {
  it("solo con E2E=1 y una base que no sea la real", async () => {
    const { e2eEnabled } = await import("@/lib/testing");
    const saved = { E2E: process.env.E2E, DB_PATH: process.env.DB_PATH };
    try {
      process.env.E2E = "1";
      process.env.DB_PATH = ".e2e/lector.db";
      expect(e2eEnabled()).toBe(true);
      process.env.DB_PATH = "data/lector.db";
      expect(e2eEnabled(), "nunca contra la base real").toBe(false);
      delete process.env.DB_PATH;
      expect(e2eEnabled()).toBe(false);
      process.env.DB_PATH = ".e2e/lector.db";
      delete process.env.E2E;
      expect(e2eEnabled()).toBe(false);
    } finally {
      for (const [k, v] of Object.entries(saved)) if (v === undefined) delete process.env[k]; else process.env[k] = v;
    }
  });
});
