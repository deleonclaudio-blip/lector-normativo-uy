// Carga en lote desde IMPO: los tratados de la lista (impo/treaty.ts) y las leyes que más citan las sentencias
// de la base y no están cargadas. Corre en el servidor, despacio (una consulta cada pocos segundos).

import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import type { DB } from "@/db/client";
import { importNorm } from "@/lib/impo/import";
import { decodeImpoJson } from "@/lib/impo/parse";
import { TREATIES, parseImpoSource, treatyUrl } from "@/lib/impo/treaty";
import { errorText, fetchImpoNorm, fetchWithRetry, type NormFetcher } from "@/lib/impoRevision";

export interface BatchRecord {
  lastAttemptAt?: string;
  /** la carga inicial automática ya se hizo (o se intentó) */
  autoDone?: boolean;
  /** versión de la última carga automática (subir AUTO_VERSION la repite una vez, al arrancar) */
  autoVersion?: number;
  last?: { at: string; loaded: { title: string; documentId: string }[]; failed: { label: string; error: string }[] };
}

const g = globalThis as unknown as { __impoBatch?: BatchRecord; __impoBatchRunning?: { done: number; total: number; current: string } | null; __impoBatchTimer?: boolean };

function fileFor(db: DB): string | null {
  const name = db.$client.name;
  return name && name !== ":memory:" ? path.join(path.dirname(name), "impo-lote.json") : null;
}

export function readBatch(db: DB): BatchRecord {
  const f = fileFor(db);
  if (!f) return g.__impoBatch ?? {};
  try {
    return JSON.parse(readFileSync(f, "utf8")) as BatchRecord;
  } catch {
    return {};
  }
}

function writeBatch(db: DB, r: BatchRecord) {
  const f = fileFor(db);
  if (!f) return void (g.__impoBatch = r);
  try {
    writeFileSync(f, JSON.stringify(r));
  } catch (e) {
    console.error("No pude anotar la carga en lote:", e);
  }
}

export const batchRunning = () => g.__impoBatchRunning ?? null;

/** Tratados de la lista, con la norma cargada si la hay. */
export function treatyStatus(db: DB) {
  // varios instrumentos comparten la página: el principal es el de número sin «/n»
  const loaded = new Map(
    (db.$client.prepare("select source_url url, id from documents where source_url like '%-internacional/%' and kind != 'sentencia' and number not like '%/%'").all() as { url: string; id: string }[]).map((r) => [r.url, r.id]),
  );
  return TREATIES.map((t) => ({ ...t, url: treatyUrl(t.path), documentId: loaded.get(treatyUrl(t.path)) ?? null }));
}

/** Leyes y decretos-leyes citados en más sentencias de la base que no están cargados. */
export function topUnloadedLaws(db: DB, limit = 150, minJudgments = 2): { number: string; judgments: number }[] {
  return db.$client
    .prepare(
      `select substr(target, 3) number, count(distinct judgment_id) judgments from judgment_citations
       where target like 'l:%' and cast(substr(target, 3) as integer) between 9000 and 20999 -- más arriba: leyes extranjeras (Argentina va por la 27.000)
         and substr(target, 3) not in (select number from documents where number is not null and kind != 'sentencia')
       group by target having judgments >= ? order by judgments desc limit ?`,
    )
    .all(minJudgments, limit) as { number: string; judgments: number }[];
}

// Número de ley → año aproximado (las leyes se numeran en orden): se prueba el estimado y los vecinos.
const ANCHORS: Array<[number, number]> = [
  [9000, 1933], [10000, 1941], [11000, 1947], [12000, 1953], [13000, 1961], [13737, 1969], [14068, 1973], [14294, 1974],
  [14470, 1975], [15032, 1980], [15164, 1981], [15476, 1983], [15737, 1985], [15848, 1986], [16137, 1990], [16294, 1992],
  [16431, 1993], [16579, 1994], [16735, 1996], [17008, 1998], [17145, 1999], [17225, 2000], [17296, 2001], [17510, 2002],
  [17815, 2004], [18056, 2006], [18315, 2008], [18561, 2009], [18810, 2011], [19120, 2013], [19293, 2014], [19430, 2016],
  [19580, 2017], [19704, 2018], [19809, 2019], [19889, 2020], [20068, 2022], [20147, 2023], [20350, 2024], [20418, 2025],
  [20479, 2026],
];

