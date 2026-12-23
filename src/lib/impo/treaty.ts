// Tratados en IMPO (/bases/leyes-internacional/<ley>-<año>): IMPO trae todo el texto en un solo bloque, sin
// separar artículos, y a veces varios instrumentos en la misma página (la Ley 15.737 aprueba el Pacto de San
// José, los dos Pactos de la ONU y un Protocolo). Acá se separa en instrumentos y artículos.

import type { ParsedItem, ParsedNorm, SectionLevel } from "./parse";
import { htmlToText, parseImpoNorm } from "./parse";

/** Instrumentos conocidos: título y nombre corto (el que usa el detector de citas), en el orden de IMPO. */
export interface TreatyEntry {
  /** «leyes-internacional/15737-1985» */
  path: string;
  group: "ddhh" | "penal" | "extradicion" | "cooperacion";
  /** El primero es el texto principal; los demás se reconocen por su título en IMPO (`match`). */
  instruments: Array<{ title: string; short: string | null; match?: RegExp }>;
}

const t = (title: string, short: string | null = null, match?: RegExp) => ({ title, short, match });

export const TREATIES: TreatyEntry[] = [
  {
    path: "leyes-internacional/15737-1985",
    group: "ddhh",
    instruments: [
      t("Convención Americana sobre Derechos Humanos (Pacto de San José de Costa Rica)", "CADH"),
      t("Protocolo Facultativo del Pacto Internacional de Derechos Civiles y Políticos", "PF-PIDCP", /^PROTOCOLO FACULTATIVO/),
      t("Pacto Internacional de Derechos Civiles y Políticos", "PIDCP", /^PACTO INTERNACIONAL DE DERECHOS CIVILES/),
      t("Pacto Internacional de Derechos Económicos, Sociales y Culturales", "PIDESC", /^PACTO INTERNACIONAL DE DERECHOS ECONOMICOS/),
    ],
  },
  { path: "leyes-internacional/16519-1994", group: "ddhh", instruments: [t("Protocolo Adicional a la Convención Americana en materia de Derechos Económicos, Sociales y Culturales (Protocolo de San Salvador)", "Protocolo de San Salvador")] },
  { path: "leyes-internacional/16735-1996", group: "ddhh", instruments: [t("Convención Interamericana para Prevenir, Sancionar y Erradicar la Violencia contra la Mujer (Convención de Belém do Pará)", "Belém do Pará")] },
  { path: "decretos-ley-internacional/15164-1981", group: "ddhh", instruments: [t("Convención sobre la Eliminación de Todas las Formas de Discriminación contra la Mujer", "CEDAW")] },
  { path: "leyes-internacional/15798-1985", group: "ddhh", instruments: [t("Convención de las Naciones Unidas contra la Tortura y Otros Tratos o Penas Crueles, Inhumanos o Degradantes", "CCT")] },
  { path: "leyes-internacional/17914-2005", group: "ddhh", instruments: [t("Protocolo Facultativo de la Convención contra la Tortura", "OPCAT")] },
  { path: "leyes-internacional/16137-1990", group: "ddhh", instruments: [t("Convención sobre los Derechos del Niño", "CDN")] },
  { path: "leyes-internacional/16724-1995", group: "ddhh", instruments: [t("Convención Interamericana sobre Desaparición Forzada de Personas", "CIDFP")] },
  { path: "leyes-internacional/18420-2008", group: "ddhh", instruments: [t("Convención Internacional para la Protección de Todas las Personas contra las Desapariciones Forzadas", "CIPPDF")] },
  { path: "leyes-internacional/18418-2008", group: "ddhh", instruments: [t("Convención sobre los Derechos de las Personas con Discapacidad", "CDPD"), t("Protocolo Facultativo de la Convención sobre los Derechos de las Personas con Discapacidad", null, /^PROTOCOLO FACULTATIVO/)] },
  { path: "leyes-internacional/19430-2016", group: "ddhh", instruments: [t("Convención Interamericana sobre la Protección de los Derechos Humanos de las Personas Mayores", "CIPDHPM")] },
  { path: "leyes-internacional/17510-2002", group: "penal", instruments: [t("Estatuto de Roma de la Corte Penal Internacional", "Estatuto de Roma")] },
  {
    path: "leyes-internacional/17861-2004",
    group: "penal",
    instruments: [
      t("Convención de las Naciones Unidas contra la Delincuencia Organizada Transnacional (Convención de Palermo)", "Convención de Palermo"),
      t("Protocolo contra el Tráfico Ilícito de Migrantes por Tierra, Mar y Aire", null, /^PROTOCOLO CONTRA EL TRAFICO ILICITO DE MIGRANTES/),
      t("Protocolo para Prevenir, Reprimir y Sancionar la Trata de Personas, especialmente Mujeres y Niños", "Protocolo de Palermo", /^PROTOCOLO PARA PREVENIR, REPRIMIR Y SANCIONAR LA TRATA/),
    ],
  },
  { path: "leyes-internacional/18056-2006", group: "penal", instruments: [t("Convención de las Naciones Unidas contra la Corrupción", "CNUCC")] },
  { path: "leyes-internacional/16579-1994", group: "penal", instruments: [t("Convención de las Naciones Unidas contra el Tráfico Ilícito de Estupefacientes y Sustancias Sicotrópicas (Viena, 1988)", "Convención de Viena 1988")] },
  { path: "decretos-ley-internacional/15476-1983", group: "extradicion", instruments: [t("Tratado de Extradición y Cooperación en Materia Penal con los Estados Unidos de América")] },
  { path: "leyes-internacional/17225-2000", group: "extradicion", instruments: [t("Tratado de Extradición con la República Argentina")] },
  { path: "leyes-internacional/16799-1996", group: "extradicion", instruments: [t("Tratado de Extradición con el Reino de España")] },
  { path: "leyes-internacional/17498-2002", group: "extradicion", instruments: [t("Acuerdo sobre Extradición entre los Estados Partes del Mercosur")] },
  { path: "leyes-internacional/19809-2019", group: "extradicion", instruments: [t("Acuerdo sobre la Orden Mercosur de Detención y Procedimientos de Entrega")] },
  { path: "leyes-internacional/17822-2004", group: "extradicion", instruments: [t("Tratado de Extradición con los Estados Unidos Mexicanos")] },
  { path: "leyes-internacional/19586-2017", group: "extradicion", instruments: [t("Tratado de Extradición con la República Italiana")] },
  { path: "leyes-internacional/19704-2018", group: "extradicion", instruments: [t("Tratado de Extradición con la República Portuguesa")] },
  { path: "leyes-internacional/17145-1999", group: "cooperacion", instruments: [t("Protocolo de Asistencia Jurídica Mutua en Asuntos Penales del Mercosur (Protocolo de San Luis)", "Protocolo de San Luis")] },
  { path: "leyes-internacional/18810-2011", group: "cooperacion", instruments: [t("Convención Interamericana sobre Asistencia Mutua en Materia Penal")] },
  { path: "leyes-internacional/16431-1993", group: "cooperacion", instruments: [t("Tratado de Asistencia Jurídica Mutua en Asuntos Penales con los Estados Unidos de América")] },
  { path: "leyes-internacional/17821-2004", group: "cooperacion", instruments: [t("Tratado de Cooperación con México sobre Asistencia Jurídica en Materia Penal")] },
  { path: "leyes-internacional/20068-2022", group: "cooperacion", instruments: [t("Acuerdo de Cooperación Policial aplicable a los Espacios Fronterizos del Mercosur")] },
  { path: "leyes-internacional/20418-2025", group: "cooperacion", instruments: [t("Acuerdo sobre Reconocimiento Mutuo de Medidas de Protección para las Mujeres en Situación de Violencia de Género (Mercosur)")] },
  { path: "leyes-internacional/20479-2026", group: "cooperacion", instruments: [t("Protocolo sobre Traslado de Personas Sujetas a Regímenes Especiales (Mercosur)")] },
];

