// Uso: npm run check-updates            → compara cada norma cargada con IMPO y lista qué cambió
//      npm run check-updates -- CPP CP  → solo esas (por sigla o número)
// No importa nada: para traer los cambios, `npm run import -- <url>` (o `-- --corpus`).
// Si una norma no cambió, su «Texto al …» pasa a la fecha de hoy: quedó verificada contra IMPO.
import { eq } from "drizzle-orm";
import { openDb } from "../src/db/client";
import { documents } from "../src/db/schema";
import { diffNorm, hasChanges } from "../src/lib/impo/diff";
import { docLabel } from "../src/lib/labels";
import { decodeImpoJson, parseImpoNorm } from "../src/lib/impo/parse";

const list = (xs: string[], max = 15) => (xs.length > max ? `${xs.slice(0, max).join(", ")} y ${xs.length - max} más` : xs.join(", "));

async function main() {
  const only = process.argv.slice(2).map((a) => a.toLowerCase());
  const db = openDb();
  const docs = db
    .select()
    .from(documents)
    .all()
    .filter((d) => d.source === "impo" && d.sourceUrl)
    .filter((d) => !only.length || only.includes((d.shortTitle ?? "").toLowerCase()) || only.includes(d.number ?? ""));
  if (!docs.length) {
    console.error(only.length ? "No hay normas cargadas con esa sigla o número." : "No hay normas de IMPO cargadas.");
    process.exit(1);
  }

  const toImport: string[] = [];
  let failed = 0;
  for (const [i, d] of docs.entries()) {
    if (i > 0) await new Promise((r) => setTimeout(r, 1000)); // de a un pedido por segundo, como el importador
    const name = docLabel(d);
    try {
      const res = await fetch(`${d.sourceUrl}?json=true`, {
        headers: { "User-Agent": "lector-normativo-uy (uso personal)" },
        signal: AbortSignal.timeout(30_000),
      });
      if (!res.ok) throw new Error(`IMPO respondió ${res.status}`);
      const parsed = parseImpoNorm(decodeImpoJson(new Uint8Array(await res.arrayBuffer())));
      const diff = diffNorm(db, d.id, parsed);
      if (!hasChanges(diff)) {
        db.update(documents).set({ fetchedAt: new Date() }).where(eq(documents.id, d.id)).run();
        console.log(`= ${name}: sin cambios`);
        continue;
      }
      toImport.push(d.sourceUrl!);
      console.log(`! ${name}: cambió en IMPO`);
      if (diff.changed.length) console.log(`    con cambios (texto o notas de vigencia): ${list(diff.changed)}`);
      if (diff.added.length) console.log(`    nuevos: ${list(diff.added)}`);
      if (diff.missing.length) console.log(`    ya no figuran: ${list(diff.missing)}`);
      if (diff.withNotes.length) console.log(`    ATENCIÓN, con notas tuyas: ${list(diff.withNotes)}`);
    } catch (err) {
      failed++;
      console.log(`? ${name}: no se pudo consultar (${err instanceof Error ? err.message : err})`);
    }
  }

  console.log("");
  if (toImport.length) {
    console.log(`${toImport.length} de ${docs.length} normas cambiaron. Para traer los cambios (tus notas y vínculos se conservan):`);
    console.log(`  npm run import -- ${toImport.join(" ")}`);
  } else console.log(`Ninguna de las ${docs.length - failed} normas consultadas cambió en IMPO.`);
  if (failed) console.log(`${failed} no se pudieron consultar: probá de nuevo más tarde.`);
}

main().catch((err) => {
  console.error("Error:", err instanceof Error ? err.message : err);
  process.exit(1);
});