export function lawUrlCandidates(number: string): string[] {
  const n = Number(number);
  let est = ANCHORS.at(-1)![1];
  for (let i = 1; i < ANCHORS.length; i++) {
    const [a, ya] = ANCHORS[i - 1];
    const [b, yb] = ANCHORS[i];
    if (n <= b) {
      est = Math.round(ya + ((n - a) / (b - a)) * (yb - ya));
      break;
    }
  }
  if (n < ANCHORS[0][0]) est = ANCHORS[0][1];
  const years = [est, est - 1, est + 1, est - 2, est + 2, est - 3, est + 3];
  // los decretos-leyes son de 1973 a 1985 (números 14.068 a 15.737), pero también de 1933-1934 y 1942-1943
  // (p. ej., el Decreto-Ley 10.272 de 1942): fuera de 1973-1985 se prueban al final, por si no es ley
  const dictadura = n >= 14000 && n < 15738;
  const bases = dictadura ? ["decretos-ley", "leyes"] : ["leyes"];
  const urls = years.flatMap((y) => bases.map((b) => `https://www.impo.com.uy/bases/${b}/${n}-${y}`));
  if (!dictadura && n < 14000) urls.push(...years.map((y) => `https://www.impo.com.uy/bases/decretos-ley/${n}-${y}`));
  return urls;
}

export interface BatchItem {
  label: string;
  /** dirección conocida (tratados) o candidatas (leyes sin año) */
  urls: string[];
  number?: string;
}

/** Ítems por cargar: tratados de la lista que faltan y las leyes más citadas que faltan. */
export function pendingBatchItems(db: DB, laws = 150): BatchItem[] {
  const treaties = treatyStatus(db)
    .filter((t) => !t.documentId)
    .map((t) => ({ label: t.instruments[0].title, urls: [t.url] }));
  const lawItems = topUnloadedLaws(db, laws).map((l) => ({ label: `Ley ${l.number.replace(/\B(?=(\d{3})+(?!\d))/g, ".")}`, urls: lawUrlCandidates(l.number), number: l.number }));
  return [...treaties, ...lawItems];
}

const is404 = (e: unknown) => e instanceof Error && /\b404\b/.test(e.message);

/** Carga los ítems, uno por vez. Devuelve null si ya hay una carga en curso. */
export function startImpoBatch(db: DB, items: BatchItem[], fetcher: NormFetcher = fetchImpoNorm, pauseMs = 8_000, now = new Date()): Promise<BatchRecord> | null {
  if (g.__impoBatchRunning) return null;
  const st = { done: 0, total: items.length, current: "" };
  g.__impoBatchRunning = st;
  writeBatch(db, { ...readBatch(db), lastAttemptAt: now.toISOString() });
  const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
  return (async () => {
    const loaded: { title: string; documentId: string }[] = [];
    const failed: { label: string; error: string }[] = [];
    try {
      for (const [i, it] of items.entries()) {
        st.current = it.label;
        if (i > 0) await wait(pauseMs);
        let error: string | null = "IMPO no la tiene en ninguna de las direcciones probadas";
        for (const [k, url] of it.urls.entries()) {
          if (k > 0) await wait(Math.min(pauseMs, 3_000));
          try {
            const bytes = await fetchWithRetry(fetcher, url, pauseMs ? [5_000, 30_000] : [0, 0]);
            const parsed = parseImpoSource(decodeImpoJson(bytes), url);
            if (it.number && parsed[0].number !== it.number) throw new Error(`IMPO devolvió la norma ${parsed[0].number} en lugar de la ${it.number}`);
            for (const p of parsed) {
              const r = importNorm(db, p, url);
              loaded.push({ title: r.title, documentId: r.documentId });
            }
            error = null;
            break;
          } catch (e) {
            if (is404(e) && it.urls.length > 1) continue; // otro año
            error = errorText(e);
            break;
          }
        }
        if (error) failed.push({ label: it.label, error });
        st.done++;
      }
      const rec: BatchRecord = { ...readBatch(db), last: { at: new Date().toISOString(), loaded, failed } };
      writeBatch(db, rec);
      return rec;
    } finally {
      g.__impoBatchRunning = null;
    }
  })();
}

// 2: leyes citadas en 2 sentencias o más (hasta 150), antes 5 o más (hasta 30)
// 3: reintento tras corregir la búsqueda del año (IMPO responde 200 con una página web, no 404)
const AUTO_VERSION = 3;

/** Una sola vez, unos minutos después de arrancar: carga lo que falta (después, desde la página de carga en lote). */
export function startImpoBatchOnce(db: DB) {
  if (g.__impoBatchTimer) return;
  g.__impoBatchTimer = true;
  setTimeout(() => {
    const rec = readBatch(db);
    if ((rec.autoVersion ?? (rec.autoDone ? 1 : 0)) >= AUTO_VERSION) return;
    writeBatch(db, { ...rec, autoDone: true, autoVersion: AUTO_VERSION });
    startImpoBatch(db, pendingBatchItems(db))?.catch((e) => console.error("Carga en lote de IMPO:", e));
  }, 9 * 60 * 1000).unref?.();
}
