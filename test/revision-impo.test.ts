import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { openDb } from "@/db/client";
import { migrateDb } from "@/db/migrate";
import { importNorm } from "@/lib/impo/import";
import { decodeImpoJson, parseImpoNorm } from "@/lib/impo/parse";
import { saveNote } from "@/lib/annotations";
import { readRevision, recentNormAdditions, recentNormChanges, revisionDue, startImpoRevision } from "@/lib/impoRevision";

const URL_CPP = "https://www.impo.com.uy/bases/codigo-proceso-penal-2017/19293-2014";
const raw = readFileSync(path.join(import.meta.dirname, "fixtures", "cpp-muestra.json"), "latin1");
type Art = { nroArticulo: string; textoArticulo: string };
const encode = (j: unknown) => new Uint8Array(Buffer.from(JSON.stringify(j), "latin1"));
const variant = (edit: (arts: Art[]) => Art[]) => {
  const j = JSON.parse(raw) as { articulos: Art[] };
  j.articulos = edit(j.articulos);
  return encode(j);
};

function setup() {
  const db = openDb(":memory:");
  migrateDb(db);
  // cargada «hace dos días», para que los artículos que traiga después cuenten como nuevos
  const r = importNorm(db, parseImpoNorm(decodeImpoJson(Buffer.from(raw, "latin1"))), URL_CPP, new Date(Date.now() - 2 * 86400000));
  db.$client.prepare("update documents set created_at = ?").run(Date.now() - 2 * 86400000);
  db.$client.prepare("update sections set created_at = ?").run(Date.now() - 2 * 86400000);
  const sec = (n: string) => db.$client.prepare("select id, text, source_state st from sections where document_id = ? and number = ?").get(r.documentId, n) as { id: string; text: string; st: string };
  return { db, id: r.documentId, sec };
}

describe("revisión semanal de normas en IMPO", () => {
  it("actualiza lo que cambió, conserva notas y deja el texto anterior en el historial", async () => {
    const { db, id, sec } = setup();
    const before = sec("266").text;
    saveNote(db, { documentId: id, sectionId: sec("266").id, kind: "nota", body: "Mi nota sobre el 266" });
    const bytes = variant((a) => [
      ...a.filter((x) => x.nroArticulo !== "179").map((x) => (x.nroArticulo === "266" ? { ...x, textoArticulo: x.textoArticulo + " Texto agregado por una ley nueva." } : x)),
      { ...a[0]!, nroArticulo: "400", textoArticulo: "Artículo nuevo de prueba." },
    ]);
    const rec = await startImpoRevision(db, async () => bytes, 0)!;
    expect(rec.last!.failed).toEqual([]);
    const c = rec.last!.changes[0]!;
    expect(c).toMatchObject({ documentId: id, changed: 1, added: 1, changedWithNotes: ["266"] });
    expect(sec("266").text).toContain("ley nueva");
    expect(sec("179").st).toBe("missing_in_source"); // no se borra
    // la nota sigue en su artículo y el texto viejo quedó en el historial
    expect(db.$client.prepare("select count(*) from notes where section_id = ?").pluck().get(sec("266").id)).toBe(1);
    expect(db.$client.prepare("select text from section_history where section_id = ?").pluck().get(sec("266").id)).toBe(before);
    const changes = recentNormChanges(db).map((r) => `${r.number}:${r.state}`);
    expect(changes).toContain("266:present");
    expect(changes).toContain("179:missing_in_source");
    expect(recentNormAdditions(db).map((r) => r.number)).toEqual(["400"]);
    expect(readRevision(db).lastOkAt).toBeTruthy();
  });

  it("sin cambios en IMPO no toca nada", async () => {
    const { db } = setup();
    const rec = await startImpoRevision(db, async () => Buffer.from(raw, "latin1"), 0)!;
    expect(rec.last).toMatchObject({ checked: 1, changes: [], failed: [] });
    expect(recentNormChanges(db)).toEqual([]);
  });

  it("si IMPO devuelve la norma a medias o falla, no se actualiza", async () => {
    const { db, sec } = setup();
    const half = variant((a) => a.slice(0, 2));
    const rec = await startImpoRevision(db, async () => half, 0)!;
    expect(rec.last!.failed[0]!.error).toMatch(/no se actualizó/);
    expect(sec("266").st).toBe("present");
    let tries = 0;
    const down = async () => {
      tries++;
      throw new TypeError("fetch failed", { cause: { code: "UND_ERR_SOCKET" } });
    };
    const rec2 = await startImpoRevision(db, down, 0)!;
    expect(tries).toBe(6); // dos reintentos, y otra vez en la segunda pasada
    expect(rec2.last!.failed[0]!.error).toBe("no se pudo conectar con IMPO (UND_ERR_SOCKET)");
    expect(rec2.lastError).toMatch(/ninguna/);
    expect(recentNormChanges(db)).toEqual([]);
  });

  it("un corte de conexión se reintenta y la norma se revisa igual", async () => {
    const { db } = setup();
    let tries = 0;
    const flaky = async () => {
      if (++tries < 3) throw new TypeError("fetch failed", { cause: { code: "ECONNRESET" } });
      return Buffer.from(raw, "latin1");
    };
    const rec = await startImpoRevision(db, flaky, 0)!;
    expect(rec.last).toMatchObject({ checked: 1, failed: [] });
    // un error de contenido no se reintenta
    tries = 0;
    const bad = async () => {
      tries++;
      return new Uint8Array(Buffer.from("no es json"));
    };
    expect((await startImpoRevision(db, bad, 0)!).last!.failed).toHaveLength(1);
    expect(tries).toBe(1);
  });

  it("corre los domingos de madrugada; si ese domingo falló, al día siguiente", () => {
    const at = (iso: string) => new Date(iso);
    // 20/12/2026 es domingo; 08:00 UTC = 5 a. m. en Montevideo
    expect(revisionDue({ lastOkAt: "2026-12-13T08:00:00Z" }, at("2026-12-20T08:00:00Z"))).toBe(true);
    expect(revisionDue({ lastOkAt: "2026-12-13T08:00:00Z" }, at("2026-12-20T15:00:00Z"))).toBe(false); // mediodía
    // una revisión a mano el jueves no corre el día: el domingo igual revisa
    expect(revisionDue({ lastOkAt: "2026-12-17T15:00:00Z", lastAttemptAt: "2026-12-17T15:00:00Z" }, at("2026-12-20T08:00:00Z"))).toBe(true);
    // otro día de la semana, al día: no
    expect(revisionDue({ lastOkAt: "2026-12-20T08:10:00Z" }, at("2026-12-23T08:00:00Z"))).toBe(false);
    // el domingo falló (o el servidor estaba caído): el lunes se pone al día
    expect(revisionDue({ lastOkAt: "2026-12-13T08:00:00Z", lastAttemptAt: "2026-12-20T07:30:00Z" }, at("2026-12-21T08:00:00Z"))).toBe(true);
    // un solo intento por madrugada
    expect(revisionDue({ lastOkAt: "2026-12-13T08:00:00Z", lastAttemptAt: "2026-12-20T07:30:00Z" }, at("2026-12-20T08:00:00Z"))).toBe(false);
  });
});
