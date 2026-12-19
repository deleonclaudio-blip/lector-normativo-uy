// Copia consistente de la base para bajarla a la computadora. Corre dentro del servidor, sin tsx:
//   fly ssh console -C "node /app/scripts/respaldo-produccion.cjs"   (ruta completa: ssh no arranca en /app)
//   fly ssh sftp get /tmp/respaldo.db respaldo-AAAA-MM-DD.db
// Usa la API de respaldo de SQLite: sirve con la app abierta (copiar el archivo a mano no).
// La copia va a /tmp (disco del contenedor), no al volumen: no le quita lugar a la base.
const Database = require("better-sqlite3");
const fs = require("node:fs");

const src = process.env.DB_PATH || "/data/lector.db";
const dest = process.argv[2] || "/tmp/respaldo.db";
const borrar = () => {
  for (const f of [dest, `${dest}-journal`, `${dest}-wal`, `${dest}-shm`]) fs.rmSync(f, { force: true });
};

(async () => {
  borrar(); // una copia vieja o a medias no se mezcla con la nueva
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
  borrar(); // no dejar una copia a medias ocupando lugar
  try {
    const { bavail, bsize } = fs.statfsSync(require("node:path").dirname(src));
    console.error(`Libre en el volumen de la base: ${Math.round((bavail * bsize) / 1048576)} MB`);
  } catch {}
  process.exit(1);
});
