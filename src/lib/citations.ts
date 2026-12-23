// Detección de citas normativas en texto libre (sentencias): "arts. 266 y 267 del CPP",
// "artículo 5 de la Ley N° 19.580", "Código Penal, art. 310 bis", "Ley 19.889".
// Heurística con expresiones regulares: propone, el usuario confirma. Nunca crea vínculos sola.

import { and, eq } from "drizzle-orm";
import type { DB } from "@/db/client";
import { dismissedCitations, documents, judgments, links, sections } from "@/db/schema";
import { docLabel } from "./labels";
import { anchorFor } from "./search";
import { isDerogated } from "./vigencia";

/** Letra a clase sin distinguir mayúsculas ni tildes: ci("codigo") ≈ /[cC][oOóÓ].../ */
function ci(word: string): string {
  const V: Record<string, string> = { a: "aáAÁ", e: "eéEÉ", i: "iíIÍ", o: "oóOÓ", u: "uúüUÚÜ", n: "nñNÑ" };
  return word
    .split("")
    .map((c) => (c === " " ? "\\s+" : /[a-z]/.test(c) ? `[${V[c] ?? c + c.toUpperCase()}]` : c))
    .join("");
}

// Abreviaturas: solo en mayúsculas ("CP", "C.P.P."), para no confundir con palabras.
const ab = (...letters: string[]) => letters.join("\\.?\\s?") + "\\.?";
const NOT_LETTER_BEFORE = "(?<![\\p{L}\\d])";
const NOT_LETTER_AFTER = "(?![\\p{L}\\d])";

// alias, nombres (lo más largo primero) y siglas en mayúsculas
const TREATY_NAMES: Array<[string, string[], string[]?]> = [
  ["PF-PIDCP", ["protocolo facultativo del pacto internacional de derechos civiles y politicos"]],
  ["PIDCP", ["pacto internacional de derechos civiles y politicos"], ["PIDCP"]],
  ["PIDESC", ["pacto internacional de derechos economicos, sociales y culturales", "pacto internacional de derechos economicos sociales y culturales"], ["PIDESC"]],
  ["CADH", ["convencion americana sobre derechos humanos", "convencion americana de derechos humanos", "pacto de san jose de costa rica", "pacto de san jose", "convencion americana"], ["CADH"]],
  ["Protocolo de San Salvador", ["protocolo de san salvador"]],
  ["Belém do Pará", ["convencion interamericana para prevenir, sancionar y erradicar la violencia contra la mujer", "convencion interamericana para prevenir sancionar y erradicar la violencia contra la mujer", "convencion de belem do para", "belem do para"]],
  ["CEDAW", ["convencion sobre la eliminacion de todas las formas de discriminacion contra la mujer"], ["CEDAW"]],
  ["OPCAT", ["protocolo facultativo de la convencion contra la tortura"], ["OPCAT"]],
  ["CCT", ["convencion de las naciones unidas contra la tortura", "convencion contra la tortura"]],
  ["CDN", ["convencion internacional sobre los derechos del nino", "convencion sobre los derechos del nino", "convencion de los derechos del nino"], ["CDN"]],
  ["CIDFP", ["convencion interamericana sobre desaparicion forzada de personas"]],
  ["CIPPDF", ["convencion internacional para la proteccion de todas las personas contra las desapariciones forzadas"]],
  ["CDPD", ["convencion sobre los derechos de las personas con discapacidad"]],
  ["CIPDHPM", ["convencion interamericana sobre la proteccion de los derechos humanos de las personas mayores"]],
  ["Estatuto de Roma", ["estatuto de roma de la corte penal internacional", "estatuto de roma"]],
  ["Protocolo de Palermo", ["protocolo para prevenir, reprimir y sancionar la trata de personas", "protocolo para prevenir reprimir y sancionar la trata de personas", "protocolo de palermo"]],
  ["Convención de Palermo", ["convencion de las naciones unidas contra la delincuencia organizada transnacional", "convencion de palermo"]],
  ["CNUCC", ["convencion de las naciones unidas contra la corrupcion"]],
  ["Convención de Viena 1988", ["convencion de las naciones unidas contra el trafico ilicito de estupefacientes y sustancias sicotropicas", "convencion de viena de 1988"]],
  ["Protocolo de San Luis", ["protocolo de asistencia juridica mutua en asuntos penales", "protocolo de san luis"]],
];

