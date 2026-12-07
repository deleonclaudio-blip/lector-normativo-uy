// Convierte el JSON de datos abiertos de IMPO en documento + secciones.
// Funciones puras: sin base de datos ni red, para poder probarlas con fixtures.
import { lawNumber } from "../cite";

export type DocumentKind =
  | "constitucion"
  | "codigo"
  | "texto_ordenado"
  | "ley"
  | "decreto_ley"
  | "decreto"
  | "otro";

export type SectionLevel =
  | "parte"
  | "libro"
  | "titulo"
  | "capitulo"
  | "seccion"
  | "subseccion"
  | "articulo"
  | "otro";

export interface ParsedItem {
  key: string;
  parentKey: string | null;
  level: SectionLevel;
  number: string | null;
  heading: string | null;
  text: string | null;
  sourceNotes: string | null;
  sourceNoteLinks: NoteLink[];
  position: number;
}

export interface ParsedNorm {
  kind: DocumentKind;
  number: string | null;
  year: number | null;
  title: string;
  shortTitle: string | null;
  sourceLegend: string | null;
  promulgatedAt: string | null;
  publishedAt: string | null;
  items: ParsedItem[];
}

interface ImpoArticle {
  nroArticulo?: string;
  secArticulo?: string;
  titulosArticulo?: string | null;
  tituloArticulo?: string;
  textoArticulo?: string;
  notasArticulo?: string;
}

interface ImpoNorm {
  tipoNorma?: string;
  nroNorma?: string;
  anioNorma?: number | string;
  nombreNorma?: string;
  leyenda?: string;
  fechaPromulgacion?: string;
  fechaPublicacion?: string;
  articulos?: ImpoArticle[];
}

/** IMPO responde en ISO-8859-1 y a veces con saltos de línea crudos dentro de los strings. */
export function decodeImpoJson(bytes: Uint8Array): ImpoNorm {
  const raw = new TextDecoder("latin1").decode(bytes);
  try {
    return JSON.parse(raw);
  } catch {
    return JSON.parse(escapeControlCharsInStrings(raw));
  }
}

function escapeControlCharsInStrings(src: string): string {
  let out = "";
  let inString = false;
  let escaped = false;
  for (const ch of src) {
    if (inString) {
      if (escaped) {
        escaped = false;
      } else if (ch === "\\") {
        escaped = true;
      } else if (ch === '"') {
        inString = false;
      } else if (ch < " ") {
        out += "\\u" + ch.charCodeAt(0).toString(16).padStart(4, "0");
        continue;
      }
    } else if (ch === '"') {
      inString = true;
    }
    out += ch;
  }
  return out;
}

const ENTITIES: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
};

export function htmlToText(html: string): string {
  return html
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<[^>]*>/g, "")
    .replace(/&(#\d+|#x[0-9a-f]+|\w+);/gi, (m, e: string) => {
      if (e[0] === "#") {
        const code = e[1] === "x" || e[1] === "X" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
        return Number.isFinite(code) ? String.fromCodePoint(code) : m;
      }
      return ENTITIES[e.toLowerCase()] ?? m;
    });
}

/** Párrafos separados por línea en blanco; las líneas cortadas a mano se unen. */
export function cleanText(raw: string): string {
  return htmlToText(raw)
    .replace(/\r\n?/g, "\n")
    .split(/\n\s*\n/)
    .map((p) => p.replace(/\s+/g, " ").trim())
    .filter(Boolean)
    .join("\n\n");
}

export interface NoteLink {
  text: string; // texto visible del enlace, tal como aparece en la nota
  href: string; // ruta de IMPO: /bases/<tipo>/<número-año>[/<artículo>]
}

/**
 * Notas de IMPO: una nota por línea, en texto plano, más la lista de enlaces en orden de aparición.
 * Los enlaces se guardan aparte para no ensuciar la búsqueda con rutas.
 */
