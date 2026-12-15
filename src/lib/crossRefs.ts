/**
 * Detecta referencias a artículos del mismo documento ("artículo 123", "art. 45 bis")
 * y devuelve los spans con su posición para renderizarlos como links.
 */

export interface CrossRefSpan {
  start: number;
  end: number;
  number: string; // "123", "45 bis", etc.
}

// Patrón: "art." o "artículo" (con tildes), seguido de número + opcional "bis/ter/quater/quinquies"
const REF_RE = /\bart(?:ículo|iculo|s\.?|\.)\s+(\d+(?:\s+(?:bis|ter|quater|quinquies|sexies))?)/gi;

export function findCrossRefs(text: string): CrossRefSpan[] {
  const spans: CrossRefSpan[] = [];
  let m: RegExpExecArray | null;
  REF_RE.lastIndex = 0;
  while ((m = REF_RE.exec(text)) !== null) {
    spans.push({ start: m.index, end: m.index + m[0].length, number: m[1].trim() });
  }
  return spans;
}

/** Genera el anchor id para un número de artículo. */
export function articleAnchor(number: string): string {
  return `art-${number.replace(/\s+/g, "-").toLowerCase()}`;
}