export const treatyUrl = (path: string) => `https://www.impo.com.uy/bases/${path}`;

export const isTreatyUrl = (url: string) => /\/bases\/[a-z-]+-internacional\//.test(url);

// número arábigo, romano («Artículo IV») u ordinal en palabras («ARTICULO VIGESIMO PRIMERO»)
const UNITS = ["PRIMERO", "SEGUNDO", "TERCERO", "CUARTO", "QUINTO", "SEXTO", "SEPTIMO", "OCTAVO", "NOVENO"];
const TENS: Record<string, number> = { DECIMO: 10, VIGESIMO: 20, TRIGESIMO: 30, CUADRAGESIMO: 40, QUINCUAGESIMO: 50 };
const ORDINAL = `(?:(?:${Object.keys(TENS).join("|")})\\s*(?:${UNITS.join("|")})?|UNDECIMO|DUODECIMO|${UNITS.join("|")}|[ÚU]NICO)`;
const ART_LINE = new RegExp(
  `^\\s*(?:ART[IÍ]CULOS?|Art[íi]culos?)\\s+(\\d{1,3}|[IVXL]{1,7}(?![\\p{L}])|${ORDINAL}(?![\\p{L}]))\\s*(?:[°º]|o\\.)?\\s*(?:[.\\-–:)]\\s*)?(.*)$`,
  "u",
);
const ROMAN: Record<string, number> = { I: 1, V: 5, X: 10, L: 50 };
function articleNumber(raw: string): number {
  if (/^\d+$/.test(raw)) return Number(raw);
  const w = raw.normalize("NFD").replace(/[̀-ͯ]/g, "").toUpperCase().replace(/\s+/g, "");
  if (/^[IVXL]+$/.test(w)) {
    let n = 0;
    for (let i = 0; i < w.length; i++) n += ROMAN[w[i]] < (ROMAN[w[i + 1]] ?? 0) ? -ROMAN[w[i]] : ROMAN[w[i]];
    return n;
  }
  if (w === "UNICO") return 1;
  if (w === "UNDECIMO") return 11;
  if (w === "DUODECIMO") return 12;
  const ten = Object.entries(TENS).find(([k]) => w.startsWith(k));
  const unit = UNITS.indexOf(ten ? w.slice(ten[0].length) : w) + 1;
  return (ten?.[1] ?? 0) + unit;
}
const STRUCT_LINE = /^\s*(PARTE|CAP[IÍ]TULO|SECCI[OÓ]N|T[IÍ]TULO)\s+([IVXLC]+|\d{1,2}|[ÚU]NICO|PRIMERA|SEGUNDA|TERCERA|CUARTA|QUINTA)\b\s*[-–.:]?\s*(.*)$/;
const INSTRUMENT_WORD = /\b(PACTO|CONVENCI[OÓ]N|PROTOCOLO|ACUERDO|TRATADO|ESTATUTO)\b/;

