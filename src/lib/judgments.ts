import { and, desc, eq, or, sql } from "drizzle-orm";
import { formatCivilDate } from "@/lib/format";
import type { DB } from "@/db/client";
import { documents, judgments, links, notes, sections } from "@/db/schema";
import { enmascararCedulas } from "@/lib/cedulas";
import { courtKey, pliegue } from "@/lib/courts";
import { canonicalCourt } from "@/lib/courtMerge";
import { citesSql, indexJudgmentCitations, type CiteTarget } from "@/lib/judgmentCitations";
import { headerDate } from "@/lib/judgmentText";
import { detectarTipo, judgmentNumberKey, judgmentType, year4, type JudgmentType } from "@/lib/judgmentType";

/** Fecha del encabezado, para guardar junto a la sentencia ("" si el texto no trae fecha). */
export function headerColumns(text: string): { headerDate: string; headerPlaced: boolean } {
  const h = headerDate(text);
  return { headerDate: h?.iso ?? "", headerPlaced: Boolean(h?.placed) };
}

export interface JudgmentInput {
  documentId?: string; // para editar
  court: string;
  judgmentNumber: string;
  decidedAt: string; // AAAA-MM-DD
  matter?: string;
  iue?: string;
  judges?: string;
  /** código procesal de la causa: "2017", "1980" o vacío (sin indicar) */
  cpp?: string;
  sourceUrl?: string;
  text: string;
  /** "definitiva", "interlocutoria" o vacío: el de la BJN o el elegido a mano. Si falta en una sentencia nueva, se detecta */
  judgmentType?: string;
  /** el tipo lo propuso el formulario desde el texto: se guarda marcado como detectado */
  judgmentTypeAuto?: boolean;
  summary?: string;
}

const clean = (s: string | undefined) => s?.replace(/\s+/g, " ").trim() || null;

/** Una línea por párrafo; se respetan los párrafos pegados desde la BJN o un PDF. */
export function judgmentParagraphs(raw: string): string {
  return raw
    .replace(/\r\n?/g, "\n")
    .split(/\n/)
    .map((l) => l.replace(/[ \t]+/g, " ").trim())
    .filter(Boolean)
    .join("\n\n");
}

export function validateJudgment(input: JudgmentInput): string | null {
  if (!clean(input.court)) return "Indicá el tribunal o juzgado.";
  if (!clean(input.judgmentNumber)) return "Indicá el número de sentencia.";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.decidedAt ?? "")) return "La fecha debe tener el formato AAAA-MM-DD.";
  const [y, m, d] = input.decidedAt.split("-").map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  if (date.getUTCMonth() !== m - 1 || date.getUTCDate() !== d) return "La fecha no existe.";
  if (!judgmentParagraphs(input.text ?? "")) return "Pegá el texto de la sentencia.";
  if (input.cpp && input.cpp !== "2017" && input.cpp !== "1980") return "El código procesal debe ser el de 2017 o el de 1980.";
  if (input.sourceUrl && !/^https?:\/\//.test(input.sourceUrl.trim())) return "El enlace debe empezar con http:// o https://.";
  return null;
}

// ---------- la misma sentencia escrita de otra forma ----------

/**
 * La misma sentencia ya guardada: mismo tribunal, número y año, salvo que se sepa que una es definitiva y la otra
 * interlocutoria. La BJN numera aparte las de «i»: «i299/2013» y «299/2013» de fechas distintas son dos sentencias.
 */
