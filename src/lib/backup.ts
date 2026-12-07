import { mkdirSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import type { DB } from "@/db/client";

/** Copia consistente de la base aunque la app esté abierta (API de respaldo de SQLite). */
export async function backupDb(db: DB, dir: string, now = new Date()): Promise<string> {
  mkdirSync(dir, { recursive: true });
  const stamp = now.toISOString().slice(0, 16).replace(/[:T]/g, "-");
  const dest = path.join(dir, `lector-${stamp}.db`);
  await db.$client.backup(dest);
  return dest;
}

export function listBackups(dir: string) {
  try {
    return readdirSync(dir)
      .filter((f) => /^lector-.*\.db$/.test(f))
      .map((f) => ({ file: path.join(dir, f), bytes: statSync(path.join(dir, f)).size }))
      .sort((a, b) => b.file.localeCompare(a.file));
  } catch {
    return [];
  }
}