const LEVEL: Record<string, SectionLevel> = { PARTE: "parte", TITULO: "titulo", CAPITULO: "capitulo", SECCION: "seccion" };
const RANK: Record<string, number> = { parte: 0, titulo: 1, capitulo: 2, seccion: 3 };

const plain = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "");
const collapse = (lines: string[]) =>
  lines
    .join("\n")
    .split(/\n[ \t]*\n/)
    .map((p) => p.replace(/\s+/g, " ").trim())
    .filter(Boolean)
    .join("\n\n");
const isUpper = (s: string) => {
  const letters = s.replace(/[^\p{L}]/gu, "");
  return letters.length >= 12 && letters === letters.toUpperCase();
};

interface Piece {
  kind: "art" | "struct";
  line: number;
  number: string;
  level?: SectionLevel;
  label?: string;
  rest: string;
  /** instrumento al que pertenece (IMPO a veces intercala páginas de dos instrumentos) */
  inst: number;
  /** primer artículo de un instrumento nuevo, o vuelta a uno anterior */
  starts?: boolean;
  resumes?: boolean;
}

type Item = Omit<ParsedItem, "position">;

/** El primer bloque en mayúsculas con «Convención», «Pacto»…: el título de un instrumento; lo que sigue, su preámbulo. */
function splitTitle(seg: string[]): { before: string[]; title: string | null; after: string[] } {
  const blocks: Array<[number, number]> = [];
  let s = -1;
  seg.forEach((l, i) => {
    if (l.trim() && s < 0) s = i;
    if (!l.trim() && s >= 0) (blocks.push([s, i]), (s = -1));
  });
  if (s >= 0) blocks.push([s, seg.length]);
  for (const [a, b] of blocks) {
    const text = seg.slice(a, b).join(" ").replace(/\s+/g, " ").trim();
    if (isUpper(text) && INSTRUMENT_WORD.test(plain(text).toUpperCase())) return { before: seg.slice(0, a), title: text, after: seg.slice(b) };
  }
  return { before: seg, title: null, after: [] };
}