/** Cuerpos normativos por sigla o nombre → alias (short_title en la base). El orden importa: lo más largo primero. */
const CODES: Array<[alias: string, pattern: string]> = [
  ["CPP 1980", `(?:${ab("C", "P", "P")}|${ci("codigo del proceso penal")})\\s*(?:${ci("de")}\\s*)?(?:19)?80${NOT_LETTER_AFTER}`],
  ["CPP", `(?:${ab("N", "C", "P", "P")}|(?:${ci("nuevo")}\\s+)?${ab("C", "P", "P")}|(?:${ci("nuevo")}\\s+)?${ci("codigo del proceso penal")}|${ci("codigo de procedimiento penal")})`],
  ["CGP", `(?:${ab("C", "G", "P")}|${ci("codigo general del proceso")})`],
  ["CNA", `(?:${ab("C", "N", "A")}|${ci("codigo de la ninez y")}\\s+(?:${ci("de")}\\s+)?${ci("la adolescencia")})`],
  // «C. Penal», «CPU» (Código Penal Uruguayo)
  ["CP", `(?:${ab("C", "P", "U")}|C\\.?\\s?${ci("penal")}|${ab("C", "P")}(?!\\s?P)|${ci("codigo penal")})`],
  ["CC", `(?:${ab("C", "C")}|${ci("codigo civil")})`],
  ["Constitución", `${ci("constitucion")}(?:\\s+${ci("de la republica")}|\\s+${ci("nacional")})?`],
  // Tratados (short_title de los cargados desde IMPO, ver impo/treaty.ts). Por nombre o sigla, nunca «la Convención» a secas.
  ...TREATY_NAMES.map(([alias, names, abbr]): [string, string] => [alias, `(?:${[...(abbr ?? []).map((l) => ab(...l.split(""))), ...names.map(ci)].join("|")})`]),
];

const LAW = `(?:${ci("decreto")}\\s*[-–]?\\s*${ci("ley")}|D\\.?\\s?L\\.?|${ci("ley")})\\s*(?:[Nn](?:\\.\\s?[°º]|[°º]|[oO]\\.|[rR][oO]\\.?|[úuÚU][mM](?:[eE][rR][oO]|\\.)?)?\\s*)?(\\d{1,2}\\.\\d{3}|\\d{4,5})(?![\\d.]\\d)`;

/** "del mismo cuerpo", "de la citada ley", "de este Código": remite a lo último citado. */
const SAME = `(?:${ci("eiusdem")}|${ci("ejusdem")}|(?:${ci("mismo")}|${ci("citado")}|${ci("referido")}|${ci("dicho")}|${ci("precitado")}|${ci("este")}|${ci("ese")})\\s+(?:${ci("cuerpo")}(?:\\s+(?:${ci("legal")}|${ci("normativo")}))?|${ci("codigo")}|${ci("texto")}(?:\\s+${ci("legal")})?|${ci("ordenamiento")})|(?:${ci("misma")}|${ci("citada")}|${ci("referida")}|${ci("dicha")}|${ci("precitada")}|${ci("esta")})\\s+(?:${ci("ley")}|${ci("norma")}))`;

