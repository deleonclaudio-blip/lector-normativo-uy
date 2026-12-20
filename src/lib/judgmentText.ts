/**
 * Lectura de sentencias pegadas o traídas de un enlace: datos de cabecera y renglones de PDF.
 * Funciones puras, sin dependencias de servidor: se usan también en el navegador.
 */

export interface JudgmentMeta {
  court?: string;
  judgmentNumber?: string;
  decidedAt?: string; // AAAA-MM-DD
  iue?: string;
  matter?: string;
  judges?: string;
  /** código procesal sugerido (se confirma en el formulario) */
  cpp?: "2017" | "1980";
  /** por qué se sugiere ese código */
  cppWhy?: string;
}

const MONTHS: Record<string, number> = {
  enero: 1, febrero: 2, marzo: 3, abril: 4, mayo: 5, junio: 6, julio: 7, agosto: 8,
  setiembre: 9, septiembre: 9, octubre: 10, noviembre: 11, diciembre: 12,
};

const WORDS: Record<string, number> = {
  un: 1, uno: 1, primero: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7, ocho: 8, nueve: 9,
  diez: 10, once: 11, doce: 12, trece: 13, catorce: 14, quince: 15, dieciseis: 16, diecisiete: 17,
  dieciocho: 18, diecinueve: 19, veinte: 20, veintiuno: 21, veintiun: 21, veintidos: 22, veintitres: 23,
  veinticuatro: 24, veinticinco: 25, veintiseis: 26, veintisiete: 27, veintiocho: 28, veintinueve: 29,
  treinta: 30, cuarenta: 40, cincuenta: 50, sesenta: 60, setenta: 70, ochenta: 80, noventa: 90,
  cien: 100, ciento: 100, doscientos: 200, trescientos: 300, cuatrocientos: 400, quinientos: 500,
  seiscientos: 600, setecientos: 700, ochocientos: 800, novecientos: 900,
};

const fold = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

/** «veintiséis» → 26; «dos mil veintiséis» → 2026. Null si alguna palabra no es un número. */
export function wordsToNumber(raw: string): number | null {
  const tokens = fold(raw).split(/\s+|\s+y\s+/).filter((t) => t && t !== "y");
  if (!tokens.length) return null;
  let total = 0;
  let current = 0;
  for (const t of tokens) {
    if (t === "mil") {
      total += (current || 1) * 1000;
      current = 0;
    } else if (t in WORDS) current += WORDS[t];
    else return null;
  }
  return total + current;
}

