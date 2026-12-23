// Revisión semanal de las normas cargadas contra IMPO, dentro del servidor (la máquina de Fly está siempre
// encendida). Vuelve a traer cada norma, despacio, y la actualiza con importNorm, que nunca borra artículos
// (los que ya no vienen quedan marcados) y guarda el texto anterior en el historial: notas y vínculos quedan.

import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import type { DB } from "@/db/client";
import { importNorm } from "@/lib/impo/import";
import { decodeImpoJson, type ParsedNorm } from "@/lib/impo/parse";
import { parseImpoSource } from "@/lib/impo/treaty";

export type NormFetcher = (sourceUrl: string) => Promise<Uint8Array>;

export const fetchImpoNorm: NormFetcher = async (sourceUrl) => {
  const res = await fetch(`${sourceUrl}?json=true`, {
    headers: { "User-Agent": "lector-normativo-uy (uso personal)" },
    signal: AbortSignal.timeout(60_000),
  });
  if (!res.ok) throw Object.assign(new Error(`IMPO respondió ${res.status}`), { retry: res.status >= 500 || res.status === 429 });
  const bytes = new Uint8Array(await res.arrayBuffer());
  // si la norma no existe en esa dirección (p. ej., año equivocado), IMPO responde 200 con una página web, no 404
  if (/html/i.test(res.headers.get("content-type") ?? "") || bytes[0] === 0x3c) throw new Error("IMPO no tiene una norma en esa dirección (404)");
  return bytes;
};

/** «fetch failed» no dice nada: agrega la causa (conexión cortada, tiempo agotado…). */
export function errorText(e: unknown): string {
  if (!(e instanceof Error)) return String(e);
  if (e.name === "TimeoutError") return "IMPO no respondió en 60 segundos";
  const c = (e as { cause?: { code?: string; message?: string } }).cause;
  const why = c?.code ?? c?.message;
  return why && e.message === "fetch failed" ? `no se pudo conectar con IMPO (${why})` : e.message;
}

/** Errores de red o del sitio, que suelen andar al reintentar; no los de contenido. */
const retryable = (e: unknown) =>
  e instanceof Error && (e.message === "fetch failed" || e.name === "TimeoutError" || (e as { retry?: boolean }).retry === true);

/** Trae la norma, con hasta dos reintentos (cada uno abre una conexión nueva). */
export async function fetchWithRetry(fetcher: NormFetcher, url: string, delays: number[]): Promise<Uint8Array> {
  for (let i = 0; ; i++) {
    try {
      return await fetcher(url);
    } catch (e) {
      if (i >= delays.length || !retryable(e)) throw e;
      await new Promise((r) => setTimeout(r, delays[i]));
    }
  }
}

export interface RevisionItem {
  documentId: string;
  title: string;
  changed: number;
  added: number;
  missing: number;
  changedWithNotes: string[];
}

export interface RevisionRecord {
  lastAttemptAt?: string;
  lastOkAt?: string;
  lastError?: string;
  last?: { at: string; checked: number; changes: RevisionItem[]; failed: { documentId: string; title: string; error: string }[] };
}

const DAY = 24 * 60 * 60 * 1000;

function fileFor(db: DB): string | null {
  const name = db.$client.name;
  return name && name !== ":memory:" ? path.join(path.dirname(name), "impo-revision.json") : null;
}

const g = globalThis as unknown as { __impoRev?: RevisionRecord; __impoRevRunning?: { done: number; total: number; retrying?: number } | null; __impoRevTimer?: boolean };

export function readRevision(db: DB): RevisionRecord {
  const f = fileFor(db);
  if (!f) return g.__impoRev ?? {};
  try {
    return JSON.parse(readFileSync(f, "utf8")) as RevisionRecord;
  } catch {
    return {};
  }
}

function writeRevision(db: DB, r: RevisionRecord) {
  const f = fileFor(db);
  if (!f) {
    g.__impoRev = r;
    return;
  }
  try {
    writeFileSync(f, JSON.stringify(r));
  } catch (e) {
    console.error("No pude anotar la revisión de IMPO:", e);
  }
}

