import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import type { DB } from "@/db/client";
import { bjnBusy, startBjnNew } from "@/lib/bjnNew";

/**
 * Búsqueda semanal automática de sentencias nuevas en la BJN, dentro del servidor (la máquina de Fly
 * está siempre encendida). Corre de madrugada, como mucho una vez por semana; si falla (p. ej., la BJN
 * pide captcha), lo reintenta al día siguiente. Nunca a la vez que otra consulta a la BJN.
 */

export interface WeeklyRecord {
  lastAttemptAt?: string;
  lastOkAt?: string;
  lastSaved?: number;
  lastError?: string;
}

const DAY = 24 * 60 * 60 * 1000;

function fileFor(db: DB): string | null {
  const name = db.$client.name;
  return name && name !== ":memory:" ? path.join(path.dirname(name), "bjn-semanal.json") : null;
}

export function readWeekly(db: DB): WeeklyRecord {
  const f = fileFor(db);
  if (!f) return {};
  try {
    return JSON.parse(readFileSync(f, "utf8")) as WeeklyRecord;
  } catch {
    return {};
  }
}

function writeWeekly(db: DB, r: WeeklyRecord) {
  const f = fileFor(db);
  if (!f) return;
  try {
    writeFileSync(f, JSON.stringify(r));
  } catch (e) {
    console.error("No pude anotar la búsqueda semanal de la BJN:", e);
  }
}

const ago = (iso: string | undefined, now: Date) => (iso ? now.getTime() - Date.parse(iso) : Infinity);

/** ¿Toca correrla ahora? Una vez por semana, de 3 a 6 de la mañana de Montevideo, y no más de un intento por día. */
export function weeklyDue(r: WeeklyRecord, now = new Date()): boolean {
  const hour = Number(new Intl.DateTimeFormat("en-US", { timeZone: "America/Montevideo", hour: "numeric", hourCycle: "h23" }).format(now));
  return hour >= 3 && hour < 6 && ago(r.lastOkAt, now) >= 7 * DAY - 6 * 60 * 60 * 1000 && ago(r.lastAttemptAt, now) >= 20 * 60 * 60 * 1000;
}

/** Una revisión: si toca y la BJN está libre, corre la búsqueda y anota el resultado. */
export async function weeklyTick(db: DB, now = new Date(), start = startBjnNew): Promise<boolean> {
  const r = readWeekly(db);
  if (!weeklyDue(r, now) || bjnBusy()) return false;
  const run = start(db);
  if (!run) return false;
  writeWeekly(db, { ...r, lastAttemptAt: now.toISOString() });
  const st = await run;
  writeWeekly(db, {
    ...readWeekly(db),
    ...(st.error ? { lastError: st.error } : { lastOkAt: new Date().toISOString(), lastSaved: st.saved, lastError: undefined }),
  });
  return true;
}

const g = globalThis as unknown as { __bjnWeekly?: boolean };

/** En el servidor: revisa cada 30 minutos si toca la búsqueda semanal. */
export function startBjnWeekly(db: DB) {
  if (g.__bjnWeekly) return;
  g.__bjnWeekly = true;
  const tick = () => {
    weeklyTick(db).catch((e) => console.error("Búsqueda semanal de la BJN:", e));
  };
  setTimeout(tick, 5 * 60 * 1000).unref?.();
  setInterval(tick, 30 * 60 * 1000).unref?.();
}