/** En el texto de una norma: «este Código», «la presente ley», «este decreto» = la propia norma. */
const SELF = `(?:(?:${ci("este")}|${ci("presente")})\\s+(?:${ci("codigo")}|${ci("cuerpo")}(?:\\s+(?:${ci("legal")}|${ci("normativo")}))?|${ci("texto")}(?:\\s+${ci("legal")})?|${ci("decreto")}(?:[-\\s]${ci("ley")})?)|(?:${ci("esta")}|${ci("presente")})\\s+(?:${ci("ley")}|${ci("norma")}))`;
/** En una norma, «este»/«esta» no remiten a lo último citado sino a la norma misma. */
const SAME_NORM = SAME.replace(`|${ci("este")}|${ci("ese")}`, "").replace(`|${ci("esta")}`, "");

const targetPattern = (norm: boolean) =>
  `(?:${CODES.map(([, p], i) => `(?<c${i}>${p})`).join("|")}|${LAW.replace("(\\d", "(?<law>\\d")}|${norm ? `(?<self>${SELF})|(?<same>${SAME_NORM})` : `(?<same>${SAME})`})`;
const TARGET = targetPattern(false);

const ART = `${ci("art")}(?:${ci("iculo")}${ci("s")}?|${ci("s")})?\\.?\\s*`;
// «279 B del Código Penal»: letra mayúscula sola como sufijo (en minúscula sería «a» de un rango)
const SUFFIX = "(?:\\s*(?:bis|ter|quater|quinquies|Bis|Ter|Quater|Quinquies|BIS|TER|QUATER|QUINQUIES)(?![\\p{L}])|\\s?[A-F](?![\\p{L}\\d]))?";
const NUM = `\\d{1,4}(?:\\s*[º°]|o\\.?(?![\\p{L}\\d]))?${SUFFIX}(?:\\.\\d{1,2}(?![\\d.])(?:\\s?[b-df-np-tv-xz]\\)?(?![\\p{L}\\d]))?)?`;
// inciso, numeral, literal, ordinal: se aceptan y se descartan ("art. 266 inc. 2")
const QUAL_WORD = "(?:\\d{1,2}(?:[º°]|o\\.?|er\\.?)?|primero|segundo|tercero|cuarto|quinto|sexto|final|[uú]ltimo|[IVX]{1,4}[º°]?)(?![\\p{L}\\d])";
const QUAL_LETTER = "[a-zA-Z]\\)?(?![\\p{L}\\d])";
// una lista de valores del mismo tipo: en «literal f y 9» el 9 es otro artículo, no otro literal
const QUAL_VALUE = `(?:${QUAL_WORD}(?:\\s*(?:,|y|e)\\s*${QUAL_WORD})*|${QUAL_LETTER}(?:\\s*(?:,|y|e)\\s*${QUAL_LETTER})*)`;
// la palabra entera: con \\p{L}* el motor partía «inciso» en «inc-is» + «o» y tomaba la «o» como valor
const QUAL = `(?:\\s*,?\\s*(?:inc(?:iso)?s?|num(?:eral)?(?:es)?|[nN]r?al(?:es)?|lit(?:eral)?(?:es)?|ord(?:inal)?(?:es)?|[nN](?:[º°]|[oO]\\.|[rR][oO]\\.?))(?![\\p{L}])\\.?\\s*${QUAL_VALUE})`;
const SEP = "\\s*(?:,?\\s*(?:y\\s+)?(?:en\\s+particular|especialmente)\\s+(?:el\\s+|los\\s+)?|,\\s*(?:y|e)\\s|,|;|-|–|\\s(?:y|e|o|u|a|al|hasta)\\s)\\s*";
// «3° al 8° inclusive»: la palabra no corta la lista
const INCL = "(?:\\s*,?\\s*(?:inclusive|INCLUSIVE)(?![\\p{L}]))?(?:\\s*,?\\s*(?:y\\s+)?(?:cc|ss|sgtes?|sigs?|concordantes|siguientes)\\.?(?![\\p{L}]))*";
// «270 (incisos primero a tercero)»
const PAREN_QUAL = `(?:\\s*\\((?:inc|num|nal|lit)[^()]{0,40}\\))`;
const LIST = `${NUM}${QUAL}*${PAREN_QUAL}?${INCL}(?:${SEP}${NUM}${QUAL}*${PAREN_QUAL}?${INCL})*`;
const CONN = `\\s*,?\\s*(?:(?:${ci("del")}|${ci("de la")}|${ci("de el")}|${ci("de")}|${ci("en el")}|${ci("en la")})\\s+)?`;