export function revisionRunning() {
  return g.__impoRevRunning ?? null;
}

/**
 * Control antes de guardar: si IMPO devuelve bastante menos artículos de los que hay (página a medias,
 * error del sitio), no se toca la norma, para no marcar como «ya no está» artículos que siguen vigentes.
 */
export function suspiciousShrink(db: DB, documentId: string, parsed: ParsedNorm): string | null {
  const now = parsed.items.filter((i) => i.level === "articulo").length;
  const before = db.$client
    .prepare("select count(*) from sections where document_id = ? and level = 'articulo' and source_state = 'present'")
    .pluck()
    .get(documentId) as number;
  if (before >= 5 && now < before * 0.8) return `IMPO devolvió ${now} artículos y había ${before}: no se actualizó, por las dudas`;
  return null;
}

/** Revisa todas las normas de IMPO. Devuelve null si ya hay una revisión en curso. */
export function startImpoRevision(db: DB, fetcher: NormFetcher = fetchImpoNorm, pauseMs = 15_000, now = new Date()): Promise<RevisionRecord> | null {
  if (g.__impoRevRunning) return null;
  const docs = db.$client
    .prepare("select id, number, coalesce(short_title, title) title, source_url url from documents where kind != 'sentencia' and source = 'impo' and source_url is not null order by title")
    .all() as { id: string; number: string | null; title: string; url: string }[];
  const st: { done: number; total: number; retrying?: number } = { done: 0, total: docs.length };
  g.__impoRevRunning = st;
  writeRevision(db, { ...readRevision(db), lastAttemptAt: now.toISOString() });
  return (async () => {
    const changes: RevisionItem[] = [];
    const failed: { documentId: string; title: string; error: string }[] = [];
    try {
      // segunda pasada, 2 minutos después, para las que fallaron por la red (cortes momentáneos, p. ej. EAI_AGAIN)
      const tryOne = async (d: (typeof docs)[number]): Promise<unknown> => {
        try {
          // una página de tratado puede traer varios instrumentos: el de esta norma, por su número
          const all = parseImpoSource(decodeImpoJson(await fetchWithRetry(fetcher, d.url, pauseMs ? [5_000, 30_000] : [0, 0])), d.url);
          const parsed = all.length === 1 ? all[0] : all.find((p) => p.number === d.number);
          if (!parsed) throw new Error("IMPO ya no trae este instrumento en esa página");
          const bad = suspiciousShrink(db, d.id, parsed);
          if (bad) throw new Error(bad);
          const r = importNorm(db, parsed, d.url);
          if (r.documentId !== d.id) throw new Error("IMPO devolvió otra norma en esa dirección");
          if (r.sectionsAdded || r.sectionsChanged || r.sectionsMissing)
            changes.push({ documentId: d.id, title: d.title, changed: r.sectionsChanged, added: r.sectionsAdded, missing: r.sectionsMissing, changedWithNotes: r.changedWithNotes });
          return null;
        } catch (e) {
          return e;
        }
      };
      const network: typeof docs = [];
      for (const [i, d] of docs.entries()) {
        if (i > 0) await new Promise((r) => setTimeout(r, pauseMs));
        const e = await tryOne(d);
        if (e && retryable(e)) network.push(d);
        else if (e) failed.push({ documentId: d.id, title: d.title, error: errorText(e) });
        st.done++;
      }
      if (network.length) st.retrying = network.length;
      if (network.length) await new Promise((r) => setTimeout(r, pauseMs ? 120_000 : 0));
      for (const [i, d] of network.entries()) {
        if (i > 0) await new Promise((r) => setTimeout(r, pauseMs));
        const e = await tryOne(d);
        if (e) failed.push({ documentId: d.id, title: d.title, error: errorText(e) });
      }
      const at = new Date().toISOString();
      const rec: RevisionRecord = {
        ...readRevision(db),
        last: { at, checked: docs.length - failed.length, changes, failed },
        ...(failed.length === docs.length && docs.length ? { lastError: "No se pudo leer ninguna norma de IMPO" } : { lastOkAt: at, lastError: undefined }),
      };
      writeRevision(db, rec);
      return rec;
    } finally {
      g.__impoRevRunning = null;
    }
  })();
}

