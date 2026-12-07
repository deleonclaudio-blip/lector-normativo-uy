import { extractJudgmentMeta, findDates, looksLikeMaintenance, type JudgmentMeta } from "@/lib/judgmentText";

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
}

export type Fetcher = (url: string) => Promise<{ url: string; status: number; contentType: string; body: string }>;

const ALLOWED_HOSTS = new Set(["www.poderjudicial.gub.uy", "poderjudicial.gub.uy", "bjn.poderjudicial.gub.uy"]);
const MAX_BYTES = 5 * 1024 * 1024;

export const defaultFetcher: Fetcher = async (url) => {
  const res = await fetch(url, {
    redirect: "follow",
    signal: AbortSignal.timeout(20_000),
    headers: { "user-agent": "lector-normativo (uso personal)", accept: "text/html,application/pdf;q=0.9,*/*;q=0.5" },
  });
  const type = res.headers.get("content-type") ?? "";
  const len = Number(res.headers.get("content-length") ?? 0);
  if (len > MAX_BYTES) throw new Error("La página es demasiado grande.");
  // el PDF no se lee acá (no hay lector de PDF en la app): alcanza con saber que lo es
  const body = type.includes("pdf") ? "" : (await res.text()).slice(0, MAX_BYTES);
  return { url: res.url || url, status: res.status, contentType: type, body };
};

function decodeEntities(s: string): string {
  const named: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", laquo: "«", raquo: "»", ordm: "º", deg: "°" };
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (all, code: string) => {
    if (code[0] === "#") {
      const n = code[1].toLowerCase() === "x" ? parseInt(code.slice(2), 16) : parseInt(code.slice(1), 10);
      return Number.isFinite(n) ? String.fromCodePoint(n) : all;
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
  const pdfUrl = pdfHref ? new URL(decodeEntities(pdfHref), pageUrl).toString() : undefined;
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

const PASTE_HINT = "Abrí el PDF, copiá todo el texto (Ctrl+A y Ctrl+C), pegalo en «Texto» y tocá «Completar desde el texto».";

export async function importJudgmentFromUrl(raw: string, fetcher: Fetcher = defaultFetcher): Promise<ImportResult> {
  const url = checkUrl(raw);
  if (typeof url === "string") return { ok: false, error: url };

  let page: Awaited<ReturnType<Fetcher>>;
  try {
    page = await fetcher(url.toString());
  } catch {
    return { ok: false, error: "No pude abrir el enlace: revisá tu conexión o probá más tarde." };
  }
  const finalHost = (() => {
    try {
      return new URL(page.url).hostname;
    } catch {
      return url.hostname;
    }
  })();
  if (!ALLOWED_HOSTS.has(finalHost)) return { ok: false, error: "El enlace redirige fuera del Poder Judicial: no lo importo." };
  if (page.status === 404) return { ok: false, error: "Esa página no existe (error 404)." };
  if (page.status >= 400) return { ok: false, error: `El sitio respondió con un error (${page.status}). Probá más tarde.` };

  if (page.contentType.includes("pdf")) {
    return {
      ok: true,
      values: { sourceUrl: url.toString() },
      pdfUrl: url.toString(),
      notice: `Es un PDF: la app no lee PDF todavía. ${PASTE_HINT}`,
    };
  }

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
    const values: ImportResult["values"] = {
      sourceUrl: url.toString(),
      court: "SCJ",
      iue: p.iue,
      decidedAt: p.labelDate,
      matter: /penal/i.test(p.title) ? "Penal" : undefined,
    };
    return {
      ok: true,
      values,
      pdfUrl: p.pdfUrl,
      notice: p.pdfUrl
        ? `«${p.title}». El texto está en el PDF adjunto. ${PASTE_HINT} La fecha del rótulo puede no ser la de la sentencia: la del texto tiene prioridad.`
        : `«${p.title}». La página no tiene un PDF adjunto: pegá el texto de la sentencia abajo.`,
    };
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