// «artículo 81 C. Penal de la Nación», «del Código Penal argentino»: código extranjero, no se toma
const FOREIGN = `(?!\\s*,?\\s*(?:${ci("de la nacion")}|${ci("de la republica argentina")}|${["argentino", "espanol", "chileno", "aleman", "italiano", "frances", "brasileno", "paraguayo", "peruano", "colombiano", "mexicano"].map(ci).join("|")}|${ci("de")}\\s+(?:${["argentina", "espana", "chile", "alemania", "italia", "francia", "brasil", "paraguay", "peru", "colombia", "mexico"].map(ci).join("|")}))(?![\\p{L}]))`;

const buildPattern = (target: string) =>
  new RegExp(
    [
      // A: "arts. 266 y 267 del CPP"
      `${NOT_LETTER_BEFORE}(?<artsA>${ART})(?<listA>${LIST})${CONN}${target}${NOT_LETTER_AFTER}${FOREIGN}`,
      // B: "CPP, art. 266", "Ley 19.574 art. 34"
      `${NOT_LETTER_BEFORE}${target.replace(/\?<(\w+)>/g, "?<$1B>")}${FOREIGN}\\s*,?\\s*(?:${ci("en su")}\\s+)?(?<artsB>${ART})(?<listB>${LIST})${NOT_LETTER_AFTER}`,
      // C: la ley sola
      `${NOT_LETTER_BEFORE}${LAW.replace("(\\d", "(?<lawC>\\d")}${NOT_LETTER_AFTER}`,
    ].join("|"),
    "dgu",
  );
const PATTERN = buildPattern(TARGET);
const NORM_PATTERN = buildPattern(targetPattern(true));

// En una norma, «artículo 46» a secas es de la misma norma; también «el artículo anterior».
const BARE = new RegExp(
  `${NOT_LETTER_BEFORE}(?<arts>${ART})(?:(?<list>${LIST})|(?<rel>${ci("anterior")}|${ci("precedente")}|${ci("siguiente")}))${NOT_LETTER_AFTER}`,
  "dgu",
);
// …salvo que siga otro texto que no reconocemos: «artículo 5 del Estatuto de Roma», «del Código Tributario».
const EXTERNAL = new RegExp(
  // «artículo 18 párrafo 2 del Estatuto», «artículo 14, inciso segundo, de la ley citada»
  `^(?:\\s*,?\\s*(?:${ci("parrafo")}|${ci("inciso")}|${ci("numeral")}|${ci("literal")}|${ci("apartado")}|${ci("ordinal")})\\s+[\\p{L}\\d°º)]+)*\\s*,?\\s*(?:${ci("del")}|${ci("de")}\\s+(?:${ci("la")}|${ci("los")}|${ci("las")})|${ci("de")})\\s+(?:\\p{Lu}|${["ley", "decreto", "codigo", "convencion", "pacto", "estatuto", "reglamento", "constitucion", "tratado", "acuerdo", "protocolo", "resolucion", "acordada", "texto", "mismo", "misma", "citad", "referid", "dich", "precitad", "titulo", "capitulo", "libro", "seccion"].map(ci).join("|")})`,
  "u",
);
// …o que esté entre paréntesis justo después de nombrar otro texto: «del Código Rural (artículos 39 a 48)».
const EXTERNAL_BEFORE = new RegExp(
  `(?:${["codigo", "estatuto", "convencion", "pacto", "tratado", "protocolo", "reglamento", "decreto"].map(ci).join("|")})[^.;()]{0,60}\\(\\s*$`,
  "u",
);

