import { openDb } from "../src/db/client";
import { migrateDb } from "../src/db/migrate";

const db = openDb();
migrateDb(db);
console.log("Base de datos lista:", db.$client.name);