function findDuplicate(db: Pick<DB, "select">, j: { court: string; num: string; decidedAt: string; text: string }, except?: string) {
  const { key, digits, type: marked } = judgmentNumberKey(j.num, j.decidedAt);
  const court = courtKey(j.court);
  const type = judgmentType(j.num, j.decidedAt, j.text);
  const rows = db
    .select({ id: judgments.documentId, court: judgments.court, num: judgments.judgmentNumber, decidedAt: judgments.decidedAt })
    .from(judgments)
    .where(sql`replace(${judgments.judgmentNumber}, '.', '') like ${`%${digits}%`}`) // descarte rápido; decide la clave
    .all();
  for (const r of rows) {
    if (r.id === except || !r.num || !r.decidedAt) continue;
    const k = judgmentNumberKey(r.num, r.decidedAt);
    if (k.key !== key || courtKey(r.court) !== court) continue;
    if (k.type !== marked && r.decidedAt !== j.decidedAt) continue;
    const text = db.select({ text: sections.text }).from(sections).where(and(eq(sections.documentId, r.id), eq(sections.key, "sentencia"))).get()?.text;
    const other = judgmentType(r.num, r.decidedAt, text ?? "");
    if (type && other && type !== other) continue;
    return { id: r.id, court: r.court, label: key.replace("|", "/"), hint: !(type && other) && !marked && !k.type };
  }
  return null;
}

/** Manda el tipo que viene (BJN o elegido a mano). Si no viene, se detecta; al editar, el ya guardado no cambia solo. */
function tipoColumns(db: DB, input: JudgmentInput, num: string): { judgmentType: JudgmentType | null; judgmentTypeAuto: boolean | null } {
  const given = input.judgmentType === "definitiva" || input.judgmentType === "interlocutoria" ? input.judgmentType : null;
  if (input.documentId && !input.judgmentTypeAuto) {
    const old = db.select({ judgmentType: judgments.judgmentType, judgmentTypeAuto: judgments.judgmentTypeAuto }).from(judgments).where(eq(judgments.documentId, input.documentId)).get();
    if (old && old.judgmentType === given) return old;
    return { judgmentType: given, judgmentTypeAuto: false };
  }
  if (given && !input.judgmentTypeAuto) return { judgmentType: given, judgmentTypeAuto: false };
  const found = detectarTipo(num, input.decidedAt, input.text);
  return { judgmentType: found, judgmentTypeAuto: found !== null };
}

/** Crea o edita una sentencia. Devuelve el id del documento. */
export function saveJudgment(db: DB, input: JudgmentInput, now = new Date()): string {
  const error = validateJudgment(input);
  if (error) throw new Error(error);
  // la sede con el nombre que ya tiene en la base («TAP 2°» → «Tribunal Apelaciones Penal 2º Tº»), para no abrir otra variante
  const court = canonicalCourt(db, clean(input.court)!, input.documentId);
  const num = clean(input.judgmentNumber)!;
  const year = Number(input.decidedAt.slice(0, 4));
  const sourceUrl = clean(input.sourceUrl);
  const docValues = {
    kind: "sentencia" as const,
    number: `${court} ${num}`, // el número solo se repite entre tribunales distintos
    year,
    title: `Sentencia N° ${num} – ${court}`,
    shortTitle: `${court} ${num}`,
    source: sourceUrl?.includes("poderjudicial.gub.uy") ? ("bjn" as const) : ("manual" as const),
    sourceUrl,
    sourceLegend: null,
    promulgatedAt: input.decidedAt, // fecha de la sentencia: se filtra y ordena igual que las normas
    publishedAt: null,
    fetchedAt: now,
  };
  const judgmentValues = {
    court,
    judgmentNumber: num,
    decidedAt: input.decidedAt,
    matter: clean(input.matter),
    iue: clean(input.iue),
    judges: clean(input.judges),
    cpp: input.cpp === "2017" || input.cpp === "1980" ? (input.cpp as "2017" | "1980") : null,
    ...tipoColumns(db, input, num),
    summary: input.summary?.trim() ? enmascararCedulas(judgmentParagraphs(input.summary)).texto : null,
    ...headerColumns(input.text),
  };
  const text = enmascararCedulas(judgmentParagraphs(input.text)).texto; // única puerta de entrada: carga manual e importación

  const savedId = db.transaction((tx) => {
    const rejectDuplicate = (except?: string) => {
      const dup = findDuplicate(tx, { court, num, decidedAt: input.decidedAt, text }, except);
      if (!dup) return;
      if (except) {
        // si ya coincidían antes de esta edición, se puede seguir corrigiendo el resto de la ficha
        const old = tx
          .select({ court: judgments.court, num: judgments.judgmentNumber, decidedAt: judgments.decidedAt, text: sections.text })
          .from(judgments)
          .innerJoin(sections, and(eq(sections.documentId, judgments.documentId), eq(sections.key, "sentencia")))
          .where(eq(judgments.documentId, except))
          .get();
        if (old?.num && old.decidedAt && findDuplicate(tx, { court: old.court, num: old.num, decidedAt: old.decidedAt, text: old.text ?? "" }, except)?.id === dup.id) return;
      }
      const hint = !dup.hint ? "" : " Si una es definitiva y la otra interlocutoria, poné una «i» delante del número de la interlocutoria (i87/2023) y guardá de nuevo.";
      throw new Error(`${except ? "Ya hay otra ficha de" : "Ya cargaste"} la sentencia N° ${dup.label} de ${dup.court}.${hint}`);
    };
    if (input.documentId) {
      const exists = tx.select({ id: documents.id }).from(documents).where(and(eq(documents.id, input.documentId), eq(documents.kind, "sentencia"))).get();
      if (!exists) throw new Error("La sentencia ya no existe.");
      rejectDuplicate(input.documentId);
      tx.update(documents).set(docValues).where(eq(documents.id, input.documentId)).run();
      tx.update(judgments).set(judgmentValues).where(eq(judgments.documentId, input.documentId)).run();
      tx.update(sections).set({ text }).where(and(eq(sections.documentId, input.documentId), eq(sections.key, "sentencia"))).run();
      return input.documentId;
    }
    // la misma sentencia puede venir con la sede larga (BJN) o abreviada (enlace o carga a mano): se compara por su clave
    rejectDuplicate();
    const { id } = tx.insert(documents).values(docValues).returning({ id: documents.id }).get();
    tx.insert(judgments).values({ documentId: id, ...judgmentValues }).run();
    tx.insert(sections)
      .values({ documentId: id, level: "disposicion", key: "sentencia", number: null, heading: null, text, position: 0 })
      .run();
    return id;
  });
  // citas del texto, para ver desde cada artículo qué sentencias lo citan
  indexJudgmentCitations(db, savedId);
  return savedId;
}

