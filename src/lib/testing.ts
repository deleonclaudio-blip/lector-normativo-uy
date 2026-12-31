// Solo para las pruebas de punta a punta (E2E=1): vaciar la base y cargar normas de muestra.
import { readFileSync, rmSync } from "node:fs";
import path from "node:path";
import type { DB } from "@/db/client";
import { importNorm } from "@/lib/impo/import";
import { decodeImpoJson, parseImpoNorm } from "@/lib/impo/parse";
import { clearSpanCache } from "@/lib/normCitations";
import { resetImportLimits, resetLoginLimits } from "@/lib/rateLimit";

/**
 * Encendido solo con E2E=1 y una base distinta de la real: el reinicio borra todo,
 * incluidas las notas, y nunca debe poder tocar data/lector.db.
 */
export const e2eEnabled = () =>
  process.env.E2E === "1" &&
  Boolean(process.env.DB_PATH) &&
  path.resolve(process.env.DB_PATH!) !== path.resolve("data/lector.db");

const FIXTURES: Array<[file: string, url: string]> = [
  ["cpp-muestra.json", "https://www.impo.com.uy/bases/codigo-proceso-penal-2017/19293-2014"],
  ["cp-muestra.json", "https://www.impo.com.uy/bases/codigo-penal/9155-1933"],
];

/** Solo para «IMPO» de prueba (no se cargan al reiniciar). */
const FETCH_ONLY: Array<[file: string, url: string]> = [["tratado-muestra.json", "https://www.impo.com.uy/bases/leyes-internacional/15737-1985"]];

/** Base vacía + CPP y CP de muestra (unos pocos artículos de cada uno). */
export function resetForTests(db: DB, root = process.cwd()) {
  resetImportLimits();
  clearSpanCache();
  resetLoginLimits();
  const sqlite = db.$client;
  if (sqlite.name && sqlite.name !== ":memory:") {
    for (const f of ["impo-revision.json", "impo-lote.json"]) rmSync(path.join(path.dirname(sqlite.name), f), { force: true });
  }
  sqlite.transaction(() => {
    for (const t of ["text_citations", "citation_index_state", "dismissed_citations", "links", "notes", "favorites", "judgments", "import_runs", "sections", "documents", "nonworking_days", "portal_notices", "portal_sources"]) {
      sqlite.prepare(`delete from ${t}`).run();
    }
  })();
  sqlite.exec(readFileSync(path.join(root, "drizzle/0015_declaraciones_2026.sql"), "utf8")); // las de 2026, otra vez pendientes
  for (const [file, url] of FIXTURES) {
    const raw = readFileSync(path.join(root, "test/fixtures", file));
    importNorm(db, parseImpoNorm(decodeImpoJson(raw)), url);
  }
}

/** El portal, desde las copias guardadas: las pruebas no salen a internet. */
export async function pedirDePrueba(url: string, solo: "html" | "pdf", root = process.cwd()): Promise<string> {
  if (solo === "pdf") return "%PDF-";
  const { pathname, searchParams } = new URL(url);
  const pagina = /^\/(novedades\/judiciales|circulares)$/.test(pathname) ? `-${searchParams.get("page") ?? 0}` : "";
  return readFileSync(path.join(root, "test/fixtures/portal", `${pathname.slice(1).replaceAll("/", "_")}${pagina}.html`), "utf8");
}

export function countsForTests(db: DB) {
  const n = (t: string) => (db.$client.prepare(`select count(*) as n from ${t}`).get() as { n: number }).n;
  return { documents: n("documents"), notes: n("notes"), favorites: n("favorites"), links: n("links"), judgments: n("judgments"), dismissed: n("dismissed_citations") };
}

/** En las pruebas, «IMPO» devuelve las normas de muestra (sin salir a internet). */
export async function fixtureImpoFetcher(url: string, root = process.cwd()): Promise<Uint8Array> {
  const f = [...FIXTURES, ...FETCH_ONLY].find(([, u]) => u === url);
  if (!f) throw new Error("IMPO respondió 404");
  return new Uint8Array(readFileSync(path.join(root, "test/fixtures", f[0])));
}
