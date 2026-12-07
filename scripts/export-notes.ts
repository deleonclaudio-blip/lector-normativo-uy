// Uso: npm run export-notes               → export/notas-AAAA-MM-DD.md
//      npm run export-notes -- --con-texto  (incluye el texto de cada artículo comentado)
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { openDb } from "../src/db/client";
import { exportNotesMarkdown } from "../src/lib/export";

const withText = process.argv.includes("--con-texto");
const md = exportNotesMarkdown(openDb(), { withText });
mkdirSync("export", { recursive: true });
const file = path.join("export", `notas-${new Date().toISOString().slice(0, 10)}.md`);
writeFileSync(file, md);
console.log(`Notas exportadas a ${file}`);
