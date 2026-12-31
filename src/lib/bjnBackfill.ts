import { readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import type { DB } from "@/db/client";
import { enmascararCedulas } from "@/lib/cedulas";
import { BJN_MATERIAS, BjnRateLimit, bjnSearch, bjnSummary, bjnType, bjnUrl, type BjnSearch } from "@/lib/bjn";

/**
 * Completa el tipo y el resumen de las sentencias importadas de la BJN, recorriendo el buscador de la BJN
 * por páginas (50 sentencias por consulta, con pausas), en segundo plano y a pedido del usuario.
 * Nunca pisa lo cargado: solo completa lo que falta.
 */

export interface BjnBackfillState {
  running: boolean;
  startedAt?: string;
  finishedAt?: string;
  materia?: string;
  page?: number;
  pages?: number;
  /** sentencias de CADEF encontradas en la BJN en esta pasada */
  matched: number;
  types: number;
  summaries: number;
  /** buscadas por número sin resultado: quedan marcadas como «no están en la BJN» */
  notFound: number;
  error?: string;
}

const g = globalThis as unknown as { __bjnBackfill?: BjnBackfillState; __bjnNew?: { running: boolean } };
const idle = (): BjnBackfillState => ({ running: false, matched: 0, types: 0, summaries: 0, notFound: 0 });

export function bjnBackfillState(): BjnBackfillState {
  return g.__bjnBackfill ?? idle();
}

const PREFIX = "https://bjn.poderjudicial.gub.uy/?sentencia=";

/** Las revisadas que la BJN no devolvió (para mirarlas a mano). */
export function bjnNotFoundList(db: DB, limit = 50): { id: string; title: string }[] {
  return db.$client
    .prepare(
      `select d.id, d.title from judgments j join documents d on d.id = j.document_id
       where j.bjn_not_found = 1 order by j.decided_at desc limit ?`,
    )
    .all(limit) as { id: string; title: string }[];
}

/** Sentencias importadas de la BJN que todavía no se buscaron allí. */
export function bjnPending(db: DB): number {
  return (
    db.$client
      .prepare(
        `select count(*) n from judgments j join documents d on d.id = j.document_id
         where d.source_url like ? and j.bjn_checked_at is null`,
      )
      .get(`${PREFIX}%`) as { n: number }
  ).n;
}

export interface BackfillOptions {
  search?: BjnSearch;
  size?: number;
  delayMs?: number;
  /** esperas ante «demasiadas consultas»; después de la última, se detiene */
  retryMs?: number[];
  sleep?: (ms: number) => Promise<void>;
  /** con menos pendientes que esto, se buscan directo por número, sin recorrer las páginas */
  directBelow?: number;
  /** archivo donde se anota por qué página va, para seguir de ahí; null = no anotar */
  progressFile?: string | null;
}

interface Progress {
  materia: number;
  page: number;
}

/** Junto a la base: así sobrevive a un reinicio o a una publicación nueva. */
function defaultProgressFile(db: DB): string | null {
  const name = db.$client.name;
  return name && name !== ":memory:" ? path.join(path.dirname(name), "bjn-progreso.json") : null;
}

function readProgress(file: string | null): Progress {
  if (!file) return { materia: 0, page: 1 };
  try {
    const p = JSON.parse(readFileSync(file, "utf8")) as Partial<Progress>;
    const materia = Number.isInteger(p.materia) && p.materia! >= 0 ? p.materia! : 0;
    const page = Number.isInteger(p.page) && p.page! >= 1 ? p.page! : 1;
    return { materia, page };
  } catch {
    return { materia: 0, page: 1 };
  }
}

function writeProgress(file: string | null, p: Progress | null) {
  if (!file) return;
  try {
    if (p) writeFileSync(file, JSON.stringify(p));
    else rmSync(file, { force: true });
  } catch (e) {
    console.error("No pude anotar el avance de la BJN:", e);
  }
}

/** Arranca la pasada si no hay una en curso. Devuelve false si ya estaba corriendo. */
export function startBjnBackfill(db: DB, opts: BackfillOptions = {}): boolean {
  // nunca a la vez que la búsqueda de sentencias nuevas: la BJN bloquea si se la consulta seguido
  if (g.__bjnBackfill?.running || g.__bjnNew?.running) return false;
  g.__bjnBackfill = { ...idle(), running: true, startedAt: new Date().toISOString() };
  void runBjnBackfill(db, opts);
  return true;
}

export async function runBjnBackfill(db: DB, opts: BackfillOptions = {}): Promise<BjnBackfillState> {
  const search = opts.search ?? bjnSearch;
  const size = opts.size ?? 50;
  // la BJN pide captcha si se la consulta seguido (pasó con una consulta cada 4 s): una cada 30 s
  const delayMs = opts.delayMs ?? 30_000;
  const progressFile = opts.progressFile === undefined ? defaultProgressFile(db) : opts.progressFile;
  const from = readProgress(progressFile);
  const retryMs = opts.retryMs ?? [90_000, 180_000, 300_000];
  const sleep = opts.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  const state: BjnBackfillState = g.__bjnBackfill?.running
    ? g.__bjnBackfill
    : (g.__bjnBackfill = { ...idle(), running: true, startedAt: new Date().toISOString() });

  // enlace → id de las pendientes; se cargan una vez para no consultar la base por cada resultado
  const pending = new Map(
    (
      db.$client
        .prepare(
          `select d.source_url as url, j.document_id as id, j.judgment_number as num from judgments j join documents d on d.id = j.document_id
           where d.source_url like ? and j.bjn_checked_at is null`,
        )
        .all(`${PREFIX}%`) as { url: string; id: string; num: string | null }[]
    ).map((r) => [r.url, r]),
  );
  const upd = db.$client.prepare(
    `update judgments set judgment_type = ?, judgment_type_auto = ?, summary = coalesce(summary, ?), bjn_checked_at = ?
     where document_id = ? and bjn_checked_at is null`,
  );

  const notFound = db.$client.prepare("update judgments set bjn_checked_at = ?, bjn_not_found = 1 where document_id = ?");
  const current = db.$client.prepare("select judgment_type t, judgment_type_auto a, summary s from judgments where document_id = ?");

  const apply = (hits: { _id: string; _source: Record<string, unknown> }[]) => {
    const now = new Date().toISOString();
    db.$client.transaction(() => {
      for (const hit of hits) {
        const row = pending.get(bjnUrl(hit._id));
        if (!row) continue;
        pending.delete(bjnUrl(hit._id));
        const type = bjnType(hit._source);
        const raw = bjnSummary(hit._source);
        const summary = raw && enmascararCedulas(raw).texto;
        const before = current.get(row.id) as { t: string | null; a: number | null; s: string | null };
        // el dato de la BJN completa lo que falta y manda sobre lo detectado; no pisa lo elegido a mano ni lo guardado antes
        const usar = Boolean(type) && (!before.t || before.a === 1);
        upd.run(usar ? type : before.t, usar ? 0 : before.a, summary, now, row.id);
        state.matched++;
        if (usar && type !== before.t) state.types++;
        if (!before.s && summary) state.summaries++;
      }
    })();
  };

  const fetchPage = async (materia: string, page: number, numero?: string) => {
    for (let attempt = 0; ; attempt++) {
      try {
        // por número vienen las de ese número de todas las sedes y años: se piden más
        return await search(materia, page, numero ? 100 : size, numero);
      } catch (err) {
        if (!(err instanceof BjnRateLimit) || err.captcha || attempt >= retryMs.length) throw err;
        await sleep(retryMs[attempt]!);
      }
    }
  };

  try {
    let first = true;
    // sigue desde la página en que quedó la vez anterior (si la BJN sumó sentencias nuevas, las listas se corren
    // un poco: las que queden salteadas las levanta la búsqueda por número)
    // pocas pendientes: recorrer cientos de páginas por ellas no vale la pena; van directo por número
    const direct = pending.size < (opts.directBelow ?? 200);
    for (let mi = direct ? BJN_MATERIAS.length : from.materia; mi < BJN_MATERIAS.length; mi++) {
      if (!pending.size) break;
      const materia = BJN_MATERIAS[mi]!;
      state.materia = materia;
      for (let page = mi === from.materia ? from.page : 1, pages = page; page <= pages && pending.size; page++) {
        if (!first) await sleep(delayMs);
        first = false;
        const r = await fetchPage(materia, page);
        pages = Math.ceil(r.total / size);
        state.page = page;
        state.pages = pages;
        if (!r.hits.length) break;
        apply(r.hits);
        writeProgress(progressFile, { materia: mi, page: page + 1 });
      }
      writeProgress(progressFile, { materia: mi + 1, page: 1 });
    }
    // las más viejas pueden quedar fuera de los 10.000 resultados que la BJN deja recorrer: una por una, por número
    state.materia = "búsqueda por número";
    const rest = [...pending.values()].filter((r) => r.num);
    state.pages = rest.length;
    for (const [k, row] of rest.entries()) {
      if (!pending.has(row.url)) continue;
      state.page = k + 1;
      if (!first) await sleep(delayMs);
      first = false;
      // un número chico («12») trae cientos de sentencias de todos los años: se recorren todas sus páginas
      // (de a 100) hasta encontrarla, con un tope para no eternizarse
      for (let p = 1, pages = 1; p <= Math.min(pages, 10) && pending.has(row.url); p++) {
        if (p > 1) await sleep(delayMs);
        const r = await fetchPage("", p, row.num!);
        pages = Math.ceil(r.total / 100);
        if (!r.hits.length) break;
        apply(r.hits);
      }
      if (pending.has(row.url)) {
        // la BJN no la devuelve ni por su número: se marca para no buscarla otra vez
        notFound.run(new Date().toISOString(), row.id);
        pending.delete(row.url);
        state.notFound++;
      }
    }
    // vuelta completa: la próxima arranca de nuevo desde la primera página
    writeProgress(progressFile, null);
  } catch (err) {
    state.error = err instanceof Error ? err.message : "Error inesperado al consultar la BJN.";
  } finally {
    state.running = false;
    state.finishedAt = new Date().toISOString();
  }
  return state;
}
