import Database from "better-sqlite3";
import { drizzle, type BetterSQLite3Database } from "drizzle-orm/better-sqlite3";
import { mkdirSync } from "node:fs";
import path from "node:path";
import * as schema from "./schema";

export type DB = BetterSQLite3Database<typeof schema> & { $client: Database.Database };

export function openDb(file = process.env.DB_PATH ?? "data/lector.db"): DB {
  if (file !== ":memory:") mkdirSync(path.dirname(file), { recursive: true });
  const sqlite = new Database(file);
  sqlite.pragma("journal_mode = WAL");
  sqlite.pragma("foreign_keys = ON"); // SQLite las trae apagadas
  return drizzle(sqlite, { schema }) as DB;
}

// Una conexión por proceso (Next.js recarga módulos en desarrollo).
const g = globalThis as unknown as { __lectorDb?: DB };
export function getDb(): DB {
  g.__lectorDb ??= openDb();
  return g.__lectorDb;
}