/** Separa un bloque de texto de IMPO en instrumentos y artículos. Devuelve null si no encuentra artículos. */
export function splitTreatyText(raw: string): Array<{ title: string | null; items: Item[] }> | null {
  const lines = htmlToText(raw).replace(/\r\n?/g, "\n").split("\n");
  const isArt = (i: number) => i >= 0 && i < lines.length && ART_LINE.test(lines[i]);

  // 1) encabezados: artículos con números que avanzan dentro de cada instrumento
  const pieces: Piece[] = [];
  const lastOf: number[] = [0];
  let cur = 0;
  let prevArtLine = -1;
  for (const [i, line] of lines.entries()) {
    const m = line.match(ART_LINE);
    if (m) {
      if (isArt(i - 1) || isArt(i + 1)) continue; // índice al comienzo: un renglón por artículo
      const n = articleNumber(m[1]);
      if (n <= 0) continue;
      const last = lastOf[cur];
      const piece: Piece = { kind: "art", line: i, number: String(n), rest: m[2].trim(), inst: cur };
      if (n === last + 1 || (n > last && n <= last + 3)) {
        // sigue el instrumento actual
      } else if (lastOf.some((l, j) => j !== cur && l > 0 && l + 1 === n)) {
        cur = lastOf.findIndex((l, j) => j !== cur && l > 0 && l + 1 === n);
        Object.assign(piece, { inst: cur, resumes: true });
      } else if (n === 1 && last >= 2 && splitTitle(lines.slice(prevArtLine + 1, i)).title !== null) {
        lastOf.push(0);
        cur = lastOf.length - 1;
        Object.assign(piece, { inst: cur, starts: true });
      } else continue;
      lastOf[cur] = n;
      prevArtLine = i;
      pieces.push(piece);
      continue;
    }
    const s = line.match(STRUCT_LINE);
    if (s && line.trim() === line.trim().toUpperCase()) {
      const word = plain(s[1]).toUpperCase();
      pieces.push({ kind: "struct", line: i, number: s[2], level: LEVEL[word], label: `${word} ${s[2]}`, rest: s[3].trim(), inst: -1 });
    }
  }
  if (!pieces.some((p) => p.kind === "art")) return null;
  // las divisiones (capítulos…) van con el instrumento del artículo que les sigue
  for (let i = pieces.length - 1, next = cur; i >= 0; i--) {
    if (pieces[i].kind === "art") next = pieces[i].inst;
    else pieces[i].inst = next;
  }

  // 2) armado
  const insts: Array<{ title: string | null; items: Item[]; stack: Array<{ level: SectionLevel; key: string }> }> = lastOf.map(() => ({
    title: null,
    items: [],
    stack: [],
  }));
  const preamble = (inst: number, ls: string[]) => {
    const text = collapse(ls.filter((l) => !/^\s*PRE[AÁ]MBULO\s*$/i.test(l)));
    if (text) insts[inst].items.push({ key: "preambulo", parentKey: null, level: "articulo", number: null, heading: "Preámbulo", text, sourceNotes: null, sourceNoteLinks: [] });
  };
  const head = splitTitle(lines.slice(0, pieces[0].line));
  insts[0].title = head.title;
  preamble(0, head.title ? head.after : head.before);

  for (const [pi, p] of pieces.entries()) {
    const inst = insts[p.inst];
    const end = pi + 1 < pieces.length ? pieces[pi + 1].line : lines.length;
    let body = lines.slice(p.line + 1, end);
    if (p.kind === "struct") {
      const level = p.level!;
      let name = p.rest || null;
      if (name) {
        for (const l of body) {
          if (!l.trim() || l.trim() !== l.trim().toUpperCase() || ART_LINE.test(l) || STRUCT_LINE.test(l)) break;
          name += ` ${l.trim()}`;
        }
      } else {
        const first = body.findIndex((l) => l.trim());
        const blank = body.findIndex((l, i) => i > first && !l.trim());
        const cand = first >= 0 ? body.slice(first, blank < 0 ? body.length : blank).join(" ").replace(/\s+/g, " ").trim() : "";
        if (cand && cand.length <= 120 && !/[.;:]$/.test(cand)) name = cand;
      }
      inst.stack = inst.stack.filter((s) => RANK[s.level] < RANK[level]);
      const key = `h:${[...inst.stack.map((s) => s.key.slice(2)), p.label!].join("|")}`;
      if (!inst.items.some((x) => x.key === key)) {
        inst.items.push({ key, parentKey: inst.stack.at(-1)?.key ?? null, level, number: p.number, heading: name, text: null, sourceNotes: null, sourceNoteLinks: [] });
      }
      inst.stack.push({ level, key });
      continue;
    }
    // epígrafe: lo que sigue en la misma línea, o el resto del primer bloque si es corto
    let heading: string | null = null;
    if (p.rest) {
      if (p.rest.length <= 120 && !/[.;,]$/.test(p.rest) && !/^\d/.test(p.rest)) heading = p.rest;
      else body = [p.rest, ...body];
    } else {
      const blank = body.findIndex((l) => !l.trim());
      const first = body.findIndex((l) => l.trim());
      if (first >= 0 && (blank < 0 || blank > first)) {
        const h = body.slice(first, blank < 0 ? body.length : blank).join(" ").replace(/\s+/g, " ").trim();
        const rest = blank < 0 ? [] : body.slice(blank);
        if (h.length <= 120 && !/[.;:,]$/.test(h) && !/^(\d|[a-z]\))/.test(h) && rest.some((l) => l.trim())) {
          heading = h;
          body = rest;
        }
      }
    }
    // antes del artículo siguiente puede venir el título (y preámbulo) de otro instrumento: no es de este
    const nextArt = pieces.slice(pi + 1).find((q) => q.kind === "art");
    if (nextArt && (nextArt.starts || nextArt.resumes)) {
      const segEnd = pieces[pi + 1].line;
      const seg = lines.slice(p.line + 1, segEnd);
      const sp = splitTitle(seg);
      if (sp.title) {
        body = body.slice(0, Math.max(0, body.length - (seg.length - sp.before.length)));
        if (nextArt.starts) {
          insts[nextArt.inst].title = sp.title;
          preamble(nextArt.inst, sp.after);
        }
      }
    }
    const key = `art:${p.number}`;
    inst.items.push({
      key: inst.items.some((x) => x.key === key) ? `${key}~${inst.items.length}` : key,
      parentKey: inst.stack.at(-1)?.key ?? null,
      level: "articulo",
      number: p.number,
      heading,
      text: collapse(body) || null,
      sourceNotes: null,
      sourceNoteLinks: [],
    });
  }
  return insts.filter((x) => x.items.length).map(({ title, items }) => ({ title, items }));
}