export type CitationTarget = { kind: "code"; alias: string } | { kind: "law"; number: string } | { kind: "self" };

export interface Detected {
  start: number;
  end: number;
  raw: string;
  target: CitationTarget;
  /** vacío = la norma entera */
  articles: string[];
  /** «el artículo anterior» (-1) o «siguiente» (+1), respecto del artículo donde está la cita */
  relative?: -1 | 1;
  /** Cada número de una lista, con su posición en el texto: «artículos 266 y 268» → 266 y 268 */
  parts?: CitationPart[];
}

export interface CitationPart {
  start: number;
  end: number;
  article: string;
}

const NUM_RE = new RegExp(NUM, "gu");
const QUAL_RE = new RegExp(QUAL, "gu");

/** Posición de cada número de la lista (sin los «inc. 2»), relativa al texto completo. */
function listParts(list: string, offset: number): CitationPart[] {
  const masked = list.replace(QUAL_RE, (q) => " ".repeat(q.length));
  const out: CitationPart[] = [];
  for (const m of masked.matchAll(NUM_RE)) {
    const raw = m[0].replace(/\s+$/, "");
    const [article] = parseArticleList(raw);
    if (article) out.push({ start: offset + m.index, end: offset + m.index + raw.length, article });
  }
  return out;
}

/**
 * Tramos enlazables de una cita: uno por número de la lista. El primero arranca donde la cita
 * («artículos 266») y el último termina donde ella («268 del CPP»), para que se vea a qué norma va.
 * Sin lista (o con un solo número), la cita entera.
 */
export function citationParts(d: Detected): Array<{ start: number; end: number; articles: string[] }> {
  if (!d.parts || d.parts.length < 2) return [{ start: d.start, end: d.end, articles: d.articles }];
  return d.parts.map((p, i, all) => ({
    start: i === 0 ? d.start : p.start,
    end: i === all.length - 1 ? d.end : p.end,
    articles: [p.article],
  }));
}

const MAX_RANGE = 15;

/** "266 inc. 2, 267 a 269 y 310 bis" → ["266", "267", "268", "269", "310 bis"] */
export function parseArticleList(list: string): string[] {
  const cleaned = list
    .replace(new RegExp(QUAL, "gu"), "")
    .replace(/\.\d{1,2}(?![\d.])(?:\s?[b-df-np-tv-xz]\)?(?![\p{L}\d]))?/gu, "")
    .replace(/(\d)\s?([A-F])(?![\p{L}\d])/gu, "$1 letra$2");
  const out: string[] = [];
  let range = false;
  for (const m of cleaned.matchAll(/(\d{1,4})(?:\s*[º°])?(?:\s*(bis|ter|quater|quinquies|letra[a-f]))?|(-|–|\ba\b|\bal\b|\bhasta\b)/giu)) {
    if (m[3]) {
      range = true;
      continue;
    }
    const n = m[1];
    const art = m[2] ? `${n} ${m[2].toLowerCase().replace(/^letra/, "")}` : n;
    const prev = out.at(-1);
    if (range && prev && /^\d+$/.test(prev) && !m[2]) {
      const from = Number(prev);
      const to = Number(n);
      if (to > from && to - from <= MAX_RANGE) for (let k = from + 1; k < to; k++) out.push(String(k));
    }
    range = false;
    if (!out.includes(art)) out.push(art);
  }
  return out;
}

/** Tramos entre comillas: en una ley que modifica otra, el texto citado habla en nombre de la otra. */
function quoteRegions(text: string): Array<[number, number]> {
  const out: Array<[number, number]> = [];
  const pairs: Record<string, string> = { "“": "”", "«": "»" };
  for (let i = 0; i < text.length; i++) {
    const close = pairs[text[i]];
    if (close) {
      const j = text.indexOf(close, i + 1);
      if (j < 0) continue;
      out.push([i, j]);
      i = j;
    } else if (text[i] === '"') {
      const j = text.indexOf('"', i + 1);
      if (j < 0) continue;
      out.push([i, j]);
      i = j;
    }
  }
  return out;
}

