// Uso: npm run backup            → copia en ./respaldos
//      npm run backup -- <carpeta> (por ejemplo una carpeta de Drive u OneDrive)
import { openDb } from "../src/db/client";
import { backupDb, listBackups } from "../src/lib/backup";

const dir = process.argv[2] ?? process.env.BACKUP_DIR ?? "respaldos";
const db = openDb();
const dest = await backupDb(db, dir);
const all = listBackups(dir);
console.log(`Respaldo creado: ${dest}`);
console.log(`Hay ${all.length} respaldo(s) en ${dir}. Para restaurar: cerrá la app y copiá uno sobre data/lector.db.`);