/** Borra una sentencia y sus vínculos. Se niega si tiene notas: son trabajo propio. */
export function deleteJudgment(db: DB, documentId: string) {
  db.transaction((tx) => {
    const n = tx.select({ n: sql<number>`count(*)` }).from(notes).where(eq(notes.documentId, documentId)).get()!.n;
    if (n) throw new Error(`La sentencia tiene ${n} ${n === 1 ? "nota" : "notas"}: borralas primero.`);
    tx.delete(links).where(or(eq(links.fromDocumentId, documentId), eq(links.toDocumentId, documentId))).run();
    tx.delete(documents).where(and(eq(documents.id, documentId), eq(documents.kind, "sentencia"))).run();
  });
}

export function getJudgment(db: DB, documentId: string) {
  return db.select().from(judgments).where(eq(judgments.documentId, documentId)).get() ?? null;
}

export function listCourts(db: DB): string[] {
  return (db.$client.prepare("SELECT DISTINCT court FROM judgments ORDER BY court").all() as { court: string }[]).map((r) => r.court);
}

export function listJudgments(db: DB) {
  return db
    .select({
      documentId: documents.id,
      title: documents.title,
      shortTitle: documents.shortTitle,
      court: judgments.court,
      judgmentNumber: judgments.judgmentNumber,
      decidedAt: judgments.decidedAt,
      matter: judgments.matter,
      iue: judgments.iue,
    })
    .from(judgments)
    .innerJoin(documents, eq(judgments.documentId, documents.id))
    .orderBy(desc(judgments.decidedAt))
    .all();
}

// ---------- listado con filtros (en producción hay miles: nunca se manda la lista entera) ----------

export const JUDGMENTS_PAGE_SIZE = 50;