/**
 * Busca citas en el texto. Las referencias "del mismo cuerpo" toman la última norma citada antes.
 * Con { norm: true } (texto de una norma): «este Código», «la presente ley» y «artículo 46» a secas
 * remiten a la propia norma (target self), salvo entre comillas después de citar otra norma
 * («Sustitúyese el artículo 266 del CPP por el siguiente: “… artículo 265 de este Código …”»).
 */
export function detectCitations(text: string, opts: { norm?: boolean; cpp1980?: boolean } = {}): Detected[] {
  const out: Detected[] = [];
  let last: CitationTarget | null = null;
  for (const m of text.matchAll(opts.norm ? NORM_PATTERN : PATTERN)) {
    const g = m.groups ?? {};
    let target: CitationTarget | null = null;
    const lawNumber = g.law ?? g.lawB ?? g.lawC;
    if (lawNumber) target = { kind: "law", number: lawNumber.replace(".", "") };
    else if (g.self !== undefined || g.selfB !== undefined) target = { kind: "self" };
    else if (g.same !== undefined || g.sameB !== undefined) target = last;
    else {
      const i = CODES.findIndex((_, k) => g[`c${k}`] !== undefined || g[`c${k}B`] !== undefined);
      if (i >= 0) target = { kind: "code", alias: CODES[i][0] };
      // causa del CPP de 1980: «CPP» a secas es ese; «nuevo CPP» o «NCPP» siguen siendo el de 2017
      if (opts.cpp1980 && target?.kind === "code" && target.alias === "CPP" && !/nuevo|\bN\.?\s?C\.?\s?P\.?\s?P/iu.test(m[0])) {
        target = { kind: "code", alias: "CPP 1980" };
      }
    }
    if (!target) continue; // "del mismo cuerpo" sin cita previa
    last = target;
    const list = g.listA ?? g.listB;
    // "del CPP." : el punto final es de la oración, no de la sigla (en "C.P.P." sí es de la sigla)
    const raw = /[^.]\p{Lu}\.$/u.test(m[0]) ? m[0].slice(0, -1) : m[0];
    const at = m.indices?.groups?.listA ?? m.indices?.groups?.listB;
    out.push({
      start: m.index,
      end: m.index + raw.length,
      raw,
      target,
      articles: list ? parseArticleList(list) : [],
      ...(list && at ? { parts: listParts(list, at[0]) } : {}),
    });
  }
  if (!opts.norm) return out;

  const taken = (a: number, b: number) => out.some((d) => a < d.end && b > d.start);
  for (const m of text.matchAll(BARE)) {
    const end = m.index + m[0].length;
    if (taken(m.index, end) || EXTERNAL.test(text.slice(end, end + 80)) || EXTERNAL_BEFORE.test(text.slice(Math.max(0, m.index - 80), m.index))) continue;
    const g = m.groups ?? {};
    const rel = g.rel ? (/^sig/i.test(g.rel) ? 1 : -1) : undefined;
    const articles = g.list ? parseArticleList(g.list) : [];
    if (!rel && !articles.length) continue;
    const at = m.indices?.groups?.list;
    out.push({
      start: m.index,
      end,
      raw: m[0],
      target: { kind: "self" },
      articles,
      ...(rel ? { relative: rel } : {}),
      ...(g.list && at ? { parts: listParts(g.list, at[0]) } : {}),
    });
  }
  out.sort((a, b) => a.start - b.start);

  // entre comillas, «este Código» y los artículos a secas son de la norma citada justo antes
  const regions = quoteRegions(text);
  if (regions.length) {
    for (const d of out) {
      if (d.target.kind !== "self") continue;
      const region = regions.find(([a, b]) => d.start > a && d.end <= b);
      if (!region) continue;
      const before = out.filter((x) => x.end <= region[0] && x.target.kind !== "self").at(-1);
      if (before) {
        d.target = before.target;
        delete d.relative; // «el artículo anterior» de otra norma: sin dato para resolverlo
        if (!d.articles.length) d.start = d.end; // se descarta abajo
      }
    }
  }
  return out.filter((d) => d.end > d.start);
}

