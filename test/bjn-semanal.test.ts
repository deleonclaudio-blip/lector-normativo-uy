import { describe, expect, it } from "vitest";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { openDb } from "@/db/client";
import { migrateDb } from "@/db/migrate";
import { readWeekly, weeklyDue, weeklyTick } from "@/lib/bjnWeekly";
import type { BjnNewState } from "@/lib/bjnNew";

// 04:00 de Montevideo (UTC−3) = 07:00 UTC
const madrugada = new Date("2026-12-22T07:00:00Z");
const tarde = new Date("2026-12-22T18:00:00Z");
const hace = (dias: number, base = madrugada) => new Date(base.getTime() - dias * 86_400_000).toISOString();

describe("búsqueda semanal de sentencias nuevas", () => {
  it("toca de madrugada, una vez por semana y no más de un intento por día", () => {
    expect(weeklyDue({}, madrugada)).toBe(true);
    expect(weeklyDue({}, tarde)).toBe(false);
    expect(weeklyDue({ lastOkAt: hace(3), lastAttemptAt: hace(3) }, madrugada)).toBe(false);
    expect(weeklyDue({ lastOkAt: hace(7), lastAttemptAt: hace(7) }, madrugada)).toBe(true);
    // falló hace 2 h: espera al día siguiente
    expect(weeklyDue({ lastOkAt: hace(8), lastAttemptAt: hace(2 / 24) }, madrugada)).toBe(false);
    expect(weeklyDue({ lastOkAt: hace(8), lastAttemptAt: hace(1) }, madrugada)).toBe(true);
  });

  it("anota el resultado y, si la BJN la frena, deja el error para reintentar", async () => {
    const dir = mkdtempSync(path.join(tmpdir(), "semanal-"));
    const db = openDb(path.join(dir, "lector.db"));
    migrateDb(db);
    const fin = (extra: Partial<BjnNewState>): BjnNewState => ({ running: false, full: false, saved: 0, known: 0, incomplete: 0, failed: 0, ...extra });
    expect(await weeklyTick(db, tarde, () => Promise.resolve(fin({})))).toBe(false); // fuera de hora
    expect(await weeklyTick(db, madrugada, () => Promise.resolve(fin({ error: "La BJN pidió verificar que no es un robot." })))).toBe(true);
    expect(readWeekly(db)).toMatchObject({ lastAttemptAt: madrugada.toISOString(), lastError: expect.stringMatching(/robot/) });
    expect(readWeekly(db).lastOkAt).toBeUndefined();
    const otroDia = new Date(madrugada.getTime() + 86_400_000);
    expect(await weeklyTick(db, otroDia, () => Promise.resolve(fin({ saved: 4 })))).toBe(true);
    expect(readWeekly(db)).toMatchObject({ lastSaved: 4 });
    expect(readWeekly(db).lastOkAt).toBeTruthy();
    expect(readWeekly(db).lastError).toBeUndefined();
  });
});
