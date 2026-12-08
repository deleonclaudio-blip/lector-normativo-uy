// Uso: npm run delete-norm -- 19831        (por número o sigla)
// Borra una norma de la base. Se niega si tiene notas, favoritos o vínculos tuyos.
// Si la norma sigue en corpus.txt, `npm run import -- --corpus` la vuelve a traer: sacala de ahí también.
import { readFileSync } from "node:fs";
import { openDb } from "../src/db/client";
import { documents } from "../src/db/schema";
import { deleteNorm } from "../src/lib/documents";
import { docLabel } from "../src/lib/labels";

const arg = process.argv.slice(2).join(" ").trim().toLowerCase().replace(/\./g, "");
if (!arg) {
  console.error("Uso: npm run delete-norm -- <número o sigla>");
  process.exit(1);
}
const db = openDb();
const found = db
  .select()
  .from(documents)
  .all()
  .filter((d) => d.kind !== "sentencia" && (d.number === arg || (d.shortTitle ?? "").toLowerCase() === arg));
if (found.length !== 1) {
  console.error(found.length ? `Hay ${found.length} normas con «${arg}»: usá la sigla.` : `No hay ninguna norma cargada con «${arg}».`);
  process.exit(1);
}
try {
  const d = deleteNorm(db, found[0].id);
  console.log(`Borrada: ${docLabel(d)} (${d.title}).`);
  const inCorpus = readFileSync("corpus.txt", "utf8")
    .split("\n")
    .some((l) => d.sourceUrl && l.replace(/#.*/, "").trim() === d.sourceUrl);
  if (inCorpus) console.log("Sigue en corpus.txt: el próximo `npm run import -- --corpus` la vuelve a cargar.");
} catch (err) {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
}
