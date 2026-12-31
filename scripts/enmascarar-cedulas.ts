// Enmascara las cédulas en las sentencias ya guardadas. Solo muestra cantidades e identificadores, nunca textos ni números.
//   npx tsx scripts/enmascarar-cedulas.ts                                   → simulación: abre la base en solo lectura
//   npx tsx scripts/enmascarar-cedulas.ts --aplicar <respaldo.db> <n>       → corrige; n = números que mostró la simulación
import Database from "better-sqlite3";
import { aplicarCedulas, planCedulas, type Plan } from "../src/lib/cedulasBase";

const BASE = process.env.DB_PATH ?? "data/lector.db";
const total = (p: Plan) => p.cambios.reduce((n, x) => n + x.tipos.length, 0);

function informe(p: Plan) {
  for (const tabla of ["sections", "section_history", "judgments"]) {
    const xs = p.cambios.filter((x) => x.tabla === tabla);
    console.log(`\n${tabla}: ${new Set(xs.map((x) => x.documentId)).size} sentencias, ${xs.reduce((n, x) => n + x.tipos.length, 0)} números`);
    for (const t of [...new Set(xs.flatMap((x) => x.tipos))].sort())
      console.log(`  ${t}: ${xs.filter((x) => x.tipos.includes(t)).length} sentencias, ${xs.flatMap((x) => x.tipos).filter((y) => y === t).length} números`);
  }
  console.log("\nOtras columnas con coincidencias (no se modifican):", Object.keys(p.soloContar).length ? p.soloContar : "ninguna");
  console.log("\nCambiarían:", [...new Set(p.cambios.map((x) => x.documentId))].sort().join(" "));
  for (const k of ["otroFormatoValido", "formatoInvalido", "referenciaSinTapar"] as const) {
    const xs = p.revisar.filter((r) => r[k]);
    console.log(`\nPara revisar, ${k}: ${xs.length} sentencias, ${xs.reduce((n, r) => n + r[k], 0)} números\n${xs.map((r) => r.documentId).sort().join(" ")}`);
  }
}

/** El respaldo tiene que estar sano y tener exactamente las mismas secciones que la base. */
function verificarRespaldo(c: Database.Database, archivo: string) {
  const r = new Database(archivo, { readonly: true, fileMustExist: true });
  if (r.pragma("integrity_check", { simple: true }) !== "ok") throw new Error("El respaldo está dañado.");
  r.close();
  c.prepare("attach database ? as respaldo").run(archivo);
  const distintas = c.prepare("select count(*) from (select id, document_id, text from main.sections except select id, document_id, text from respaldo.sections)").pluck().get();
  const resumenes = c.prepare("select count(*) from (select document_id, summary from main.judgments except select document_id, summary from respaldo.judgments)").pluck().get();
  const filas = ["documents", "judgments", "sections", "notes"].every((t) => c.prepare(`select (select count(*) from main.${t}) = (select count(*) from respaldo.${t})`).pluck().get() === 1);
  c.exec("detach database respaldo");
  if (distintas || resumenes || !filas) throw new Error("El respaldo no coincide con la base: hacé uno nuevo.");
}

const [modo, respaldo, esperados] = process.argv.slice(2);
if (modo !== "--aplicar") {
  const c = new Database(BASE, { readonly: true, fileMustExist: true });
  console.log(`SIMULACIÓN sobre ${BASE}: no se escribe nada.`);
  informe(planCedulas(c));
} else {
  if (!respaldo || !esperados) throw new Error("Uso: --aplicar <respaldo.db> <números que mostró la simulación>");
  const c = new Database(BASE, { fileMustExist: true });
  verificarRespaldo(c, respaldo);
  informe(
    aplicarCedulas(c, (p) => {
      if (total(p) !== Number(esperados)) throw new Error(`Se esperaban ${esperados} números y hay ${total(p)}: no se cambió nada. Repetí la simulación.`);
    }),
  );
  // sin esto el texto viejo seguiría en páginas libres y en el archivo WAL
  c.exec("vacuum");
  const [wal] = c.pragma("wal_checkpoint(TRUNCATE)") as { busy: number }[];
  if (wal!.busy) console.error("\nATENCIÓN: otro programa tiene la base abierta y el WAL no se vació. Cerralo y repetí.");
  c.exec("insert into sections_fts(sections_fts, rank) values ('integrity-check', 1)");
  console.log(`\nIntegridad: ${c.pragma("integrity_check", { simple: true })}. Números que quedan por tapar: ${total(planCedulas(c))}.`);
}
