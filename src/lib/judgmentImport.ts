import { extractJudgmentMeta, guessCpp, findDates, looksLikeMaintenance, reflowPdfLines, type JudgmentMeta } from "@/lib/judgmentText";
import { MAX_PDF_BYTES, pdfToText, type PdfText } from "@/lib/pdfText";

/**
 * Importar una sentencia desde un enlace del Poder Judicial, de a una y a pedido del usuario.
 * - Sentencias de casación (www.poderjudicial.gub.uy/sentencias-de-casacion/…): página con la carátula y el PDF.
 * - Base de Jurisprudencia Nacional (bjn.poderjudicial.gub.uy): hoy en mantenimiento; si vuelve con la
 *   ficha en HTML, se toma el texto visible y se buscan los mismos datos.
 * Nunca guarda: devuelve datos para completar el formulario, que el usuario revisa.
 */

export interface ImportResult {
  ok: boolean;
  error?: string;
  values?: JudgmentMeta & { sourceUrl: string; text?: string };
  pdfUrl?: string;
  notice?: string;
  /** solo si del PDF no se leyeron todas las páginas: el texto está incompleto */
  partial?: { read: number; total: number };
}

export type Fetcher = (
  url: string,
) => Promise<{ url: string; status: number; contentType: string; body: string; bytes?: Uint8Array }>;

const ALLOWED_HOSTS = new Set(["www.poderjudicial.gub.uy", "poderjudicial.gub.uy", "bjn.poderjudicial.gub.uy"]);
const MAX_BYTES = 5 * 1024 * 1024;

class TooLarge extends Error {}

export const defaultFetcher: Fetcher = async (url) => {
  const res = await fetch(url, {
    redirect: "follow",
    signal: AbortSignal.timeout(20_000),
    headers: { "user-agent": "lector-normativo (uso personal)", accept: "text/html,application/pdf;q=0.9,*/*;q=0.5" },
  });
  const type = res.headers.get("content-type") ?? "";
  const isPdf = type.includes("pdf");
  const len = Number(res.headers.get("content-length") ?? 0);
  if (len > (isPdf ? MAX_PDF_BYTES : MAX_BYTES)) throw new TooLarge();
  if (isPdf) {
    const bytes = new Uint8Array(await res.arrayBuffer());
    if (bytes.byteLength > MAX_PDF_BYTES) throw new TooLarge();
    return { url: res.url || url, status: res.status, contentType: type, body: "", bytes };
  }
  const body = (await res.text()).slice(0, MAX_BYTES);
  return { url: res.url || url, status: res.status, contentType: type, body };
};

export function decodeEntities(s: string): string {
  const named: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", laquo: "«", raquo: "»", ordm: "º", deg: "°" };
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (all, code: string) => {
    if (code[0] === "#") {
      const n = code[1].toLowerCase() === "x" ? parseInt(code.slice(2), 16) : parseInt(code.slice(1), 10);
      // fuera de Unicode, nulo o mitad de un par: no es un carácter; queda como vino en vez de cortar la importación
      return n > 0 && n <= 0x10ffff && !(n >= 0xd800 && n <= 0xdfff) ? String.fromCodePoint(n) : all;
    }
    return named[code.toLowerCase()] ?? all;
  });
}

/** Texto visible de una página: sin scripts ni estilos, con un salto por bloque. */
export function htmlToText(html: string): string {
  return decodeEntities(
    html
      .replace(/<(script|style|noscript|template)\b[\s\S]*?<\/\1>/gi, "")
      .replace(/<!--[\s\S]*?-->/g, "")
      .replace(/<br\s*\/?>/gi, "\n")
      .replace(/<\/(p|div|li|tr|h[1-6]|td|th|section|article|table)>/gi, "\n")
      .replace(/<[^>]+>/g, ""),
  )
    .split("\n")
    .map((l) => l.replace(/[ \t ]+/g, " ").trim())
    .filter(Boolean)
    .join("\n");
}

