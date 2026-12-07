// Detección de citas normativas en texto libre (sentencias): "arts. 266 y 267 del CPP",
// "artículo 5 de la Ley N° 19.580", "Código Penal, art. 310 bis", "Ley 19.889".
// Heurística con expresiones regulares: propone, el usuario confirma. Nunca crea vínculos sola.

import { and, eq } from "drizzle-orm";
import type { DB } from "@/db/client";
import { dismissedCitations, documents, links, sections } from "@/db/schema";
import { docLabel } from "./labels";
import { anchorFor } from "./search";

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

/** Cuerpos normativos por sigla o nombre → alias (short_title en la base). El orden importa: lo más largo primero. */
const CODES: Array<[alias: string, pattern: string]> = [
  ["CPP 1980", `(?:${ab("C", "P", "P")}|${ci("codigo del proceso penal")})\\s*(?:${ci("de")}\\s*)?(?:19)?80${NOT_LETTER_AFTER}`],
  ["CPP", `(?:${ab("N", "C", "P", "P")}|${ab("C", "P", "P")}|(?:${ci("nuevo")}\\s+)?${ci("codigo del proceso penal")})`],
  ["CGP", `(?:${ab("C", "G", "P")}|${ci("codigo general del proceso")})`],
  ["CNA", `(?:${ab("C", "N", "A")}|${ci("codigo de la ninez y")}\\s+(?:${ci("de")}\\s+)?${ci("la adolescencia")})`],
  ["CP", `(?:${ab("C", "P")}(?!\\s?P)|${ci("codigo penal")})`],
  ["CC", `(?:${ab("C", "C")}|${ci("codigo civil")})`],
  ["Constitución", `${ci("constitucion")}(?:\\s+${ci("de la republica")}|\\s+${ci("nacional")})?`],
];

const LAW = `(?:${ci("decreto")}[-\\s]?${ci("ley")}|D\\.?\\s?L\\.?|${ci("ley")})\\s*(?:[Nn](?:[°º]|[oO]\\.|[rR][oO]\\.?|[úuÚU][mM](?:[eE][rR][oO]|\\.)?)?\\s*)?(\\d{1,2}\\.\\d{3}|\\d{4,5})(?![\\d.]\\d)`;

/** "del mismo cuerpo", "de la citada ley", "de este Código": remite a lo último citado. */
const SAME = `(?:(?:${ci("mismo")}|${ci("citado")}|${ci("referido")}|${ci("dicho")}|${ci("precitado")}|${ci("este")}|${ci("ese")})\\s+(?:${ci("cuerpo")}(?:\\s+(?:${ci("legal")}|${ci("normativo")}))?|${ci("codigo")}|${ci("texto")}(?:\\s+${ci("legal")})?|${ci("ordenamiento")})|(?:${ci("misma")}|${ci("citada")}|${ci("referida")}|${ci("dicha")}|${ci("precitada")}|${ci("esta")})\\s+(?:${ci("ley")}|${ci("norma")}))`;

const TARGET = `(?:${CODES.map(([, p], i) => `(?<c${i}>${p})`).join("|")}|${LAW.replace("(\\d", "(?<law>\\d")}|(?<same>${SAME}))`;

const ART = `${ci("art")}(?:${ci("iculo")}${ci("s")}?|${ci("s")})?\\.?\\s*`;
const SUFFIX = "(?:\\s*(?:bis|ter|quater|quinquies|BIS|TER)(?![\\p{L}]))?";
const NUM = `\\d{1,4}(?:\\s*[º°])?${SUFFIX}(?:\\.\\d{1,2}(?![\\d.]))?`;
// inciso, numeral, literal, ordinal: se aceptan y se descartan ("art. 266 inc. 2")
const QUAL_VALUE = "(?:\\d{1,2}|[a-z]\\)?|[IVX]{1,4})[º°]?(?![\\p{L}\\d])";
const QUAL = `(?:\\s*,?\\s*(?:inc|num|lit|ord)\\p{L}*\\.?\\s*${QUAL_VALUE}(?:\\s*(?:,|y|e)\\s*${QUAL_VALUE})*)`;
const SEP = "\\s*(?:,|;|-|–|\\s(?:y|e|a|al|hasta)\\s)\\s*";
const LIST = `${NUM}${QUAL}*(?:${SEP}${NUM}${QUAL}*)*`;
const CONN = `\\s*,?\\s*(?:(?:${ci("del")}|${ci("de la")}|${ci("de el")}|${ci("de")}|${ci("en el")}|${ci("en la")})\\s+)?`;

const PATTERN = new RegExp(
  [
    // A: "arts. 266 y 267 del CPP"
    `${NOT_LETTER_BEFORE}(?<artsA>${ART})(?<listA>${LIST})${CONN}${TARGET}${NOT_LETTER_AFTER}`,
    // B: "CPP, art. 266", "Ley 19.574 art. 34"
    `${NOT_LETTER_BEFORE}${TARGET.replace(/\?<(\w+)>/g, "?<$1B>")}\\s*,?\\s*(?:${ci("en su")}\\s+)?(?<artsB>${ART})(?<listB>${LIST})${NOT_LETTER_AFTER}`,
    // C: la ley sola
    `${NOT_LETTER_BEFORE}${LAW.replace("(\\d", "(?<lawC>\\d")}${NOT_LETTER_AFTER}`,
  ].join("|"),
  "gu",
);