export function cleanNotes(raw: string | undefined): { text: string | null; links: NoteLink[] } {
  if (!raw) return { text: null, links: [] };
  const links: NoteLink[] = [];
  for (const m of raw.matchAll(/<a\b[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi)) {
    const text = htmlToText(m[2]).replace(/\s+/g, " ").trim();
    if (text && m[1].startsWith("/bases/")) links.push({ text, href: m[1] });
  }
  const lines = htmlToText(raw)
    .replace(/\r\n?/g, "\n")
    .split("\n")
    .map((l) => l.replace(/\s+/g, " ").trim())
    .filter(Boolean);
  // IMPO corta líneas a mitad de frase: si la anterior no cerró con "." o ":", esta la continúa.
  const merged: string[] = [];
  for (const line of lines) {
    const prev = merged[merged.length - 1];
    if (prev !== undefined && (!/[.:]$/.test(prev) || /^[a-záéíóúñ]/.test(line))) merged[merged.length - 1] += " " + line;
    else merged.push(line);
  }
  return { text: merged.length ? merged.join("\n") : null, links };
}

/** "(Debido proceso legal). No se aplicarán..." → epígrafe + texto. */
export function splitEpigraph(text: string): { heading: string | null; body: string } {
  // "(*)" no es un epígrafe: es la marca de IMPO que remite a sus notas.
  if (/^\(\*\)$/.test(text.trim())) return { heading: null, body: "" };
  const m = text.match(/^\(([^()]{1,200})\)\s*\.?\s*-?\s*/);
  if (!m || m[1].trim() === "*") return { heading: null, body: text };
  return { heading: m[1].trim(), body: text.slice(m[0].length) };
}

export function isoDate(ddmmyyyy: string | undefined): string | null {
  const m = ddmmyyyy?.trim().match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  return m ? `${m[3]}-${m[2]}-${m[1]}` : null;
}

export function kindFromTipo(tipo: string): DocumentKind {
  const t = tipo.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
  if (t.startsWith("constitucion")) return "constitucion";
  if (t.startsWith("codigo")) return "codigo";
  if (t.startsWith("texto ordenado")) return "texto_ordenado";
  if (t.startsWith("decreto ley") || t.startsWith("decreto-ley")) return "decreto_ley";
  if (t.startsWith("decreto")) return "decreto";
  if (t === "ley" || t.startsWith("ley ")) return "ley";
  return "otro";
}

// Normas que IMPO nombra igual que otra cargada: se distinguen por número.
// El CPP de 1980 (Decreto-Ley 15.032) se llama "Código del Proceso Penal", como el vigente.
const BY_NUMBER: Record<string, { title: string; shortTitle: string }> = {
  "15032": { title: "Código del Proceso Penal 1980", shortTitle: "CPP 1980" },
};

const SHORT_TITLES: Array<[RegExp, string]> = [
  [/^c[oó]digo del proceso penal/i, "CPP"],
  [/^c[oó]digo penal$/i, "CP"],
  [/^c[oó]digo general del proceso/i, "CGP"],
  [/^c[oó]digo civil/i, "CC"],
  [/^c[oó]digo de la ni[nñ]ez/i, "CNA"],
  [/^constituci[oó]n/i, "Constitución"],
];

const HEADING_RE =
  /^(PARTE|LIBRO|T[IÍ]TULO|CAP[IÍ]TULO|SUBSECCI[OÓ]N|SECCI[OÓ]N)\s+([^\s\-–.]+(?:\s+(?:BIS|TER))?)\s*[-–.]?\s*(.*)$/i;

const LEVEL_OF: Record<string, SectionLevel> = {
  PARTE: "parte",
  LIBRO: "libro",
  TITULO: "titulo",
  CAPITULO: "capitulo",
  SECCION: "seccion",
  SUBSECCION: "subseccion",
};

const DEFAULT_RANK: Record<SectionLevel, number> = {
  parte: 0,
  libro: 1,
  titulo: 2,
  capitulo: 3,
  seccion: 4,
  subseccion: 5,
  otro: 6,
  articulo: 7,
};

function stripAccents(s: string): string {
  return s.normalize("NFD").replace(/[̀-ͯ]/g, "");
}

interface HeadingNode {
  level: SectionLevel;
  number: string | null;
  heading: string | null;
  label: string; // "LIBRO I": parte estable de la clave
}

// Subdivisión sin nombre de nivel dentro de un capítulo: "I - De la filiación" (Código de la Niñez).
const SUBDIVISION_RE = /^[IVXLC]+\s*[-–]\s+\S/;

const STRUCTURAL: SectionLevel[] = ["parte", "libro", "titulo", "capitulo", "seccion", "subseccion"];

/**
 * Jerarquía de niveles de esta norma. No es universal: en el CP y el CPP la sección va dentro del capítulo,
 * pero en la Constitución el capítulo va dentro de la sección. Se deduce del orden en que aparecen los
 * niveles en los bloques de encabezados (padre antes que hijo), por mayoría; el orden habitual desempata
 * y cubre los niveles que nunca aparecen juntos.
 */
function levelRanks(blocks: HeadingNode[][]): Record<SectionLevel, number> {
  const votes = new Map<string, number>();
  for (const block of blocks) {
    const levels = block.map((n) => n.level).filter((l) => STRUCTURAL.includes(l));
    for (let i = 0; i < levels.length; i++)
      for (let j = i + 1; j < levels.length; j++)
        if (levels[i] !== levels[j]) votes.set(`${levels[i]}>${levels[j]}`, (votes.get(`${levels[i]}>${levels[j]}`) ?? 0) + 1);
  }
  const above = (a: SectionLevel, b: SectionLevel) => (votes.get(`${a}>${b}`) ?? 0) > (votes.get(`${b}>${a}`) ?? 0);
  // orden topológico estable: entre los disponibles, el de menor rango habitual
  const pending = [...STRUCTURAL];
  const order: SectionLevel[] = [];
  while (pending.length) {
    const free = pending.filter((l) => !pending.some((o) => o !== l && above(o, l)));
    const next = (free.length ? free : pending).sort((a, b) => DEFAULT_RANK[a] - DEFAULT_RANK[b])[0];
    order.push(next);
    pending.splice(pending.indexOf(next), 1);
  }
  const rank = { ...DEFAULT_RANK };
  order.forEach((l, i) => (rank[l] = i));
  return rank;
}

function parseHeadingBlock(block: string): HeadingNode[] {
  const nodes: HeadingNode[] = [];
  for (const part of block.split(/<br\s*\/?>/i)) {
    const line = htmlToText(part).replace(/\s+/g, " ").trim();
    if (!line) continue;
    const m = line.match(HEADING_RE);
    if (m) {
      const word = stripAccents(m[1]).toUpperCase();
      const number = m[2].toUpperCase();
      nodes.push({
        level: LEVEL_OF[word],
        number,
        heading: m[3].trim() || null,
        label: `${word} ${number}`,
      });
    } else if (nodes.length && !SUBDIVISION_RE.test(line)) {
      // título partido en varias líneas
      const last = nodes[nodes.length - 1];
      last.heading = last.heading ? `${last.heading} ${line}` : line;
    } else {
      nodes.push({ level: "otro", number: null, heading: line, label: stripAccents(line).toUpperCase() });
    }
  }
  return nodes;
}

export function parseImpoNorm(norm: ImpoNorm): ParsedNorm {
  const tipo = (norm.tipoNorma ?? "").trim();
  const kind = kindFromTipo(tipo);
  const number = norm.nroNorma?.trim() || null;
  // la Constitución no trae año ni fecha de promulgación: se toma el año de publicación
  const year = norm.anioNorma ? Number(norm.anioNorma) : Number(isoDate(norm.fechaPublicacion)?.slice(0, 4)) || null;

  let title = tipo;
  if (kind === "ley" || kind === "decreto_ley" || kind === "decreto") {
    const name = norm.nombreNorma?.replace(/\s+/g, " ").trim();
    const label = kind === "decreto_ley" ? "Decreto-Ley" : tipo;
    title = `${label} N° ${number ? lawNumber(number) : "s/n"}${name ? ` – ${name}` : ""}`;
  } else if (kind === "constitucion") {
    title = "Constitución de la República"; // IMPO la nombra en mayúsculas y sin tildes
  }
  const special = number ? BY_NUMBER[number] : undefined;
  if (special) title = special.title;
  const shortTitle = special?.shortTitle ?? SHORT_TITLES.find(([re]) => re.test(tipo))?.[1] ?? null;

  const items: ParsedItem[] = [];
  const emitted = new Set<string>();
  // IMPO a veces arrastra un capítulo al título siguiente (CPP arts. 101-105 traen el "Capítulo II" del
  // Título III dentro del Título IV). Se descarta solo si: es idéntico (número y nombre) al del artículo
  // anterior, cambió un nivel superior en este mismo bloque, y no es el primero (I / 1 / ÚNICO), porque
  // una división nueva empieza por el primero.
  let stack: Array<{ node: HeadingNode; key: string }> = [];
  let position = 0;

  const blocks = (norm.articulos ?? []).map((a) => parseHeadingBlock(a.titulosArticulo ?? ""));
  const RANK = levelRanks(blocks);

  const carried = new Set<string>(); // "<padre>#<división>" ya identificados como arrastre
  for (const [i, art] of (norm.articulos ?? []).entries()) {
    const previous = stack;
    let ancestorChanged = false;
    for (const node of blocks[i]) {
      const rank = RANK[node.level];
      const candidateStack = stack.filter((s) => RANK[s.node.level] < rank);
      const parentKey = candidateStack.length ? candidateStack[candidateStack.length - 1].key : null;
      const before = previous.find((p) => p.node.level === node.level);
      const same = before && before.node.label === node.label && before.node.heading === node.heading;
      const carriedId = `${parentKey}#${node.label}|${node.heading ?? ""}`;
      if (
        carried.has(carriedId) ||
        (rank >= RANK.capitulo &&
          ancestorChanged &&
          same &&
          node.heading &&
          !/^(I|1|UNICO|ÚNICO)$/.test(node.number ?? ""))
      ) {
        carried.add(carriedId);
        stack = candidateStack; // capítulo arrastrado: se ignora (también en los artículos siguientes)
        continue;
      }
      if (!same) ancestorChanged = true;
      stack = candidateStack;
      const key = `h:${[...stack.map((s) => s.node.label), node.label].join("|")}`;
      stack.push({ node, key });
      if (!emitted.has(key)) {
        emitted.add(key);
        items.push({
          key,
          parentKey,
          level: node.level,
          number: node.number,
          heading: node.heading,
          text: null,
          sourceNotes: null,
          sourceNoteLinks: [],
          position: position++,
        });
      }
    }

    const nro = (art.nroArticulo ?? "").trim();
    const sec = (art.secArticulo ?? "").trim().toLowerCase();
    let key = `art:${nro}${sec ? `-${sec}` : ""}`;
    for (let n = 2; emitted.has(key); n++) key = `art:${nro}${sec ? `-${sec}` : ""}~${n}`;
    emitted.add(key);

    const { heading, body } = splitEpigraph(cleanText(art.textoArticulo ?? ""));
    const notesParsed = cleanNotes(art.notasArticulo);
    items.push({
      key,
      parentKey: stack.length ? stack[stack.length - 1].key : null,
      level: "articulo",
      number: nro ? `${nro}${sec ? ` ${sec}` : ""}` : null,
      heading,
      text: body || null,
      sourceNotes: notesParsed.text,
      sourceNoteLinks: notesParsed.links,
      position: position++,
    });
  }

  return {
    kind,
    number,
    year: Number.isFinite(year) ? year : null,
    title,
    shortTitle,
    sourceLegend: norm.leyenda?.trim() || null,
    promulgatedAt: isoDate(norm.fechaPromulgacion),
    publishedAt: isoDate(norm.fechaPublicacion),
    items,
  };
}

/** Normaliza una URL de IMPO: sin ?json, sin artículo final, https. */
export function normalizeImpoUrl(input: string): string {
  const u = new URL(input.trim());
  if (!/(^|\.)impo\.com\.uy$/.test(u.hostname)) throw new Error("La URL no es de impo.com.uy");
  const m = u.pathname.match(/^\/bases\/[^/]+\/[^/]+/);
  if (!m) throw new Error("La URL no apunta a una norma de IMPO (/bases/<tipo>/<número-año>)");
  return `https://www.impo.com.uy${m[0]}`;
}
