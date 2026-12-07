// Uso: npm run skill  → export/normativa-penal-uy.zip, para subir como skill en claude.ai
// (Configuración → Capacidades → Skills). Incluye solo las normas: ni notas, ni favoritos, ni sentencias.
import Database from "better-sqlite3";
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { deflateRawSync } from "node:zlib";
import { openDb } from "../src/db/client";
import { formatCivilDate } from "../src/lib/format";

const NAME = "normativa-penal-uy";
const outDir = path.join("export", NAME);
rmSync(outDir, { recursive: true, force: true });
mkdirSync(path.join(outDir, "data"), { recursive: true });

// 1. base reducida: ids enteros, sin tablas personales ni índice FTS (el script lo arma en memoria)
const src = openDb().$client;
const corpusFile = path.join(outDir, "data", "corpus.db");
const out = new Database(corpusFile);
out.exec(`
  create table documents (id integer primary key, kind text, number text, year integer, title text, short_title text,
    promulgated_at text, published_at text, source_url text, fetched_at text, legend text);
  create table sections (id integer primary key, doc_id integer, parent_id integer, level text, key text, number text,
    heading text, text text, notes text, position integer, missing integer);
  create index sections_doc on sections(doc_id, level, number);
  create index sections_parent on sections(parent_id);`);
const docs = src
  .prepare(`select * from documents where kind <> 'sentencia' and source = 'impo' order by kind, number`)
  .all() as Array<Record<string, any>>;
const docId = new Map<string, number>();
const secId = new Map<string, number>();
const insDoc = out.prepare(`insert into documents values (?,?,?,?,?,?,?,?,?,?,?)`);
const insSec = out.prepare(`insert into sections values (?,?,?,?,?,?,?,?,?,?,?)`);
let oldest = Infinity;
out.transaction(() => {
  for (const d of docs) {
    const id = docId.size + 1;
    docId.set(d.id, id);
    oldest = Math.min(oldest, d.fetched_at); // la fecha de corte es la de la norma más vieja
    const fetched = new Date(d.fetched_at).toLocaleDateString("en-CA", { timeZone: "America/Montevideo" });
    insDoc.run(id, d.kind, d.number, d.year, d.title, d.short_title, d.promulgated_at, d.published_at, d.source_url, fetched, d.source_legend);
    const secs = src.prepare(`select * from sections where document_id = ? order by position`).all(d.id) as Array<Record<string, any>>;
    for (const s of secs) secId.set(s.id, secId.size + 1);
    for (const s of secs) {
      insSec.run(secId.get(s.id), id, s.parent_id ? secId.get(s.parent_id) ?? null : null, s.level, s.key, s.number, s.heading,
        s.text, s.source_notes, s.position, s.source_state === "missing_in_source" ? 1 : 0);
    }
  }
})();
out.exec("vacuum");
out.close();

// 2. SKILL.md con la fecha de corte y las siglas
const corte = formatCivilDate(new Date(oldest).toLocaleDateString("en-CA", { timeZone: "America/Montevideo" }));
const siglas = docs.filter((d) => d.short_title).map((d) => d.short_title).join(", ");
const skill = readFileSync("skill/SKILL.md", "utf8")
  .replaceAll("{{CORTE}}", corte!)
  .replaceAll("{{NORMAS}}", String(docs.length))
  .replaceAll("{{SIGLAS}}", siglas);
writeFileSync(path.join(outDir, "SKILL.md"), skill);
mkdirSync(path.join(outDir, "scripts"), { recursive: true });
writeFileSync(path.join(outDir, "scripts", "consulta.py"), readFileSync("skill/consulta.py"));

// 3. zip (formato estándar, sin dependencias)
const files = ["SKILL.md", "scripts/consulta.py", "data/corpus.db"];
const CRC = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
const crc32 = (b: Buffer) => {
  let c = 0xffffffff;
  for (const x of b) c = CRC[(c ^ x) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};
const now = new Date();
const dosTime = (now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1);
const dosDate = ((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate();
const local: Buffer[] = [];
const central: Buffer[] = [];
let offset = 0;
for (const f of files) {
  const data = readFileSync(path.join(outDir, f));
  const comp = deflateRawSync(data, { level: 9 });
  const name = Buffer.from(`${NAME}/${f}`, "utf8");
  const crc = crc32(data);
  const h = Buffer.alloc(30);
  h.writeUInt32LE(0x04034b50, 0); h.writeUInt16LE(20, 4); h.writeUInt16LE(0x0800, 6); h.writeUInt16LE(8, 8); h.writeUInt16LE(dosTime, 10); h.writeUInt16LE(dosDate, 12);
  h.writeUInt32LE(crc, 14); h.writeUInt32LE(comp.length, 18); h.writeUInt32LE(data.length, 22); h.writeUInt16LE(name.length, 26);
  const c = Buffer.alloc(46);
  c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(20, 4); c.writeUInt16LE(20, 6); c.writeUInt16LE(0x0800, 8); c.writeUInt16LE(8, 10); c.writeUInt16LE(dosTime, 12); c.writeUInt16LE(dosDate, 14);
  c.writeUInt32LE(crc, 16); c.writeUInt32LE(comp.length, 20); c.writeUInt32LE(data.length, 24); c.writeUInt16LE(name.length, 28);
  c.writeUInt32LE(offset, 42);
  local.push(h, name, comp);
  central.push(c, name);
  offset += h.length + name.length + comp.length;
}
const cd = Buffer.concat(central);
const end = Buffer.alloc(22);
end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(files.length, 8); end.writeUInt16LE(files.length, 10);
end.writeUInt32LE(cd.length, 12); end.writeUInt32LE(offset, 16);
const zipFile = path.join("export", `${NAME}.zip`);
writeFileSync(zipFile, Buffer.concat([...local, cd, end]));
console.log(`Skill lista: ${zipFile} (${(offset / 1024 / 1024).toFixed(1)} MB, ${docs.length} normas, texto al ${corte}).`);
console.log("Subila en claude.ai: Configuración → Capacidades → Skills → Subir skill.");
