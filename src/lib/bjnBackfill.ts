import type { DB } from "@/db/client";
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
  error?: string;
}

const g = globalThis as unknown as { __bjnBackfill?: BjnBackfillState };
const idle = (): BjnBackfillState => ({ running: false, matched: 0, types: 0, summaries: 0 });

export function bjnBackfillState(): BjnBackfillState {
  return g.__bjnBackfill ?? idle();
}

const PREFIX = "https://bjn.poderjudicial.gub.uy/?sentencia=";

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
}

/** Arranca la pasada si no hay una en curso. Devuelve false si ya estaba corriendo. */
export function startBjnBackfill(db: DB, opts: BackfillOptions = {}): boolean {
  if (g.__bjnBackfill?.running) return false;
  g.__bjnBackfill = { ...idle(), running: true, startedAt: new Date().toISOString() };
  void runBjnBackfill(db, opts);
  return true;
}

export async function runBjnBackfill(db: DB, opts: BackfillOptions = {}): Promise<BjnBackfillState> {
  const search = opts.search ?? bjnSearch;
  const size = opts.size ?? 50;
  const delayMs = opts.delayMs ?? 4000;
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
    `update judgments set judgment_type = coalesce(judgment_type, ?), summary = coalesce(summary, ?), bjn_checked_at = ?
     where document_id = ? and bjn_checked_at is null`,
  );

  const current = db.$client.prepare("select judgment_type t, summary s from judgments where document_id = ?");

  const apply = (hits: { _id: string; _source: Record<string, unknown> }[]) => {
    const now = new Date().toISOString();
    db.$client.transaction(() => {
      for (const hit of hits) {
        const row = pending.get(bjnUrl(hit._id));
        if (!row) continue;
        pending.delete(bjnUrl(hit._id));
        const type = bjnType(hit._source);
        const summary = bjnSummary(hit._source);
        const before = current.get(row.id) as { t: string | null; s: string | null };
        upd.run(type, summary, now, row.id);
        state.matched++;
        if (!before.t && type) state.types++;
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
    for (const materia of BJN_MATERIAS) {
      if (!pending.size) break;
      state.materia = materia;
      for (let page = 1, pages = 1; page <= pages && pending.size; page++) {
        if (!first) await sleep(delayMs);
        first = false;
        const r = await fetchPage(materia, page);
        pages = Math.ceil(r.total / size);
        state.page = page;
        state.pages = pages;
        if (!r.hits.length) break;
        apply(r.hits);
      }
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
      apply((await fetchPage("", 1, row.num!)).hits);
    }
  } catch (err) {
    state.error = err instanceof Error ? err.message : "Error inesperado al consultar la BJN.";
  } finally {
    state.running = false;
    state.finishedAt = new Date().toISOString();
  }
  return state;
}