/** Página de una sentencia de casación: carátula (título), fecha del rótulo, IUE y enlace al PDF. */
export function parseCasacionPage(html: string, pageUrl: string) {
  const rawTitle = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] ?? "";
  const title = decodeEntities(rawTitle).replace(/\s*\|\s*Poder Judicial\s*$/i, "").replace(/\s+/g, " ").trim();
  const pdfHref = [...html.matchAll(/href\s*=\s*"([^"]+\.pdf)"/gi)].map((m) => m[1])[0];
  const href = pdfHref && decodeEntities(pdfHref);
  const pdfUrl = href && URL.canParse(href, pageUrl) ? new URL(href, pageUrl).toString() : undefined;
  // en la carátula puede haber más de un IUE («Test. IUE …»): el del expediente va al final
  const iues = [...title.matchAll(/IUE\s*:?\s*(\d{1,4}\s*-\s*\d{1,7}\s*\/\s*\d{4})/gi)].map((m) => m[1].replace(/\s+/g, ""));
  const labelDate = findDates(title.slice(0, 12))[0]?.iso;
  return { title, pdfUrl, iue: iues.at(-1), labelDate };
}

function checkUrl(raw: string): URL | string {
  let url: URL;
  try {
    url = new URL(raw.trim());
  } catch {
    return "Pegá un enlace completo, que empiece con https://.";
  }
  if (!/^https?:$/.test(url.protocol)) return "El enlace debe empezar con http:// o https://.";
  if (!ALLOWED_HOSTS.has(url.hostname)) {
    return "Por ahora solo importo enlaces del Poder Judicial (sentencias de casación o la Base de Jurisprudencia Nacional). Para otras fuentes, pegá el texto abajo.";
  }
  return url;
}

const PASTE_HINT = "Si preferís, abrí el PDF, copiá el texto, pegalo en «Texto» y tocá «Completar desde el texto».";

type Values = NonNullable<ImportResult["values"]>;

const paginas = (n: number) => `${n} ${n === 1 ? "página" : "páginas"}`;

/** Texto y datos de una sentencia en PDF. Los datos del texto mandan sobre los de la página. */
export async function judgmentFromPdf(bytes: Uint8Array, sourceUrl: string, base: Partial<Values> = {}): Promise<ImportResult> {
  let raw: PdfText;
  try {
    raw = await pdfToText(bytes);
  } catch (err) {
    return { ok: false, error: err instanceof Error && /PDF/.test(err.message) ? err.message : "No pude leer el PDF: puede estar dañado o protegido." };
  }
  const partial = raw.read < raw.total ? { read: raw.read, total: raw.total } : undefined;
  if (raw.text.replace(/\s/g, "").length < 200) {
    return {
      ok: true,
      values: { ...base, sourceUrl },
      partial,
      pdfUrl: sourceUrl || undefined,
      notice: `${partial ? `Leí ${raw.read} de las ${raw.total} páginas del PDF y no tienen` : "El PDF no tiene"} texto seleccionable (parece una imagen escaneada): hay que copiarlo o transcribirlo a mano.`,
    };
  }
  const { text } = reflowPdfLines(raw.text, { force: true });
  const meta = extractJudgmentMeta(text);
  const values: Values = { ...base, sourceUrl, text };
  for (const [k, v] of Object.entries(meta) as [keyof JudgmentMeta, string][]) if (v) (values as unknown as Record<string, unknown>)[k] = v;
  // la sugerencia del código procesal, con el IUE final (la página de casación lo trae aunque el PDF no)
  const guess = guessCpp(text, values.iue);
  delete values.cpp;
  delete values.cppWhy;
  if (guess) Object.assign(values, { cpp: guess.cpp, cppWhy: guess.why });
  return {
    ok: true,
    values,
    pdfUrl: sourceUrl || undefined,
    partial,
    notice: `${partial ? `Leí ${raw.read} de las ${raw.total} páginas del PDF: el texto está incompleto.` : `Leí el PDF (${paginas(raw.total)}).`}${raw.empty ? ` Sin texto seleccionable (en blanco o escaneadas): ${paginas(raw.empty)}.` : ""} Revisá los datos y el principio y el final del texto (encabezados o números de página) antes de guardar.`,
  };
}