const iso = (y: number, m: number, d: number) => {
  const date = new Date(Date.UTC(y, m - 1, d));
  if (date.getUTCFullYear() !== y || date.getUTCMonth() !== m - 1 || date.getUTCDate() !== d) return null;
  return `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
};

const DAY = String.raw`(\d{1,2}|[a-záéíóúñ]+(?:\s+[a-záéíóúñ]+){0,3})`;
const YEAR = String.raw`(\d{4}|[a-záéíóúñ]+(?:\s+[a-záéíóúñ]+){0,5})`;
const MONTH = String.raw`(enero|febrero|marzo|abril|mayo|junio|julio|agosto|se(?:p)?tiembre|octubre|noviembre|diciembre)`;
const LONG_DATE = new RegExp(String.raw`${DAY}\s+de\s+${MONTH}\s+(?:de(?:l\s+año)?\s+)?${YEAR}`, "giu");

function toInt(s: string): number | null {
  return /^\d+$/.test(s) ? Number(s) : wordsToNumber(s);
}

/** Todas las fechas del texto, en orden: «26 de febrero de 2026», «veintiséis de febrero de dos mil veintiséis», «26/02/2026». */
export function findDates(text: string): { index: number; iso: string }[] {
  const out: { index: number; iso: string }[] = [];
  for (const m of text.matchAll(LONG_DATE)) {
    // el día en palabras puede arrastrar palabras previas («Montevideo, veintiséis»): probar desde la última
    const dayWords = m[1].split(/\s+/);
    let day: number | null = null;
    for (let k = Math.max(0, dayWords.length - 3); k < dayWords.length && day === null; k++) {
      day = toInt(dayWords.slice(k).join(" "));
    }
    const month = MONTHS[fold(m[2])];
    // el año en palabras puede arrastrar palabras siguientes («dos mil veintiséis VISTOS»): probar el más largo que sea número
    const yearWords = m[3].split(/\s+/);
    let year: number | null = null;
    for (let k = yearWords.length; k > 0 && !(year && year > 1800); k--) year = toInt(yearWords.slice(0, k).join(" "));
    if (day && year && year > 1800) {
      const d = iso(year, month, day);
      if (d) out.push({ index: m.index!, iso: d });
    }
  }
  for (const m of text.matchAll(/\b(\d{1,2})\/(\d{1,2})\/(\d{4})\b/g)) {
    const d = iso(Number(m[3]), Number(m[2]), Number(m[1]));
    if (d) out.push({ index: m.index!, iso: d });
  }
  return out.sort((a, b) => a.index - b.index);
}

const ORDINAL_WORDS: Record<string, number> = {
  primer: 1, primero: 1, segundo: 2, tercer: 3, tercero: 3, cuarto: 4, quinto: 5, sexto: 6, septimo: 7,
  setimo: 7, octavo: 8, noveno: 9, decimo: 10,
};

function turnOf(s: string | undefined): string {
  if (!s) return "";
  const n = /^\d+$/.test(s) ? Number(s) : ORDINAL_WORDS[fold(s)];
  return n ? ` ${n}°` : "";
}

const TURN = String.raw`(?:de\s+)?(\d{1,2}|[a-záéíóú]+)\s*[º°o]?\s*turno`;

/** Nombre largo de una sede → la abreviatura que usa la base («Tribunal de Apelaciones en lo Penal de 1º Turno» → «TAP 1°»). */
export function shortCourt(name: string): string | null {
  const s = name.replace(/\s+/g, " ");
  if (/suprema\s+corte/i.test(s)) return "SCJ";
  if (/contencioso\s+administrativo/i.test(s) && /tribunal/i.test(s)) return "TCA";
  const tap = s.match(new RegExp(String.raw`tribunal\s+de\s+apelaciones\s+en\s+lo\s+(penal|civil|del\s+trabajo|de\s+familia)\s+${TURN}`, "iu"));
  if (tap) {
    const kind = fold(tap[1]);
    const abbr = kind === "penal" ? "TAP" : kind === "civil" ? "TAC" : kind.includes("trabajo") ? "TAT" : "TAF";
    return abbr + turnOf(tap[2]);
  }
  const jlp = s.match(new RegExp(String.raw`(?:juzgado|sede)\s+letrad[oa]\s+(?:de\s+primera\s+instancia\s+)?en\s+lo\s+penal\s+(?:de\s+\S+\s+)?${TURN}`, "iu"));
  if (jlp) return "JLP" + turnOf(jlp[1]);
  const jlcc = s.match(new RegExp(String.raw`juzgado\s+letrado\s+(?:de\s+primera\s+instancia\s+)?en\s+lo\s+penal\s+de\s+crimen\s+organizado\s+${TURN}`, "iu"));
  if (jlcc) return "JLCO" + turnOf(jlcc[1]);
  return null;
}

const COURT_MENTION = new RegExp(
  String.raw`suprema\s+corte\s+de\s+justicia|tribunal\s+de\s+lo\s+contencioso\s+administrativo|tribunal\s+de\s+apelaciones\s+en\s+lo\s+[a-záéíóú ]+?\s+${TURN}|(?:juzgado|sede)\s+letrad[oa]\s+[a-záéíóú ]+?${TURN}`,
  "giu",
);

function titleCase(s: string) {
  return s.toLowerCase().replace(/(^|[\s-])(\p{L})/gu, (_, sep, c) => sep + c.toUpperCase());
}

/**
 * Datos de cabecera de una sentencia uruguaya a partir de su texto. Solo propone: cada dato
 * puede faltar o equivocarse, y el formulario los muestra para revisar antes de guardar.
 */
export function extractJudgmentMeta(text: string): JudgmentMeta {
  const meta: JudgmentMeta = {};
  const head = text.slice(0, 1500);

  // sede: quien «toma conocimiento» del asunto; si no, la primera sede de la cabecera
  const own = head.match(/(?:venid[oa]s?|llegad[oa]s?)\s+a\s+conocimiento\s+de\s+(?:la|esta|este)\s+([^,.;]{5,120})/iu);
  const ownCourt = own && shortCourt(own[1]);
  if (ownCourt) meta.court = ownCourt;
  else {
    const first = text.slice(0, 600).match(COURT_MENTION);
    const c = first && shortCourt(first[0]);
    if (c) meta.court = c;
  }

  // fecha: la que sigue a la ciudad al pie de la cabecera; si no, la primera
  const dates = findDates(head);
  const placed = dates.find((d) => /\p{Lu}\p{Ll}+\s*,\s*(?:el\s+)?$/u.test(head.slice(Math.max(0, d.index - 40), d.index)));
  const date = (placed ?? dates[0])?.iso;
  if (date) meta.decidedAt = date;

  // número: «Sentencia Nº 122», «SENTENCIA DEFINITIVA N.° 45/2025» (a veces cortado: «//tencia Nº 122»)
  const num = text.slice(0, 400).match(/tencia\s+(?:definitiva\s+|interlocutoria\s+)?n(?:[º°o]|\.\s*[º°]?|ro\.?|úmero)?\s*(\d{1,5})(?:\s*\/\s*(\d{2,4}))?/iu);
  if (num) {
    const year = num[2] ? (num[2].length === 2 ? `20${num[2]}` : num[2]) : meta.decidedAt?.slice(0, 4);
    meta.judgmentNumber = year ? `${num[1]}/${year}` : num[1];
  }

  const iue = head.match(/I\.?U\.?E\.?\s*(?:N[º°o]\.?\s*)?:?\s*(\d{1,4}\s*-\s*\d{1,7}\s*\/\s*\d{4})/u);
  if (iue) meta.iue = iue[1].replace(/\s+/g, "");

  const red = head.match(/(?:ministr[oa]|minist\.)\s+redactor(a)?\s*:?\s*(?:(?:doctor|doctora|dr|dra)\.?\s+)?([A-ZÁÉÍÓÚÑa-záéíóúñ.]+(?:[ \t]+[A-ZÁÉÍÓÚÑa-záéíóúñ.]+){0,4})/iu);
  if (red) {
    const name = red[2].replace(/\s+(?:montevideo|vistos?).*$/i, "").trim();
    if (name) meta.judges = `${red[1] ? "Redactora" : "Redactor"}: ${titleCase(name)}`;
  }

  if (/casaci[oó]n\s+penal|en\s+lo\s+penal|\bdelitos?\b|\bimputad[oa]\b|\bformalizaci[oó]n\b/iu.test(head)) meta.matter = "Penal";
  const guess = guessCpp(text, meta.iue);
  if (guess) {
    meta.cpp = guess.cpp;
    meta.cppWhy = guess.why;
  }
  return meta;
}

// ---------- qué CPP rige la causa ----------
// Rigen los dos: el de 2017 (Ley 19.293) para las causas desde ese año y el de 1980 (Decreto-Ley 15.032) para las
// abiertas antes. Pistas, ninguna concluyente sola: el año del IUE (cuándo empezó el expediente), si el texto nombra
// un código y el vocabulario propio de cada proceso. Es una sugerencia: se confirma en el formulario.

const CPP_SIGNS: Record<"2017" | "1980", Array<[RegExp, string, number]>> = {
  "1980": [
    [/Decreto[-\s]*Ley\s*(?:N[º°o.]*\s*)?15\.?032|C\.?\s?P\.?\s?P\.?\s*(?:de\s+)?(?:19)?80(?!\d)|C[óo]digo\s+del\s+Proceso\s+Penal\s+de\s+1980/iu, "cita el CPP de 1980", 3],
    [/auto\s+de\s+procesamiento|\bprocesamiento\s+(?:con|sin)\s+prisi[oó]n|\bdispuso\s+(?:el|su)\s+procesamiento/iu, "«auto de procesamiento»", 2],
    [/\bsumario\b|\bsumarial\b/iu, "«sumario»", 1],
    [/\bplenario\b/iu, "«plenario»", 1],
  ],
  "2017": [
    [/Ley\s*(?:N[º°o.]*\s*)?19\.?293|nuevo\s+(?:C[óo]digo\s+del\s+Proceso\s+Penal|C\.?\s?P\.?\s?P)|\bN\.\s?C\.\s?P\.\s?P\b|\bNCPP\b/u, "cita el CPP de 2017", 3],
    [/\bformalizaci[oó]n\b|\bformaliz(?:ó|ada|ado)\b/iu, "«formalización»", 2],
    [/proceso\s+abreviado/iu, "«proceso abreviado»", 1],
    [/control\s+de\s+(?:la\s+)?acusaci[oó]n/iu, "«control de acusación»", 1],
    [/proceso\s+simplificado|acuerdo\s+reparatorio|suspensi[oó]n\s+condicional\s+del\s+proceso/iu, "institutos del CPP de 2017", 1],
  ],
};

export function guessCpp(text: string, iue?: string): { cpp: "2017" | "1980"; why: string } | null {
  const score = { "2017": 0, "1980": 0 };
  const why: Record<"2017" | "1980", string[]> = { "2017": [], "1980": [] };
  const year = iue?.match(/\/(\d{4})$/)?.[1];
  if (year && Number(year) <= 2016) {
    score["1980"] += 2;
    why["1980"].push(`IUE de ${year}`);
  } else if (year && Number(year) >= 2018) {
    score["2017"] += 2;
    why["2017"].push(`IUE de ${year}`);
  }
  for (const code of ["1980", "2017"] as const) {
    for (const [re, label, points] of CPP_SIGNS[code]) {
      if (!re.test(text)) continue;
      score[code] += points;
      why[code].push(label);
    }
  }
  const [a, b] = score["1980"] >= score["2017"] ? (["1980", "2017"] as const) : (["2017", "1980"] as const);
  if (score[a] < 2 || score[a] - score[b] < 2) return null; // sin pistas o contradictorias: que lo indique el usuario
  return { cpp: a, why: why[a].join(", ") };
}

const PARA_START = /^(?:[IVXL]+\s*[).-]|\d{1,3}\s*(?:[).]|[º°]\s*[).-]?|\.-)|[a-z]\)\s|[-–•]\s|(?:vistos?|resultando|considerando|atento|fallo|falla|se\s+resuelve|por\s+estos\s+fundamentos)\b)/iu;
// en mayúsculas o con dos puntos: «atento a lo dispuesto» en minúscula puede seguir una oración
const SECTION = /^(?:(?:VISTOS?|RESULTANDOS?|CONSIDERANDOS?|ATENTO|FALLO|FALLA)\b|(?:Vistos?|Resultandos?|Considerandos?|Atento|Fallo|Falla)\s*:)/u;
const HEADING = /^[\p{Lu}\s.,:/–-]{3,60}:?$/u;

/**
 * Une los renglones de un texto copiado de un PDF (cortados al ancho de la página) en párrafos.
 * Si el texto no parece cortado así (p. ej., viene de una página web), lo deja como está.
 */
export function reflowPdfLines(text: string, opts: { force?: boolean } = {}): { text: string; joined: number } {
  const lines = text.replace(/\r\n?/g, "\n").split("\n").map((l) => l.replace(/[ \t ]+/g, " ").trim());
  const lens = lines.filter(Boolean).map((l) => l.length).sort((a, b) => a - b);
  if (lens.length < 6) return { text, joined: 0 };
  const width = lens[Math.floor(lens.length * 0.9)];
  const full = lens.filter((n) => n >= width * 0.7).length / lens.length;
  if (!opts.force && (width > 120 || full < 0.5)) return { text, joined: 0 };

  const out: string[] = [];
  let joined = 0;
  let cur = "";
  const flush = () => {
    if (cur) out.push(cur);
    cur = "";
  };
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (!line) {
      flush();
      continue;
    }
    if (cur && SECTION.test(line)) flush();
    else if (cur && (PARA_START.test(line) || HEADING.test(line)) && /[.:;”"»)]$/.test(cur)) flush();
    // renglón corto en mayúsculas (nombre, título): va solo; los renglones llenos en mayúsculas (el fallo) se unen
    if (cur && HEADING.test(cur) && cur.length < width * 0.8) flush();
    if (!cur) cur = line;
    else if (/\p{Ll}-$/u.test(cur) && /^\p{Ll}/u.test(line)) {
      cur = cur.slice(0, -1) + line;
      joined++;
    } else {
      cur += " " + line;
      joined++;
    }
    // renglón corto con cierre de oración: fin de párrafo
    if (line.length < width * 0.8 && /[.:;!?”"»)]$/.test(line)) flush();
  }
  flush();
  return { text: out.join("\n"), joined };
}

/** Qué dice que es la página de un enlace: mantenimiento de la BJN, sin texto, etc. */
export function looksLikeMaintenance(text: string): boolean {
  return /se\s+est[aá]\s+trabajando\s+en\s+una\s+nueva\s+base\s+de\s+jurisprudencia/iu.test(text);
}

/**
 * Fecha del encabezado del fallo («Montevideo, 10 de setiembre de 2025») si no coincide con la registrada.
 * La BJN a veces informa otra fecha (de firma, de registro o de publicación): se avisa, no se corrige sola.
 */
/** La fecha del encabezado con el pedazo de texto donde aparece, y si viene después de la ciudad («Montevideo, …»). */
export function headerDate(text: string): { iso: string; placed: boolean; context: string } | null {
  const head = text.slice(0, 1500);
  const dates = findDates(head);
  const placed = dates.find((d) => /\p{Lu}\p{Ll}+\s*,\s*(?:el\s+)?$/u.test(head.slice(Math.max(0, d.index - 40), d.index)));
  const d = placed ?? dates[0];
  if (!d) return null;
  const from = Math.max(0, d.index - 60);
  const context = head.slice(from, d.index + 70).replace(/\s+/g, " ").trim();
  return { iso: d.iso, placed: Boolean(placed), context: (from > 0 ? "…" : "") + context + "…" };
}

/** «Sentencia interlocutoria Nº 12», «SENTENCIA DEFINITIVA N.° 45/2025»: el tipo, si la cabecera lo dice. */
export function judgmentTypeFromText(text: string): "definitiva" | "interlocutoria" | null {
  // «Para sentencia definitiva/interlocutoria» en los VISTOS es lo más fiable; si no está, un título al
  // principio de un renglón de la cabecera. No sirve cualquier mención: «contra la sentencia
  // interlocutoria Nº …» habla de la resolución apelada, no de esta.
  const m =
    text.slice(0, 1500).match(/para\s+sentencia\s+(definitiva|interlocutoria)/iu) ??
    text.slice(0, 300).match(/^[ \t]*(?:sentencia\s+)?(definitiva|interlocutoria)\s+n(?:[º°o]|\.\s*[º°]?|ro\.?|úmero)/imu) ??
    text.slice(0, 300).match(/^[ \t]*sentencia\s+(definitiva|interlocutoria)\b/imu);
  const t = m?.[1]?.toLowerCase();
  return t === "definitiva" || t === "interlocutoria" ? t : null;
}

export function headerDateMismatch(text: string | null | undefined, decidedAt: string | null | undefined): string | null {
  if (!text || !decidedAt) return null;
  const head = extractJudgmentMeta(text).decidedAt;
  return head && head !== decidedAt ? head : null;
}