const ago = (iso: string | undefined, now: Date) => (iso ? now.getTime() - Date.parse(iso) : Infinity);

/**
 * Los domingos de 4 a 7 de la mañana de Montevideo (una revisión a mano no corre el día). Si la del domingo
 * falla o no se pudo hacer (servidor caído), se pone al día la madrugada siguiente.
 */
export function revisionDue(r: RevisionRecord, now = new Date()): boolean {
  const parts = new Intl.DateTimeFormat("en-US", { timeZone: "America/Montevideo", hour: "numeric", hourCycle: "h23", weekday: "short" }).formatToParts(now);
  const hour = Number(parts.find((p) => p.type === "hour")!.value);
  const sunday = parts.find((p) => p.type === "weekday")!.value === "Sun";
  if (hour < 4 || hour >= 7 || ago(r.lastAttemptAt, now) < 20 * 60 * 60 * 1000) return false;
  return sunday || ago(r.lastOkAt, now) >= 8 * DAY;
}

export async function revisionTick(db: DB, now = new Date()): Promise<boolean> {
  if (!revisionDue(readRevision(db), now)) return false;
  const run = startImpoRevision(db, fetchImpoNorm, 15_000, now);
  if (!run) return false;
  await run;
  return true;
}

/** En el servidor: revisa cada 30 minutos si toca la revisión semanal. */
export function startImpoRevisionWeekly(db: DB) {
  if (g.__impoRevTimer) return;
  g.__impoRevTimer = true;
  const tick = () => {
    revisionTick(db).catch((e) => console.error("Revisión semanal de IMPO:", e));
  };
  setTimeout(tick, 7 * 60 * 1000).unref?.();
  setInterval(tick, 30 * 60 * 1000).unref?.();
}

/** Artículos cuyo texto cambió (con fecha), de las últimas semanas, por norma. */
export function recentNormChanges(db: DB, days = 120) {
  const since = Date.now() - days * DAY;
  return db.$client
    .prepare(
      `select d.id documentId, coalesce(d.short_title, d.title) title, s.key, s.number, s.level, s.source_state state, max(h.saved_at) at
       from section_history h join sections s on s.id = h.section_id join documents d on d.id = h.document_id
       where h.saved_at >= ? and d.kind != 'sentencia' and s.level = 'articulo'
       group by s.id
       union all
       select d.id, coalesce(d.short_title, d.title), s.key, s.number, s.level, s.source_state, s.updated_at
       from sections s join documents d on d.id = s.document_id
       where s.source_state = 'missing_in_source' and s.level = 'articulo' and s.updated_at >= ? and d.kind != 'sentencia'
         and not exists (select 1 from section_history h where h.section_id = s.id and h.saved_at >= ?)
       order by 7 desc limit 500`,
    )
    .all(since, since, since) as { documentId: string; title: string; key: string; number: string | null; level: string; state: string; at: number }[];
}

/** Artículos nuevos que trajo una actualización (no los de la primera carga de la norma). */
export function recentNormAdditions(db: DB, days = 120) {
  const since = Date.now() - days * DAY;
  return db.$client
    .prepare(
      `select d.id documentId, coalesce(d.short_title, d.title) title, s.key, s.number, s.level, s.created_at at
       from sections s join documents d on d.id = s.document_id
       where s.created_at >= ? and s.created_at > d.created_at + 86400000 and d.kind != 'sentencia' and s.level = 'articulo'
       order by at desc, d.title, s.position limit 300`,
    )
    .all(since) as { documentId: string; title: string; key: string; number: string | null; level: string; at: number }[];
}
