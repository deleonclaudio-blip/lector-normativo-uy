// Solo en el servidor: la usa importJudgmentFromUrl y la acción de subir un PDF.
import { getDocumentProxy } from "unpdf";

/**
 * Texto de un PDF con un renglón por línea y una línea en blanco antes de cada párrafo, que se
 * reconoce por la sangría o por un espacio vertical mayor al habitual. Después, reflowPdfLines une
 * los renglones de cada párrafo.
 */

interface Item {
  str: string;
  x: number;
  y: number;
  w: number;
  h: number;
}

interface Line {
  x: number;
  y: number;
  h: number;
  text: string;
}

export const MAX_PDF_BYTES = 15 * 1024 * 1024;
export const MAX_PAGES = 300;

function median(ns: number[]): number {
  if (!ns.length) return 0;
  const s = [...ns].sort((a, b) => a - b);
  return s[Math.floor(s.length / 2)];
}

function linesOf(items: Item[]): Line[] {
  // de arriba abajo; dentro del mismo renglón (y parecida), de izquierda a derecha
  const sorted = items.filter((i) => i.str.trim()).sort((a, b) => b.y - a.y || a.x - b.x);
  const lines: { items: Item[]; y: number }[] = [];
  for (const it of sorted) {
    const tol = Math.max(2, (it.h || 10) * 0.4);
    const line = lines.find((l) => Math.abs(l.y - it.y) <= tol);
    if (line) line.items.push(it);
    else lines.push({ items: [it], y: it.y });
  }
  return lines
    .map((l) => {
      const its = l.items.sort((a, b) => a.x - b.x);
      let text = "";
      let end = -Infinity;
      for (const it of its) {
        // espacio entre fragmentos separados en el PDF sin un espacio explícito
        if (text && it.x - end > (it.h || 10) * 0.15 && !/\s$/.test(text) && !/^\s/.test(it.str)) text += " ";
        text += it.str;
        end = it.x + it.w;
      }
      return { x: its[0].x, y: l.y, h: median(its.map((i) => i.h)) || 10, text: text.replace(/\s+/g, " ").trim() };
    })
    .filter((l) => l.text)
    .sort((a, b) => b.y - a.y);
}

/** Marca párrafos en los renglones de una página: sangría o salto vertical grande. */
const PAGE_NUMBER = /^(?:[-–]\s*)?(?:p[aá]g(?:ina)?\.?\s*)?\d{1,3}(?:\s*(?:de|\/)\s*\d{1,3})?(?:\s*[-–])?$/iu;

/** Saca el número de página, que va solo en el primer o el último renglón. */
function withoutPageNumber(lines: Line[]): Line[] {
  let out = lines;
  if (out.length > 1 && PAGE_NUMBER.test(out[0].text)) out = out.slice(1);
  if (out.length > 1 && PAGE_NUMBER.test(out[out.length - 1].text)) out = out.slice(0, -1);
  return out;
}

export function pageText(all: Line[]): string {
  const lines = withoutPageNumber(all);
  if (!lines.length) return "";
  const left = median(lines.map((l) => Math.round(l.x)).filter((x) => x <= Math.min(...lines.map((l) => l.x)) + 3)) || lines[0].x;
  const gaps = lines.slice(1).map((l, i) => lines[i].y - l.y).filter((g) => g > 0);
  const gap = median(gaps);
  const out: string[] = [];
  lines.forEach((l, i) => {
    const indented = l.x - left > l.h * 1.5;
    const spaced = i > 0 && gap > 0 && lines[i - 1].y - l.y > gap * 1.6;
    if (i > 0 && (indented || spaced)) out.push("");
    out.push(l.text);
  });
  return out.join("\n");
}

export interface PdfText {
  text: string;
  /** páginas leídas: menos que `total` si el PDF pasa de MAX_PAGES */
  read: number;
  total: number;
  /** páginas leídas en las que no había texto (en blanco o escaneadas) */
  empty: number;
}

export async function pdfToText(bytes: Uint8Array): Promise<PdfText> {
  if (bytes.byteLength > MAX_PDF_BYTES) throw new Error("El PDF es demasiado grande (más de 15 MB).");
  if (!(bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46)) throw new Error("El archivo no es un PDF.");
  const pdf = await getDocumentProxy(bytes);
  try {
    const pages: string[] = [];
    const n = Math.min(pdf.numPages, MAX_PAGES);
    for (let p = 1; p <= n; p++) {
      const page = await pdf.getPage(p);
      const content = await page.getTextContent();
      const items: Item[] = [];
      for (const raw of content.items) {
        if (!("str" in raw)) continue;
        const t = raw.transform as number[];
        items.push({ str: raw.str, x: t[4], y: t[5], w: raw.width, h: raw.height || Math.abs(t[3]) });
      }
      pages.push(pageText(linesOf(items)));
    }
    return { text: pages.filter(Boolean).join("\n"), read: n, total: pdf.numPages, empty: pages.filter((t) => !t).length };
  } finally {
    await pdf.cleanup();
  }
}
