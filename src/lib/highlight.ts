// Resalta términos sin importar tildes ni mayúsculas, conservando el texto original.

export interface Segment {
  text: string;
  hit: boolean;
}

function foldChar(c: string): string {
  return c.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
}

/** Términos de búsqueda: "frase exacta" o palabras sueltas, de 2 letras o más. */
export function termsOf(query: string): string[] {
  const out: string[] = [];
  for (const m of query.matchAll(/"([^"]+)"|(\S+)/g)) {
    const t = (m[1] ?? m[2]).replace(/[*"]/g, "").trim();
    if (t.length >= 2) out.push(t);
  }
  return out;
}

export function highlight(text: string, terms: string[]): Segment[] {
  if (!terms.length || !text) return [{ text, hit: false }];
  // Texto plegado carácter por carácter, con un mapa a la posición original.
  let folded = "";
  const origin: number[] = [];
  let pos = 0;
  for (const ch of text) {
    const f = foldChar(ch);
    for (let k = 0; k < f.length; k++) origin.push(pos);
    folded += f;
    pos += ch.length;
  }
  origin.push(pos);

  const ranges: Array<[number, number]> = [];
  for (const term of terms) {
    const t = [...term].map(foldChar).join("");
    if (!t) continue;
    for (let i = folded.indexOf(t); i !== -1; i = folded.indexOf(t, i + t.length)) {
      ranges.push([origin[i], origin[i + t.length]]);
    }
  }
  if (!ranges.length) return [{ text, hit: false }];
  ranges.sort((a, b) => a[0] - b[0]);
  const merged: Array<[number, number]> = [];
  for (const r of ranges) {
    const last = merged[merged.length - 1];
    if (last && r[0] <= last[1]) last[1] = Math.max(last[1], r[1]);
    else merged.push([...r]);
  }
  const segs: Segment[] = [];
  let cur = 0;
  for (const [a, b] of merged) {
    if (a > cur) segs.push({ text: text.slice(cur, a), hit: false });
    segs.push({ text: text.slice(a, b), hit: true });
    cur = b;
  }
  if (cur < text.length) segs.push({ text: text.slice(cur), hit: false });
  return segs;
}

export function countHits(text: string | null, terms: string[]): number {
  return text ? highlight(text, terms).filter((s) => s.hit).length : 0;
}