export interface JudgmentFilter {
  court?: string;
  year?: string;
  /** IUE, número, materia o tribunal */
  q?: string;
  page?: number;
  /** años mínimo y máximo (AAAA) */
  fromYear?: string;
  toYear?: string;
  /** solo las que tienen una fecha registrada distinta de la del encabezado del texto */
  dateCheck?: boolean;
  /** "definitiva" o "interlocutoria" */
  type?: string;
  /** voz temática (o parte de ella) del resumen de la BJN, p. ej. «prisión preventiva» */
  topic?: string;
  /** solo las que citan ese artículo (cita detectada en el texto) */
  cites?: Pick<CiteTarget, "keys" | "article">;
}

const likeTerm = (q: string) => `%${q.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;

// ---------- qué escribió quien busca una sentencia ----------

export interface JudgmentQuery {
  /** «1234/2023» (o «1234/23»): número de sentencia con año, o el final de una IUE */
  numbers: { num: string; year: string }[];
  /** número suelto: de sentencia (con o sin año), parte de la IUE o un año */
  bare: string[];
  /** IUE completa, normalizada: «88-22-2017» */
  iues: string[];
  /** comienzo de una IUE: «88-22» */
  iueParts: string[];
  /** clave de sede («scj», «tap 2», «tap») */
  courts: { key: string; exact: boolean }[];
  /** palabras: materia, sede, redactor o texto de la sentencia */
  words: string[];
}

const NOISE = new Set(["sentencia", "sentencias", "sent", "n", "no", "nro", "num", "numero", "iue", "ficha", "expediente", "exp", "de", "del", "la", "el", "en", "y", "lo", "justicia"]);
const COURT_ABBR = new Set(["scj", "tap", "tac", "tat", "taf", "tca", "jlp", "jlco"]);

export function parseJudgmentQuery(input: string): JudgmentQuery {
  const q: JudgmentQuery = { numbers: [], bare: [], iues: [], iueParts: [], courts: [], words: [] };
  const text = pliegue(input.slice(0, 100))
    .replace(/\bn\s*[°º.]\s*/g, " ") // «N° 87», «nº87», «n. 87»
    .replace(/\s*([-/])\s*/g, "$1") // «88 - 22 / 2017» → «88-22/2017»
    .replace(/[°º]/g, "");
  const tokens = text.split(/[\s,;:()«»"']+/).filter(Boolean);
  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i].replace(/^[.]+|[.]+$/g, "");
    if (!t || NOISE.has(t)) continue;
    let m: RegExpMatchArray | null;
    if ((m = t.match(/^(\d{1,6})-(\d{1,7})[-/](\d{2}|\d{4})$/))) {
      q.iues.push(`${Number(m[1])}-${Number(m[2])}-${year4(m[3])}`);
    } else if ((m = t.match(/^(\d{1,6})-(\d{1,7})$/))) {
      q.iueParts.push(`${Number(m[1])}-${Number(m[2])}`);
    } else if ((m = t.match(/^(\d{1,7})\/(\d{2}|\d{4})$/))) {
      q.numbers.push({ num: String(Number(m[1])), year: year4(m[2]) });
    } else if (/^\d{1,7}$/.test(t)) {
      q.bare.push(String(Number(t)));
    } else if (t === "suprema" && tokens[i + 1] === "corte") {
      q.courts.push({ key: "scj", exact: true });
      i++;
    } else if (COURT_ABBR.has(t)) {
      const next = tokens[i + 1]?.match(/^(\d{1,2})(?:er|do|ro|to|vo|no)?$/);
      if (t === "scj") q.courts.push({ key: "scj", exact: true });
      else if (next) {
        q.courts.push({ key: `${t} ${Number(next[1])}`, exact: true });
        i++;
      } else q.courts.push({ key: t, exact: false });
    } else if (t.length >= 2) {
      q.words.push(t.replace(/[^\p{L}\p{N}]+/gu, " ").trim());
    }
  }
  q.words = q.words.filter(Boolean).slice(0, 6);
  return q;
}

/** Sentencias cuyo texto tiene la palabra (o algo que empieza con ella). */
const inText = (w: string) =>
  sql`${judgments.documentId} in (select s.document_id from sections_fts join sections s on s.rowid = sections_fts.rowid where sections_fts match ${`"${w}"*`} and s.key = 'sentencia')`;

/** Condiciones SQL para lo que se escribió (número, IUE, sede, palabras); vacío si no hay nada reconocible. */
export function judgmentQuerySql(input: string) {
  const q = parseJudgmentQuery(input);
  const parts = [];
  const iueNorm = sql`replace(replace(coalesce(${judgments.iue}, ''), ' ', ''), '/', '-')`;
  const year = sql`substr(${judgments.decidedAt}, 1, 4)`;
  for (const { num, year: y } of q.numbers) {
    parts.push(
      sql`(${judgments.judgmentNumber} = ${`${num}/${y}`} or (${judgments.judgmentNumber} = ${num} and ${year} = ${y}) or ${iueNorm} like ${`%-${num}-${y}`})`,
    );
  }
  for (const n of q.bare) {
    parts.push(
      sql`(${judgments.judgmentNumber} = ${n} or ${judgments.judgmentNumber} like ${`${n}/%`} or ${iueNorm} like ${`%${n}%`}${/^(19|20)\d\d$/.test(n) ? sql` or ${year} = ${n}` : sql``})`,
    );
  }
  for (const iue of q.iues) parts.push(sql`${iueNorm} = ${iue}`);
  for (const p of q.iueParts) parts.push(sql`${iueNorm} like ${`${p}-%`}`);
  for (const c of q.courts) parts.push(c.exact ? sql`clave_sede(${judgments.court}) = ${c.key}` : sql`clave_sede(${judgments.court}) like ${`${c.key}%`}`);
  for (const w of q.words) {
    const meta = sql`pliegue(coalesce(${judgments.matter}, '') || ' ' || ${judgments.court} || ' ' || coalesce(${judgments.judges}, '') || ' ' || coalesce(${judgments.iue}, '') || ' ' || coalesce(${judgments.summary}, ''))`;
    parts.push(sql`(${meta} like ${likeTerm(w)} escape '\\' or ${inText(w)})`);
  }
  return parts;
}

function filterSql(f: JudgmentFilter) {
  const parts = [];
  if (f.court) parts.push(sql`${judgments.court} = ${f.court}`);
  if (f.year && /^\d{4}$/.test(f.year)) parts.push(sql`substr(${judgments.decidedAt}, 1, 4) = ${f.year}`);
  if (f.fromYear && /^\d{4}$/.test(f.fromYear)) parts.push(sql`substr(${judgments.decidedAt}, 1, 4) >= ${f.fromYear}`);
  if (f.toYear && /^\d{4}$/.test(f.toYear)) parts.push(sql`substr(${judgments.decidedAt}, 1, 4) <= ${f.toYear}`);
  if (f.dateCheck)
    parts.push(sql`${judgments.headerDate} <> '' and ${judgments.headerDate} <> ${judgments.decidedAt}`);
  if (f.type === "definitiva" || f.type === "interlocutoria") parts.push(sql`${judgments.judgmentType} = ${f.type}`);
  const topic = f.topic?.replace(/\s+/g, " ").trim().slice(0, 150);
  if (topic) parts.push(sql`pliegue(coalesce(${judgments.summary}, '')) like ${likeTerm(pliegue(topic))} escape '\\'`);
  if (f.cites?.keys.length) parts.push(citesSql(f.cites));
  const q = f.q?.trim().slice(0, 100);
  if (q) {
    const qp = judgmentQuerySql(q);
    // nada reconocible (solo «sentencia», signos…): ninguna coincide, en vez de mostrarlas todas
    parts.push(...(qp.length ? qp : [sql`0`]));
  }
  return parts.length ? sql.join(parts, sql` and `) : undefined;
}

export function searchJudgments(db: DB, f: JudgmentFilter) {
  const where = filterSql(f);
  const total = db.select({ n: sql<number>`count(*)` }).from(judgments).where(where).get()!.n;
  const pages = Math.max(1, Math.ceil(total / JUDGMENTS_PAGE_SIZE));
  const page = Math.min(Math.max(1, Math.floor(f.page ?? 1)), pages);
  const rows = db
    .select({
      documentId: documents.id,
      court: judgments.court,
      judgmentNumber: judgments.judgmentNumber,
      judgmentType: judgments.judgmentType,
      judgmentTypeAuto: judgments.judgmentTypeAuto,
      decidedAt: judgments.decidedAt,
      matter: judgments.matter,
      iue: judgments.iue,
    })
    .from(judgments)
    .innerJoin(documents, eq(judgments.documentId, documents.id))
    .where(where)
    .orderBy(desc(judgments.decidedAt), desc(documents.id))
    .limit(JUDGMENTS_PAGE_SIZE)
    .offset((page - 1) * JUDGMENTS_PAGE_SIZE)
    .all();
  return { rows, total, page, pages };
}

/** Tribunales y años con su cantidad, para los filtros. */
export function judgmentFacets(db: DB) {
  const c = db.$client;
  return {
    courts: c.prepare("SELECT court, count(*) AS n FROM judgments GROUP BY court ORDER BY n DESC, court").all() as { court: string; n: number }[],
    years: c
      .prepare("SELECT substr(decided_at, 1, 4) AS year, count(*) AS n FROM judgments WHERE decided_at IS NOT NULL GROUP BY year ORDER BY year DESC")
      .all() as { year: string; n: number }[],
  };
}

export interface JudgmentSuggestion {
  documentId: string;
  title: string;
  label: string;
}

export const judgmentLabel = (j: { shortTitle: string | null; decidedAt: string | null; iue: string | null }) =>
  [j.shortTitle, j.decidedAt ? formatCivilDate(j.decidedAt) : null, j.iue ? `IUE ${j.iue}` : null].filter(Boolean).join(" · ");

/** Hasta `limit` sentencias que coinciden con lo escrito (para autocompletar). */
export function suggestJudgments(db: DB, q: string, opts: { exclude?: string; until?: string | null; limit?: number } = {}): JudgmentSuggestion[] {
  const text = q.replace(/^sentencia:\s*/i, "").trim().slice(0, 100);
  if (text.length < 2) return [];
  const parts = judgmentQuerySql(text);
  if (!parts.length) return [];
  if (opts.exclude) parts.push(sql`${documents.id} <> ${opts.exclude}`);
  if (opts.until) parts.push(sql`(${judgments.decidedAt} is null or ${judgments.decidedAt} <= ${opts.until})`);
  return db
    .select({ documentId: documents.id, title: documents.title, shortTitle: documents.shortTitle, decidedAt: judgments.decidedAt, iue: judgments.iue })
    .from(judgments)
    .innerJoin(documents, eq(judgments.documentId, documents.id))
    .where(sql.join(parts, sql` and `))
    .orderBy(desc(judgments.decidedAt))
    .limit(Math.min(opts.limit ?? 20, 50))
    .all()
    .map((j) => ({ documentId: j.documentId, title: j.title, label: judgmentLabel(j) }));
}

/** Fragmento del texto de cada sentencia donde aparecen las palabras buscadas (marcadas como en Buscar). */
export function judgmentSnippets(db: DB, ids: string[], input: string, start: string, end: string): Map<string, string> {
  const words = parseJudgmentQuery(input).words;
  const out = new Map<string, string>();
  if (!ids.length || !words.length) return out;
  // cualquiera de las palabras: las que coincidieron solo en sede, redactor o materia no impiden mostrar las demás
  const fts = words.map((w) => `"${w}"*`).join(" OR ");
  const rows = db.$client
    .prepare(
      `select s.document_id as id, snippet(sections_fts, 1, ?, ?, '…', 24) as snip
       from sections_fts join sections s on s.rowid = sections_fts.rowid
       where sections_fts match ? and s.key = 'sentencia' and s.document_id in (${ids.map(() => "?").join(",")})`,
    )
    .all(start, end, fts, ...ids) as { id: string; snip: string }[];
  for (const r of rows) if (r.snip) out.set(r.id, r.snip);
  return out;
}

/** Ids de todas las sentencias que pasan el filtro (sin paginar). */
export function judgmentIds(db: DB, f: JudgmentFilter): Set<string> {
  const where = filterSql(f);
  return new Set(db.select({ id: judgments.documentId }).from(judgments).where(where).all().map((r) => r.id));
}
