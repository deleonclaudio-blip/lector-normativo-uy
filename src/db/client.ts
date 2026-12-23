import Database from "better-sqlite3";
import { drizzle, type BetterSQLite3Database } from "drizzle-orm/better-sqlite3";
import { mkdirSync } from "node:fs";
import path from "node:path";
import { migrateDb } from "./migrate";
import * as schema from "./schema";
import { vigencia } from "../lib/vigencia";
import { courtKey, pliegue } from "../lib/courts";
import { headerDateMismatch } from "../lib/judgmentText";
import { startHeaderDateBackfill } from "../lib/dateFixes";
import { startBjnWeekly } from "../lib/bjnWeekly";
import { startJudgmentCitationIndex } from "../lib/judgmentCitations";
import { startImpoRevisionWeekly } from "../lib/impoRevision";
import { startImpoBatchOnce } from "../lib/impoBatch";

export type DB = BetterSQLite3Database<typeof schema> & { $client: Database.Database };

export function openDb(file = process.env.DB_PATH ?? "data/lector.db"): DB {
  if (file !== ":memory:") mkdirSync(path.dirname(file), { recursive: true });
  const sqlite = new Database(file);
  sqlite.pragma("journal_mode = WAL");
  sqlite.pragma("foreign_keys = ON"); // SQLite las trae apagadas
  // la misma regla de vigencia que el lector, para filtrar y marcar en las consultas
  sqlite.function("vigencia", { deterministic: true }, (text: unknown, notes: unknown) =>
    vigencia(typeof text === "string" ? text : null, typeof notes === "string" ? notes : null).status,
  );
  // búsqueda de sentencias: sin tildes ni mayúsculas, y la sede por su clave («TAP 2°» = «Tribunal Apelaciones Penal 2º Tº»)
  sqlite.function("pliegue", { deterministic: true }, (s: unknown) => (typeof s === "string" ? pliegue(s) : null));
  sqlite.function("clave_sede", { deterministic: true }, (s: unknown) => (typeof s === "string" ? courtKey(s) : null));
  // fecha registrada distinta de la del encabezado de la sentencia (importaciones con la fecha corrida)
  sqlite.function("fecha_dudosa", { deterministic: true }, (t: unknown, d: unknown) =>
    typeof t === "string" && typeof d === "string" && headerDateMismatch(t, d) ? 1 : 0,
  );
  return drizzle(sqlite, { schema }) as DB;
}

// Una conexión por proceso (Next.js recarga módulos en desarrollo).
const g = globalThis as unknown as { __lectorDb?: DB };
export function getDb(): DB {
  if (!g.__lectorDb) {
    const db = openDb();
    migrateDb(db); // primera vez (o tras actualizar el código): crea o actualiza las tablas
    g.__lectorDb = db;
    // sentencias cargadas antes de guardar la fecha del encabezado: se completan solas en segundo plano
    if (process.env.NEXT_PHASE !== "phase-production-build") {
      startHeaderDateBackfill(db);
      void startJudgmentCitationIndex(db);
      // solo en el servidor real: ni en pruebas ni al compilar
      if (process.env.NODE_ENV === "production" && !process.env.E2E && !process.env.VITEST) {
        startBjnWeekly(db);
        startImpoRevisionWeekly(db);
        startImpoBatchOnce(db);
      }
    }
  }
  return g.__lectorDb;
}