export async function importJudgmentFromUrl(raw: string, fetcher: Fetcher = defaultFetcher): Promise<ImportResult> {
  const url = checkUrl(raw);
  if (typeof url === "string") return { ok: false, error: url };

  const get = async (target: string) => {
    let page: Awaited<ReturnType<Fetcher>>;
    try {
      page = await fetcher(target);
    } catch (err) {
      return err instanceof TooLarge
        ? "El archivo es demasiado grande para importarlo."
        : "No pude abrir el enlace: revisá tu conexión o probá más tarde.";
    }
    let finalHost: string;
    try {
      finalHost = new URL(page.url).hostname;
    } catch {
      finalHost = new URL(target).hostname;
    }
    if (!ALLOWED_HOSTS.has(finalHost)) return "El enlace redirige fuera del Poder Judicial: no lo importo.";
    if (page.status === 404) return "Esa página no existe (error 404).";
    if (page.status >= 400) return `El sitio respondió con un error (${page.status}). Probá más tarde.`;
    return page;
  };

  const page = await get(url.toString());
  if (typeof page === "string") return { ok: false, error: page };

  if (page.contentType.includes("pdf")) return judgmentFromPdf(page.bytes ?? new Uint8Array(), url.toString());

  const text = htmlToText(page.body);
  if (looksLikeMaintenance(text)) {
    return {
      ok: false,
      error:
        "La Base de Jurisprudencia Nacional está en mantenimiento: el Poder Judicial anuncia una base nueva. Mientras tanto, copiá el texto de la sentencia desde otra fuente y pegalo abajo.",
    };
  }

  if (url.hostname.endsWith("poderjudicial.gub.uy") && url.pathname.startsWith("/sentencias-de-casacion/")) {
    const p = parseCasacionPage(page.body, page.url || url.toString());
    if (!p.title) return { ok: false, error: "No reconocí la página: no tiene la carátula de la sentencia." };
    const base: Values = {
      sourceUrl: url.toString(),
      court: "SCJ",
      iue: p.iue,
      decidedAt: p.labelDate,
      matter: /penal/i.test(p.title) ? "Penal" : undefined,
    };
    if (!p.pdfUrl) {
      return { ok: true, values: base, notice: `«${p.title}». La página no tiene un PDF adjunto: pegá el texto de la sentencia abajo.` };
    }
    const fallback = (why: string): ImportResult => ({
      ok: true,
      values: base,
      pdfUrl: p.pdfUrl,
      notice: `«${p.title}». ${why} ${PASTE_HINT}`,
    });
    if (!ALLOWED_HOSTS.has(new URL(p.pdfUrl).hostname)) return fallback("El PDF está fuera del Poder Judicial: no lo bajé.");
    const pdf = await get(p.pdfUrl);
    if (typeof pdf === "string") return fallback(`No pude bajar el PDF (${pdf.replace(/\.$/, "")}).`);
    if (!pdf.contentType.includes("pdf") || !pdf.bytes) return fallback("El adjunto no es un PDF.");
    const r = await judgmentFromPdf(pdf.bytes, url.toString(), base);
    if (!r.ok) return fallback(r.error ?? "No pude leer el PDF.");
    return { ...r, pdfUrl: p.pdfUrl, notice: `«${p.title}». ${r.notice}` };
  }

  // otra página del Poder Judicial (p. ej., la ficha de la BJN cuando vuelva): datos del texto visible
  const meta = extractJudgmentMeta(text);
  if (!meta.court && !meta.judgmentNumber && !meta.iue) {
    return { ok: false, error: "No encontré una sentencia en esa página. Pegá el texto abajo." };
  }
  return {
    ok: true,
    values: { sourceUrl: url.toString(), ...meta, text },
    notice: "Traje el texto visible de la página: revisá que no haya quedado texto de menús al principio o al final.",
  };
}
