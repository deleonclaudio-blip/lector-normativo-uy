// Copia consistente de la base para bajarla a la computadora. Corre dentro del servidor, sin tsx:
//   fly ssh console -C "node /app/scripts/respaldo-produccion.cjs"   (ruta completa: ssh no arranca en /app)
//   fly ssh sftp get /data/respaldo.db respaldo-AAAA-MM-DD.db
// Usa la API de respaldo de SQLite: sirve con la app abierta (copiar el archivo a mano no).
const Database = require("better-sqlite3");

const src = process.env.DB_PATH || "/data/lector.db";
const dest = process.argv[2] || require("node:path").join(require("node:path").dirname(src), "respaldo.db");

(async () => {
  const db = new Database(src, { readonly: true, fileMustExist: true });
  await db.backup(dest);
  db.close();

  const copy = new Database(dest);
  // un solo archivo, sin -wal ni -shm al lado: lo que se baja es todo
  copy.pragma("journal_mode = DELETE");
  const ok = copy.pragma("integrity_check", { simple: true });
  const n = (t) => copy.prepare(`select count(*) from ${t}`).pluck().get();
  console.log(`Respaldo: ${dest}`);
  console.log(`Integridad: ${ok}`);
  console.log(`Normas y sentencias: ${n("documents")} · notas: ${n("notes")} · favoritos: ${n("favorites")} · vínculos: ${n("links")}`);
  copy.close();
  if (ok !== "ok") process.exit(1);
})().catch((err) => {
  console.error(`No se pudo respaldar: ${err.message}`);
  process.exit(1);
});
