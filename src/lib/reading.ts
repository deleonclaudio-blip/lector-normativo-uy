// Posición de lectura (por documento, persiste en localStorage) y pila de "volver" tras seguir un enlace
// (por pestaña, en sessionStorage). Sin servidor: es estado del lector en este navegador.

export interface ReadingSpot {
  documentId: string;
  /** "CPP, art. 266" */
  label: string;
  /** ancla del artículo, sin "#"; vacía = el comienzo de la norma */
  anchor: string;
  at: number;
}

type Store = Pick<Storage, "getItem" | "setItem" | "removeItem" | "key" | "length">;

const POS_PREFIX = "lector:posicion:";
const TRAIL_KEY = "lector:volver";
const MAX_POSITIONS = 50;
const MAX_TRAIL = 20;

export const hrefOf = (s: Pick<ReadingSpot, "documentId" | "anchor">) => `/doc/${s.documentId}${s.anchor ? `#${s.anchor}` : ""}`;

function parse(raw: string | null): ReadingSpot | null {
  if (!raw) return null;
  try {
    const v = JSON.parse(raw);
    return typeof v?.documentId === "string" && typeof v.anchor === "string" && typeof v.label === "string" ? v : null;
  } catch {
    return null;
  }
}

export function getPosition(store: Store, documentId: string): ReadingSpot | null {
  return parse(store.getItem(POS_PREFIX + documentId));
}

export function listPositions(store: Store): ReadingSpot[] {
  const out: ReadingSpot[] = [];
  for (let i = 0; i < store.length; i++) {
    const k = store.key(i);
    if (k?.startsWith(POS_PREFIX)) {
      const s = parse(store.getItem(k));
      if (s) out.push(s);
    }
  }
  return out.sort((a, b) => b.at - a.at);
}

export function savePosition(store: Store, spot: ReadingSpot) {
  store.setItem(POS_PREFIX + spot.documentId, JSON.stringify(spot));
  const all = listPositions(store);
  for (const old of all.slice(MAX_POSITIONS)) store.removeItem(POS_PREFIX + old.documentId);
}

export function forgetPosition(store: Store, documentId: string) {
  store.removeItem(POS_PREFIX + documentId);
}

export function readTrail(store: Store): ReadingSpot[] {
  try {
    const v = JSON.parse(store.getItem(TRAIL_KEY) ?? "[]");
    return Array.isArray(v) ? v.filter((s) => parse(JSON.stringify(s))) : [];
  } catch {
    return [];
  }
}

function writeTrail(store: Store, trail: ReadingSpot[]) {
  if (trail.length) store.setItem(TRAIL_KEY, JSON.stringify(trail.slice(-MAX_TRAIL)));
  else store.removeItem(TRAIL_KEY);
}

/** Antes de seguir un enlace: recordar dónde estaba. No repite el mismo lugar seguido. */
export function pushTrail(store: Store, spot: ReadingSpot) {
  const trail = readTrail(store);
  const top = trail.at(-1);
  if (top && top.documentId === spot.documentId && top.anchor === spot.anchor) return;
  writeTrail(store, [...trail, spot]);
}

export function popTrail(store: Store): ReadingSpot | null {
  const trail = readTrail(store);
  const top = trail.pop() ?? null;
  writeTrail(store, trail);
  return top;
}

/**
 * Al abrir un documento: si arriba de la pila hay lugares de este mismo documento, se volvió a él
 * (con Atrás del navegador): se sacan. Devuelve lo que queda arriba.
 */
export function settleTrail(store: Store, documentId: string): ReadingSpot | null {
  const trail = readTrail(store);
  while (trail.length && trail.at(-1)!.documentId === documentId) trail.pop();
  writeTrail(store, trail);
  return trail.at(-1) ?? null;
}