export type CitationTarget = { kind: "code"; alias: string } | { kind: "law"; number: string };

export interface Detected {
  start: number;
  end: number;
  raw: string;
  target: CitationTarget;
  /** vacío = la norma entera */
  articles: string[];
}

const MAX_RANGE = 15;

/** "266 inc. 2, 267 a 269 y 310 bis" → ["266", "267", "268", "269", "310 bis"] */
export function parseArticleList(list: string): string[] {
  const cleaned = list.replace(new RegExp(QUAL, "gu"), "").replace(/\.\d{1,2}(?![\d.])/g, "");
  const out: string[] = [];
  let range = false;
  for (const m of cleaned.matchAll(/(\d{1,4})(?:\s*[º°])?(?:\s*(bis|ter|quater|quinquies))?|(-|–|\ba\b|\bal\b|\bhasta\b)/giu)) {
    if (m[3]) {
      range = true;
      continue;
    }
    const n = m[1];
    const art = m[2] ? `${n} ${m[2].toLowerCase()}` : n;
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

/** Busca citas en el texto. Las referencias "del mismo cuerpo" toman la última norma citada antes. */
export function detectCitations(text: string): Detected[] {
  const out: Detected[] = [];
  let last: CitationTarget | null = null;
  for (const m of text.matchAll(PATTERN)) {
    const g = m.groups ?? {};
    let target: CitationTarget | null = null;
    const lawNumber = g.law ?? g.lawB ?? g.lawC;
    if (lawNumber) target = { kind: "law", number: lawNumber.replace(".", "") };
    else if (g.same !== undefined || g.sameB !== undefined) target = last;
    else {
      const i = CODES.findIndex((_, k) => g[`c${k}`] !== undefined || g[`c${k}B`] !== undefined);
      if (i >= 0) target = { kind: "code", alias: CODES[i][0] };
    }
    if (!target) continue; // "del mismo cuerpo" sin cita previa
    last = target;
    const list = g.listA ?? g.listB;
    // "del CPP." : el punto final es de la oración, no de la sigla (en "C.P.P." sí es de la sigla)
    const raw = /[^.]\p{Lu}\.$/u.test(m[0]) ? m[0].slice(0, -1) : m[0];
    out.push({ start: m.index, end: m.index + raw.length, raw, target, articles: list ? parseArticleList(list) : [] });
  }
  return out;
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
}

interface TargetDoc {
  id: string;
  kind: string;
  shortTitle: string | null;
  number: string | null;
  title: string;
}

function findDocument(db: DB, target: CitationTarget): TargetDoc | null {
  const sel = { id: documents.id, kind: documents.kind, shortTitle: documents.shortTitle, number: documents.number, title: documents.title };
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

function unloadedLabel(target: CitationTarget): string {
  if (target.kind === "code") return target.alias;
  const n = target.number.length === 5 ? `${target.number.slice(0, 2)}.${target.number.slice(2)}` : target.number;
  return `Ley ${n}`;
}

/**
 * Citas del texto resueltas contra lo cargado, con su estado para este documento:
 * propuesta (se puede vincular), vinculada, descartada, sin_articulo (la norma está pero el artículo no) o no_cargada.
 */
export function citationProposals(db: DB, documentId: string, text: string): { proposals: Proposal[]; spans: CitationSpan[] } {
  const detected = detectCitations(text);
  const docCache = new Map<string, TargetDoc | null>();
  const sectionCache = new Map<string, { id: string; key: string } | null>();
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
    const tKey = d.target.kind === "code" ? `c:${d.target.alias}` : `l:${d.target.number}`;
    if (!docCache.has(tKey)) docCache.set(tKey, findDocument(db, d.target));
    const doc = docCache.get(tKey)!;
    if (doc?.id === documentId) continue;
    const docName = doc ? docLabel(doc) : unloadedLabel(d.target);
    const hrefs: string[] = [];
    for (const article of d.articles.length ? d.articles : [null]) {
      let section: { id: string; key: string } | null = null;
      if (doc && article) {
        const sKey = `${doc.id}|${article}`;
        if (!sectionCache.has(sKey)) {
          const row = db.$client
            .prepare(`select id, key from sections where document_id = ? and level = 'articulo' and lower(number) = lower(?) limit 1`)
            .get(doc.id, article) as { id: string; key: string } | undefined;
          sectionCache.set(sKey, row ?? null);
        }
        section = sectionCache.get(sKey)!;
      }
      const label = article ? `${docName}, art. ${article}` : docName;
      const key = doc ? (article && !section ? `?${doc.id}|${article}` : `${doc.id}|${section?.id ?? ""}`) : `?${tKey}|${article ?? ""}`;
      const href = doc ? `/doc/${doc.id}${section ? `#${anchorFor(section.key)}` : ""}` : null;
      if (href) hrefs.push(href);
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
    // en el texto, la cita entera lleva al primer artículo que existe (o a la norma)
    spans.push({ start: d.start, end: d.end, href: hrefs[0] ?? null, title: doc ? `Ir a ${docName}` : `${docName}: no está cargada` });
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
