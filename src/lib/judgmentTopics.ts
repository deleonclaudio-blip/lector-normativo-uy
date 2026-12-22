import type { DB } from "@/db/client";
import { pliegue } from "@/lib/courts";

/**
 * Voces temáticas de las sentencias, tomadas del resumen que trae la BJN: un renglón por tematización,
 * «DERECHO PENAL → … → PRISIÓN PREVENTIVA», a veces seguido de «: frase».
 * Cada voz se identifica por sus dos últimos tramos («DE LAS PENAS → MONTO»), que dicen más que el último
 * solo («MONTO») y siguen siendo un texto corrido dentro del resumen, así que sirven para filtrar.
 */

const SEP = " → ";

/** Las voces de un resumen, sin repetir. */
export function topicsOf(summary: string | null | undefined): string[] {
  if (!summary) return [];
  const out = new Set<string>();
  for (const line of summary.split(/\n+/)) {
    if (!line.includes("→")) continue;
    const ruta = line.split(/:\s/)[0]!;
    const parts = ruta
      .split("→")
      .map((p) => p.replace(/\s+/g, " ").trim())
      .filter(Boolean);
    if (parts.length) out.add(parts.slice(-2).join(SEP));
  }
  return [...out];
}

export interface TopicCount {
  topic: string;
  n: number;
}

const g = globalThis as unknown as { __topics?: { key: string; list: TopicCount[] } };

/** Todas las voces con cuántas sentencias tiene cada una, de la más usada a la menos. Se recalcula si cambian los resúmenes. */
export function topicFacets(db: DB): TopicCount[] {
  const k = db.$client.prepare("select count(summary) n, total(length(summary)) l from judgments").get() as { n: number; l: number };
  const key = `${k.n}:${k.l}`;
  if (g.__topics?.key === key) return g.__topics.list;
  // la BJN escribe a veces la misma voz con y sin tilde: cuentan juntas, con la primera forma que aparece
  const counts = new Map<string, TopicCount>();
  for (const r of db.$client.prepare("select summary s from judgments where summary is not null").iterate() as Iterable<{ s: string }>) {
    for (const topic of topicsOf(r.s)) {
      const k = pliegue(topic);
      const c = counts.get(k);
      if (c) c.n++;
      else counts.set(k, { topic, n: 1 });
    }
  }
  const list = [...counts.values()].sort((a, b) => b.n - a.n || a.topic.localeCompare(b.topic, "es"));
  g.__topics = { key, list };
  return list;
}
