import { getTableConfig, SQLiteTable } from "drizzle-orm/sqlite-core";
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { expect, it } from "vitest";
import { openDb, type DB } from "@/db/client";
import { migrateDb } from "@/db/migrate";
import * as schema from "@/db/schema";

const RAIZ = path.resolve(import.meta.dirname, "..");
const diario = JSON.parse(readFileSync(path.join(RAIZ, "drizzle/meta/_journal.json"), "utf8")) as { entries: { idx: number; when: number; tag: string }[] };

/** Todas las tablas y columnas de src/db/schema.ts, con su tipo y si admiten vacío, tienen que estar en la base. */
function comparar(db: DB) {
  const tablas = Object.values(schema).filter((x): x is SQLiteTable => x instanceof SQLiteTable).map(getTableConfig);
  expect(tablas.length).toBeGreaterThan(15);
  for (const t of tablas) {
    const hay = (db.$client.pragma(`table_info("${t.name}")`) as { name: string; type: string; notnull: number }[]).map((c) => `${c.name} ${c.type.toLowerCase()} ${c.notnull}`).sort();
    expect(hay, t.name).toEqual(t.columns.map((c) => `${c.name} ${c.getSQLType()} ${Number(c.notNull)}`).sort());
    const indices = db.$client.prepare("select name from sqlite_master where type = 'index' and tbl_name = ?").pluck().all(t.name);
    for (const i of t.indexes) expect(indices, t.name).toContain(i.config.name);
  }
  expect(db.$client.prepare("select count(*) from __drizzle_migrations").pluck().get()).toBe(diario.entries.length);
}

it("las fechas de las migraciones van en aumento: si no, una base ya publicada las saltearía sin avisar", () => {
  diario.entries.forEach((e, i) => {
    expect(e.idx).toBe(i);
    if (i) expect(e.when, e.tag).toBeGreaterThan(diario.entries[i - 1]!.when);
  });
});

it("base vacía: quedan todas las tablas y columnas", () => {
  const db = openDb(":memory:");
  migrateDb(db, RAIZ);
  comparar(db);
});

it("base con las migraciones publicadas hasta el 29/12/2026 (0000 a 0013): se completa", () => {
  const dir = mkdtempSync(path.join(tmpdir(), "cadef-mig-"));
  try {
    cpSync(path.join(RAIZ, "drizzle"), path.join(dir, "drizzle"), { recursive: true });
    cpSync(path.join(RAIZ, "src/db/fts.sql"), path.join(dir, "src/db/fts.sql"));
    writeFileSync(path.join(dir, "drizzle/meta/_journal.json"), JSON.stringify({ ...diario, entries: diario.entries.slice(0, 14) }));
    const db = openDb(":memory:");
    migrateDb(db, dir);
    expect(db.$client.prepare("select count(*) from sqlite_master where name = 'nonworking_days'").pluck().get()).toBe(0);
    migrateDb(db, RAIZ);
    comparar(db);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