// ---------- resolución contra la base ----------

export type ProposalStatus = "propuesta" | "vinculada" | "descartada" | "sin_articulo" | "no_cargada";

export interface Proposal {
  /** "<documento>|<sección o vacío>" o, si no está en la base, "?<norma>|<artículo>" */
  key: string;
  label: string;
  status: ProposalStatus;
  documentId: string | null;
  sectionId: string | null;
  href: string | null;
  /** cuántas veces aparece en el texto */
  count: number;
  /** cómo aparece la primera vez */
  sample: string;
}

export interface CitationSpan {
  start: number;
  end: number;
  href: string | null;
  title: string;
  /** el artículo de destino está derogado entero */
  derogated?: boolean;
}

export interface TargetDoc {
  id: string;
  kind: string;
  shortTitle: string | null;
  number: string | null;
  title: string;
}

export function targetKey(t: CitationTarget): string {
  return t.kind === "code" ? `c:${t.alias}` : t.kind === "law" ? `l:${t.number}` : "self";
}

export function findDocument(db: DB, target: CitationTarget): TargetDoc | null {
  const sel = { id: documents.id, kind: documents.kind, shortTitle: documents.shortTitle, number: documents.number, title: documents.title };
  if (target.kind === "self") return null; // solo en normas: lo resuelve quien conoce el documento
  if (target.kind === "code") {
    return db.select(sel).from(documents).where(eq(documents.shortTitle, target.alias)).get() ?? null;
  }
  return (
    db
      .select(sel)
      .from(documents)
      .where(eq(documents.number, target.number))
      .all()
      .filter((d) => d.kind !== "sentencia")[0] ?? null
  );
}

export function unloadedLabel(target: CitationTarget): string {
  if (target.kind === "code") return target.alias;
  if (target.kind === "self") return "esta norma";
  const n = target.number.length === 5 ? `${target.number.slice(0, 2)}.${target.number.slice(2)}` : target.number;
  return `Ley ${n}`;
}

/**
 * Citas del texto resueltas contra lo cargado, con su estado para este documento:
 * propuesta (se puede vincular), vinculada, descartada, sin_articulo (la norma está pero el artículo no) o no_cargada.
 */
