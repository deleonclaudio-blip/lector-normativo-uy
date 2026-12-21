import type { DB } from "@/db/client";
import { BJN_MATERIAS, BjnRateLimit, bjnSearch, bjnToJudgment, type BjnSearch } from "@/lib/bjn";
import { htmlToText } from "@/lib/judgmentImport";
import { guessCpp } from "@/lib/judgmentText";
import { saveJudgment } from "@/lib/judgments";

/**
 * Trae a CADEF las sentencias penales de la BJN que todavía no están, ya con tipo y resumen.
 * Recorre el buscador de la BJN de las más nuevas a las más viejas, al mismo ritmo lento que la carga de
 * tipo y resumen, y nunca a la vez que ella (la BJN bloquea si se la consulta seguido).
 * - Búsqueda normal: se detiene después de 3 páginas seguidas sin ninguna sentencia nueva.
 * - Recorrido completo: revisa todo lo que la BJN deja recorrer (para rellenar huecos viejos).
 */

export interface BjnNewState {
  running: boolean;
  full: boolean;
  startedAt?: string;
  finishedAt?: string;
  materia?: string;
  page?: number;
  pages?: number;
  /** sentencias nuevas guardadas */
  saved: number;
  /** ya estaban (por enlace o por sede, número y año) */
  known: number;
  /** la BJN no trae sede, número, fecha o texto */
  incomplete: number;
  failed: number;
  error?: string;
}

const g = globalThis as unknown as { __bjnNew?: BjnNewState; __bjnBackfill?: { running: boolean } };
const idle = (full = false): BjnNewState => ({ running: false, full, saved: 0, known: 0, incomplete: 0, failed: 0 });

export function bjnNewState(): BjnNewState {
  return g.__bjnNew ?? idle();
}

/** true si hay una consulta a la BJN en curso (esta o la de tipo y resumen). */
export function bjnBusy(): boolean {
  return Boolean(g.__bjnNew?.running || g.__bjnBackfill?.running);
}

export interface NewOptions {
  full?: boolean;
  search?: BjnSearch;
  size?: number;
  delayMs?: number;
  retryMs?: number[];
  sleep?: (ms: number) => Promise<void>;
  /** páginas seguidas sin novedades antes de parar (búsqueda normal) */
  emptyPages?: number;
}

/** Arranca la búsqueda si no hay ninguna consulta a la BJN en curso; devuelve su promesa o null. */
export function startBjnNew(db: DB, opts: NewOptions = {}): Promise<BjnNewState> | null {
  if (bjnBusy()) return null;
  g.__bjnNew = { ...idle(Boolean(opts.full)), running: true, startedAt: new Date().toISOString() };
  return runBjnNew(db, opts);
}

export async function runBjnNew(db: DB, opts: NewOptions = {}): Promise<BjnNewState> {
  const full = Boolean(opts.full);
  const search = opts.search ?? bjnSearch;
  const size = opts.size ?? 50;
  const delayMs = opts.delayMs ?? 30_000;
  const retryMs = opts.retryMs ?? [90_000, 180_000, 300_000];
  const emptyPages = opts.emptyPages ?? 3;
  const sleep = opts.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  const state: BjnNewState = g.__bjnNew?.running
    ? g.__bjnNew
    : (g.__bjnNew = { ...idle(full), running: true, startedAt: new Date().toISOString() });

  const known = new Set(
    (db.$client.prepare("select source_url u from documents where source_url like ?").all(`${"https://bjn.poderjudicial.gub.uy/?sentencia="}%`) as {
      u: string;
    }[]).map((r) => r.u),
  );
  // las nuevas ya traen tipo y resumen de la BJN: no hace falta volver a buscarlas
  const checked = db.$client.prepare("update judgments set bjn_checked_at = ? where document_id = ?");

  const fetchPage = async (materia: string, page: number) => {
    for (let attempt = 0; ; attempt++) {
      try {
        return await search(materia, page, size);
      } catch (err) {
        if (!(err instanceof BjnRateLimit) || err.captcha || attempt >= retryMs.length) throw err;
        await sleep(retryMs[attempt]!);
      }
    }
  };

  try {
    let first = true;
    for (const materia of BJN_MATERIAS) {
      state.materia = materia;
      let streak = 0;
      for (let page = 1, pages = 1; page <= pages; page++) {
        if (!first) await sleep(delayMs);
        first = false;
        const r = await fetchPage(materia, page);
        pages = Math.ceil(r.total / size);
        state.page = page;
        state.pages = pages;
        if (!r.hits.length) break;
        let savedHere = 0;
        for (const hit of r.hits) {
          const j = bjnToJudgment(hit);
          if (j && known.has(j.sourceUrl)) {
            state.known++;
            continue;
          }
          if (!j) {
            state.incomplete++;
            continue;
          }
          const text = htmlToText(j.html);
          try {
            const id = saveJudgment(db, { ...j, text, cpp: guessCpp(text, j.iue)?.cpp });
            checked.run(new Date().toISOString(), id);
            known.add(j.sourceUrl);
            state.saved++;
            savedHere++;
          } catch (err) {
            if (err instanceof Error && err.message.startsWith("Ya cargaste")) state.known++;
            else {
              state.failed++;
              console.error(`BJN ${hit._id}:`, err);
            }
          }
        }
        streak = savedHere ? 0 : streak + 1;
        if (!full && streak >= emptyPages) break;
      }
    }
  } catch (err) {
    state.error = err instanceof Error ? err.message : "Error inesperado al consultar la BJN.";
  } finally {
    state.running = false;
    state.finishedAt = new Date().toISOString();
  }
  return state;
}
