// Uso: npm run import -- https://www.impo.com.uy/bases/codigo-proceso-penal-2017/19293-2014
//      npm run import -- --corpus   (todas las normas de corpus.txt)
// Pide la norma una sola vez a los datos abiertos de IMPO, guarda el JSON crudo y la importa.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { openDb } from "../src/db/client";
import { migrateDb } from "../src/db/migrate";
import { importNorm } from "../src/lib/impo/import";
import { decodeImpoJson, normalizeImpoUrl, parseImpoNorm } from "../src/lib/impo/parse";

async function main() {
  const args = process.argv.slice(2);
  const urls = args.includes("--corpus")
    ? readFileSync("corpus.txt", "utf8")
        .split("\n")
        .map((l) => l.replace(/#.*/, "").trim())
        .filter(Boolean)
    : args;
  if (!urls.length) {
    console.error("Uso: npm run import -- <url de una norma en impo.com.uy> [otra url ...]  |  npm run import -- --corpus");
    process.exit(1);
  }
  const db = openDb();
  migrateDb(db);

  for (const [i, input] of urls.entries()) {
    if (i > 0) await new Promise((r) => setTimeout(r, 1000)); // de a un pedido por segundo
    const sourceUrl = normalizeImpoUrl(input);
    const res = await fetch(`${sourceUrl}?json=true`, { headers: { "User-Agent": "lector-normativo-uy (uso personal)" } });
    if (!res.ok) throw new Error(`IMPO respondió ${res.status} para ${sourceUrl}`);
    const bytes = new Uint8Array(await res.arrayBuffer());

    const rawDir = path.join("data", "raw");
    mkdirSync(rawDir, { recursive: true });
    const slug = sourceUrl.replace("https://www.impo.com.uy/bases/", "").replace(/\//g, "__");
    writeFileSync(path.join(rawDir, `${slug}__${new Date().toISOString().slice(0, 10)}.json`), bytes);

    const parsed = parseImpoNorm(decodeImpoJson(bytes));
    const r = importNorm(db, parsed, sourceUrl);
    console.log(`${r.created ? "Importada" : "Actualizada"}: ${r.title}`);
    console.log(`  secciones nuevas: ${r.sectionsAdded} · con cambios: ${r.sectionsChanged} · ya no están en IMPO: ${r.sectionsMissing}`);
    if (r.changedWithNotes.length) {
      console.log(`  ATENCIÓN: cambió el texto de artículos con notas tuyas: ${r.changedWithNotes.join(", ")}`);
    }
  }
}

main().catch((err) => {
  console.error("Error:", err instanceof Error ? err.message : err);
  process.exit(1);
});