export function citationProposals(db: DB, documentId: string, text: string): { proposals: Proposal[]; spans: CitationSpan[] } {
  const cpp = db.select({ cpp: judgments.cpp }).from(judgments).where(eq(judgments.documentId, documentId)).get()?.cpp;
  const detected = detectCitations(text, { cpp1980: cpp === "1980" });
  const docCache = new Map<string, TargetDoc | null>();
  const sectionCache = new Map<string, { id: string; key: string; text: string | null; source_notes: string | null } | null>();
  const linked = new Set(
    db
      .select({ to: links.toDocumentId, sec: links.toSectionId })
      .from(links)
      .where(eq(links.fromDocumentId, documentId))
      .all()
      .map((l) => `${l.to}|${l.sec ?? ""}`),
  );
  const dismissed = new Set(
    db.select({ k: dismissedCitations.targetKey }).from(dismissedCitations).where(eq(dismissedCitations.fromDocumentId, documentId)).all().map((r) => r.k),
  );

  const byKey = new Map<string, Proposal>();
  const spans: CitationSpan[] = [];
  for (const d of detected) {
    const tKey = targetKey(d.target);
    if (!docCache.has(tKey)) docCache.set(tKey, findDocument(db, d.target));
    const doc = docCache.get(tKey)!;
    if (doc?.id === documentId) continue;
    const docName = doc ? docLabel(doc) : unloadedLabel(d.target);
    const hrefs = new Map<string, string>();
    const derogatedArts = new Set<string>();
    for (const article of d.articles.length ? d.articles : [null]) {
      let section: { id: string; key: string; text: string | null; source_notes: string | null } | null = null;
      if (doc && article) {
        const sKey = `${doc.id}|${article}`;
        if (!sectionCache.has(sKey)) {
          const row = db.$client
            .prepare(`select id, key, text, source_notes from sections where document_id = ? and level = 'articulo' and lower(number) = lower(?) limit 1`)
            .get(doc.id, article) as { id: string; key: string; text: string | null; source_notes: string | null } | undefined;
          sectionCache.set(sKey, row ?? null);
        }
        section = sectionCache.get(sKey)!;
      }
      const label = article ? `${docName}, art. ${article}` : docName;
      const key = doc ? (article && !section ? `?${doc.id}|${article}` : `${doc.id}|${section?.id ?? ""}`) : `?${tKey}|${article ?? ""}`;
      const href = doc ? `/doc/${doc.id}${section ? `#${anchorFor(section.key)}` : ""}` : null;
      if (href && (section || !article)) hrefs.set(article ?? "", href);
      if (section && isDerogated(section.text, section.source_notes)) derogatedArts.add(article!);
      const prev = byKey.get(key);
      if (prev) {
        prev.count++;
        continue;
      }
      const status: ProposalStatus = !doc
        ? "no_cargada"
        : article && !section
          ? "sin_articulo"
          : linked.has(key)
            ? "vinculada"
            : dismissed.has(key)
              ? "descartada"
              : "propuesta";
      byKey.set(key, { key, label, status, documentId: doc?.id ?? null, sectionId: section?.id ?? null, href, count: 1, sample: d.raw });
    }
    // en el texto, un enlace por artículo de la lista; la cita sin artículos, a la norma
    if (!doc) {
      spans.push({ start: d.start, end: d.end, href: null, title: `${docName}: no está cargada` });
      continue;
    }
    for (const piece of citationParts(d)) {
      const art = piece.articles.find((a) => hrefs.has(a)) ?? (piece.articles.length ? null : "");
      const href = art === null ? `/doc/${doc.id}` : (hrefs.get(art) ?? `/doc/${doc.id}`);
      const derogated = Boolean(art && derogatedArts.has(art));
      const what = art ? `, art. ${art}${derogated ? " (derogado)" : ""}` : piece.articles.length ? `, art. ${piece.articles[0]} (no está en la base)` : "";
      spans.push({ start: piece.start, end: piece.end, href, title: `Ir a ${docName}${what}`, ...(derogated ? { derogated } : {}) });
    }
  }
  return { proposals: [...byKey.values()], spans };
}

export function dismissCitation(db: DB, fromDocumentId: string, targetKey: string) {
  db.insert(dismissedCitations).values({ fromDocumentId, targetKey }).onConflictDoNothing().run();
}

export function restoreCitation(db: DB, fromDocumentId: string, targetKey: string) {
  db.delete(dismissedCitations)
    .where(and(eq(dismissedCitations.fromDocumentId, fromDocumentId), eq(dismissedCitations.targetKey, targetKey)))
    .run();
}

/** Clave "<documento>|<sección>" → ids, comprobando que existan. */
export function parseTargetKey(db: DB, key: string): { documentId: string; sectionId: string | null } | null {
  const [documentId, sectionId = ""] = key.split("|");
  if (!documentId || key.startsWith("?")) return null;
  if (!db.select({ id: documents.id }).from(documents).where(eq(documents.id, documentId)).get()) return null;
  if (!sectionId) return { documentId, sectionId: null };
  const s = db.select({ id: sections.id }).from(sections).where(and(eq(sections.id, sectionId), eq(sections.documentId, documentId))).get();
  return s ? { documentId, sectionId } : null;
}
