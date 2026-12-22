import { createReadStream, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { Readable } from "node:stream";
import { createGzip } from "node:zlib";
import Database from "better-sqlite3";
import type { DB } from "@/db/client";

/**
 * Respaldo para bajar desde el navegador: copia consistente de la base (API de respaldo de SQLite, sirve con la app
 * abierta), comprobada, en un solo archivo y comprimida al vuelo. La copia va al disco temporal del contenedor, no al
 * volumen, y se borra al terminar.
 */

export interface DownloadRecord {
  lastAt?: number;
  lastBytes?: number;
}

const g = globalThis as unknown as { __respaldoEnCurso?: boolean };

function recordFile(db: DB): string | null {
  const name = db.$client.name;
  return name && name !== ":memory:" ? path.join(path.dirname(name), "respaldo-descargado.json") : null;
}

export function readDownloadRecord(db: DB): DownloadRecord {
  const f = recordFile(db);
  if (!f) return {};
  try {
    return JSON.parse(readFileSync(f, "utf8")) as DownloadRecord;
  } catch {
    return {};
  }
}

export class BackupBusy extends Error {}

/** Arma la copia y devuelve el flujo comprimido. Al terminar de mandarse se anota la fecha y se borra la copia. */
export async function backupDownload(db: DB, dir = tmpdir()): Promise<{ stream: ReadableStream<Uint8Array>; name: string; rawBytes: number }> {
  if (g.__respaldoEnCurso) throw new BackupBusy("Ya se está armando un respaldo: esperá a que termine.");
  g.__respaldoEnCurso = true;
  const dest = path.join(dir, `cadef-respaldo-${process.pid}-${Date.now()}.db`);
  const cleanup = () => {
    for (const f of [dest, `${dest}-journal`, `${dest}-wal`, `${dest}-shm`]) rmSync(f, { force: true });
    g.__respaldoEnCurso = false;
  };
  try {
    await db.$client.backup(dest);
    const copy = new Database(dest);
    copy.pragma("journal_mode = DELETE"); // un solo archivo, sin -wal al lado
    const ok = copy.pragma("quick_check", { simple: true });
    copy.close();
    if (ok !== "ok") throw new Error(`La copia no pasó la comprobación (${String(ok)}).`);
  } catch (e) {
    cleanup();
    throw e;
  }
  const rawBytes = statSync(dest).size;
  const gzip = createGzip({ level: 6 });
  const src = createReadStream(dest);
  src.on("error", (e) => gzip.destroy(e));
  let sent = false;
  gzip.on("end", () => (sent = true));
  gzip.on("close", () => {
    cleanup();
    const f = recordFile(db);
    if (sent && f) writeFileSync(f, JSON.stringify({ lastAt: Date.now(), lastBytes: rawBytes } satisfies DownloadRecord));
  });
  src.pipe(gzip);
  const day = new Date().toLocaleDateString("en-CA", { timeZone: "America/Montevideo" });
  return { stream: Readable.toWeb(gzip) as ReadableStream<Uint8Array>, name: `cadef-respaldo-${day}.db.gz`, rawBytes };
}
