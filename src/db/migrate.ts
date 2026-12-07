import { migrate } from "drizzle-orm/better-sqlite3/migrator";
import { readFileSync } from "node:fs";
import path from "node:path";
import type { DB } from "./client";

export function migrateDb(db: DB, root = process.cwd()) {
  migrate(db, { migrationsFolder: path.join(root, "drizzle") });
  db.$client.exec(readFileSync(path.join(root, "src/db/fts.sql"), "utf8"));
}