const titleCase = (s: string) =>
  s.toLowerCase().replace(/(^|[\s(])(\p{L})/gu, (_, a: string, b: string) => a + b.toUpperCase()).replace(/\b(De|Del|La|Las|Los|El|En|Y|E|O|U|Para|Por|Contra|Sobre|Entre|A|Con|Sus)\b/g, (w) => w.toLowerCase());

interface ImpoTreatyJson {
  tipoNorma?: string;
  referenciasNorma?: string;
  articulos?: Array<{ textoArticulo?: string }>;
}

/** Una página de tratado de IMPO, como una o más normas (una por instrumento). */
export function parseTreaty(norm: ImpoTreatyJson, sourceUrl: string): ParsedNorm[] {
  const m = sourceUrl.match(/\/bases\/([a-z-]+-internacional)\/(\d+)-(\d{4})/);
  if (!m) throw new Error("La URL no es la de un tratado en IMPO");
  const id = `${m[2]}-${m[3]}`;
  const entry = TREATIES.find((e) => e.path === `${m[1]}/${id}`);
  const legend = norm.referenciasNorma ? htmlToText(norm.referenciasNorma).replace(/\s+/g, " ").trim() || null : null;
  const tipo = (norm.tipoNorma ?? "").replace(/\(\*\)/g, "").replace(/\s+/g, " ").trim();
  const arts = norm.articulos ?? [];
  const base = { kind: "otro" as const, year: Number(m[3]), sourceLegend: legend, promulgatedAt: null, publishedAt: null };

  let parts: Array<{ title: string | null; items: Omit<ParsedItem, "position">[] }> | null = null;
  if (arts.length === 1) parts = splitTreatyText(arts[0].textoArticulo ?? "");
  if (!parts) {
    if (arts.length > 1) {
      const p = parseImpoNorm({ ...norm, tipoNorma: tipo } as Parameters<typeof parseImpoNorm>[0]);
      return [{ ...p, ...base, number: id, title: entry?.instruments[0].title ?? titleCase(tipo), shortTitle: entry?.instruments[0].short ?? null }];
    }
    throw new Error("IMPO no tiene el texto de este tratado (solo la ley que lo aprueba)");
  }
  return parts.map((part, i) => {
    const t = part.title ? plain(part.title).toUpperCase() : "";
    const known = i === 0 ? entry?.instruments[0] : entry?.instruments.find((x) => x.match?.test(t));
    // número estable: el lugar en la lista de arriba (no el orden de la página, que IMPO puede cambiar)
    const k = known && entry ? entry.instruments.indexOf(known) : i;
    return {
      ...base,
      number: k === 0 ? id : `${id}/${k + 1}`,
      title: known?.title ?? titleCase(part.title ?? (i === 0 ? tipo : `${tipo} – instrumento ${i + 1}`)),
      shortTitle: known?.short ?? null,
      items: part.items.map((it, position) => ({ ...it, position })),
    };
  });
}

/** Una página de IMPO como normas: los tratados pueden traer varios instrumentos. */
export function parseImpoSource(norm: unknown, sourceUrl: string): ParsedNorm[] {
  return isTreatyUrl(sourceUrl) ? parseTreaty(norm as ImpoTreatyJson, sourceUrl) : [parseImpoNorm(norm as Parameters<typeof parseImpoNorm>[0])];
}
