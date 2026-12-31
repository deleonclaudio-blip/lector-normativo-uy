/**
 * Lectura del portal del Poder Judicial: listados, fichas y qué dicen sobre días inhábiles.
 * Lo que viene del portal se trata siempre como texto: nunca se muestra ni se ejecuta como HTML.
 */
import { pliegue } from "@/lib/courts";
import { type Alcance } from "@/lib/inhabiles";
import { decodeEntities, htmlToText } from "@/lib/judgmentImport";
import { esFechaValida } from "@/lib/plazos";

export type Fuente = "novedades" | "circulares";
export const FUENTES: Record<Fuente, { nombre: string; ruta: string }> = {
  novedades: { nombre: "Noticias judiciales", ruta: "/novedades/judiciales" },
  circulares: { nombre: "Circulares", ruta: "/circulares" },
};

export const ORIGEN = "https://www.poderjudicial.gub.uy";
const MAX_BYTES = 2 * 1024 * 1024;
const TIEMPO_MAXIMO = 20_000;
const MAX_TEXTO = 6000;

// ── Pedidos ────────────────────────────────────────────────────────────────

/** `solo: "pdf"` lee nada más que el comienzo, para saber si el adjunto se abre. */
export type Pedir = (url: string, solo: "html" | "pdf") => Promise<string>;

/** Dirección del portal en forma canónica, o null si es de otro sitio. */
export function delPortal(href: string, base = ORIGEN): string | null {
  const u = URL.parse(href, base);
  return u && u.origin === ORIGEN && !u.username && !u.password ? u.href.split("#")[0] : null;
}

export function crearPedir(buscar: typeof fetch = fetch, { maxBytes = MAX_BYTES, tiempo = TIEMPO_MAXIMO } = {}): Pedir {
  return async (pedida, solo) => {
    const signal = AbortSignal.timeout(tiempo); // cubre también las redirecciones y la descarga
    let url = delPortal(pedida);
    for (let salto = 0; salto < 4; salto++) {
      if (!url) throw new Error("la dirección es de otro sitio");
      let res: Response;
      try {
        // sin cookies ni referencia, y con un nombre genérico: nada identifica a la app ni a quien la usa
        res = await buscar(url, { redirect: "manual", credentials: "omit", referrerPolicy: "no-referrer", signal, headers: { "user-agent": "Mozilla/5.0 (compatible)", accept: solo === "pdf" ? "application/pdf" : "text/html" } });
      } catch {
        throw new Error(signal.aborted ? "no respondió a tiempo" : "no se pudo conectar");
      }
      if (res.status >= 300 && res.status < 400) {
        await res.body?.cancel();
        url = delPortal(res.headers.get("location") ?? "", url);
        continue;
      }
      const tipo = res.headers.get("content-type") ?? "";
      if (!res.ok || !tipo.includes(solo)) {
        await res.body?.cancel();
        throw new Error(res.ok ? `respondió con otro tipo de archivo` : `respondió ${res.status}`);
      }
      return await leer(res, solo === "pdf" ? 5 : maxBytes, solo === "pdf", signal);
    }
    throw new Error("demasiadas redirecciones");
  };
}

async function leer(res: Response, max: number, cortar: boolean, signal: AbortSignal): Promise<string> {
  const partes: Uint8Array[] = [];
  let largo = 0;
  const reader = res.body?.getReader();
  try {
    for (;;) {
      const { done, value } = (await reader?.read()) ?? { done: true, value: undefined };
      if (done || !value) break;
      partes.push(value);
      largo += value.byteLength;
      if (cortar ? largo >= max : largo > max) break;
    }
  } catch {
    throw new Error(signal.aborted ? "no respondió a tiempo" : "se cortó la descarga");
  }
  await reader?.cancel();
  if (!cortar && largo > max) throw new Error("la página es demasiado grande");
  return new TextDecoder().decode(Buffer.concat(partes));
}

// ── Páginas ────────────────────────────────────────────────────────────────

export interface Item {
  url: string;
  titulo: string;
  /** fecha civil ISO */
  publicado: string;
  resumen: string;
}

/** Texto visible, sin caracteres de control ni invisibles, y con tope. */
export const texto = (html: string, max = MAX_TEXTO) => htmlToText(html).replace(/[^\n\P{C}]/gu, "").trim().slice(0, max);

/** Publicaciones de un listado. Si no reconoce ninguna, o alguna viene incompleta, falla: no es lo mismo que «no hay novedades». */
export function leerListado(html: string, fuente: Fuente): Item[] {
  const { ruta } = FUENTES[fuente];
  const bloques = fuente === "novedades"
    ? html.split(/(?=<article\b)/i).filter((b) => /^<article\b[^>]*node--type-noticias/i.test(b))
    : html.split(/(?=<tr\b)/i).filter((b) => b.includes("views-field-title") && /<td\b/i.test(b));
  if (!bloques.length) throw new Error("la página abrió, pero no se reconoció ninguna publicación");
  return bloques.map((b) => {
    const href = b.match(new RegExp(`<a\\b[^>]*href="(${ruta}/[^"]+)"[^>]*hreflang[^>]*>([\\s\\S]*?)</a>`, "i"));
    const fecha = b.match(/<time\b[^>]*datetime="(\d{4}-\d\d-\d\d)T/i)?.[1] ?? "";
    const url = href && delPortal(decodeEntities(href[1]));
    const titulo = href ? texto(href[2], 300) : "";
    if (!url || !titulo || !esFechaValida(fecha)) throw new Error("la página cambió de formato: hay publicaciones que no se pudieron leer");
    return { url, titulo, publicado: fecha, resumen: texto(b.match(/field--name-field-colgado[^>]*>([\s\S]*?)<\/div>/i)?.[1] ?? "") };
  });
}

export interface Ficha {
  texto: string;
  adjuntos: Array<{ text: string; url: string }>;
}

export function leerFicha(html: string): Ficha {
  const articulo = html.match(/<article\b[\s\S]*<\/article>/i)?.[0];
  const t = articulo && texto(articulo);
  if (!t) throw new Error("no se reconoció el contenido");
  const adjuntos = [...articulo.matchAll(/<a\b[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi)]
    .map((m) => ({ text: texto(m[2], 200) || "Adjunto", url: URL.parse(decodeEntities(m[1]), ORIGEN)?.href ?? "" }))
    .filter((a) => /^https:/.test(a.url) && /\.(pdf|docx?|odt)($|\?)/i.test(a.url));
  return { texto: t, adjuntos: [...new Map(adjuntos.map((a) => [a.url, a])).values()].slice(0, 10) };
}

// ── Qué dice ───────────────────────────────────────────────────────────────

/** «inhábil», «inhábiles», «inhabilidad»; no «inhabilitación» */
export const trataDeInhabiles = (s: string) => /\binhabil(es|idad|idades)?\b/.test(pliegue(s));

/** «148/2026 - Declaración…» → { numero: 148, anio: 2026 } */
export function numeroDeCircular(titulo: string) {
  const m = /^\s*(\d{1,4})\s*\/\s*(20\d\d)\b/.exec(titulo);
  return m && { numero: Number(m[1]), anio: Number(m[2]) };
}

const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "setiembre", "octubre", "noviembre", "diciembre"];
const RE_RESOLUCION = /\bresolucion(?:es)?\b[^\d]{0,60}?(?:(\d{1,4})\s*\/\s*(20\d\d)|n(?:ro|um)?\.?\s*[º°o]?\.?\s*(\d{1,4})\b)/g;
const RE_FECHA = new RegExp(
  String.raw`(entre\s+(?:el\s+|los\s+dias\s+)?)?\b(\d{1,2}(?:\s*(?:,|\by\b|\be\b|\bal?\b|\bhasta\b)\s*(?:el\s+)?(?:dia\s+)?\d{1,2})*)\s+de\s+(${MESES.join("|")}|septiembre)\b(?:\s+(?:de|del)\s+(?:ano\s+)?(20\d\d))?`,
  "g",
);

/** Números de resolución («8/2026»); sin año, el de la publicación. */
export function resolucionesEn(t: string, publicado: string): string[] {
  return [...new Set([...pliegue(t).matchAll(RE_RESOLUCION)].map((m) => `${Number(m[1] ?? m[3])}/${m[2] ?? publicado.slice(0, 4)}`))];
}

/** Días que nombra el texto, sin contar la fecha de la propia resolución. Es una propuesta: hay que cotejarla. */
export function fechasEn(t: string, publicado: string): string[] {
  const s = pliegue(t)
    .replace(/\s+/g, " ")
    // «resolución nº 8 del día 12 de febrero», «nº 1598/2026, de fecha 17 de diciembre de 2026»
    .replace(new RegExp(String.raw`(\bresolucion\b[^\d]{0,60}\d{1,4}(?:\s*\/\s*20\d\d)?)\s*,?\s*(?:de fecha|del(?: dia)?)\s+(?:el\s+)?\d{1,2} de (?:${MESES.join("|")}|septiembre)(?: del? (?:ano )?20\d\d)?`, "g"), "$1");
  const dia = 86_400_000;
  const pub = Date.parse(publicado);
  const aIso = (d: number, mes: number, anio?: string) => {
    const con = (y: number) => `${y}-${String(mes).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
    if (anio) return con(Number(anio));
    const y = Number(publicado.slice(0, 4));
    const lejos = (iso: string) => Math.abs(Date.parse(iso) - pub);
    return [y, y - 1, y + 1].map(con).sort((a, b) => lejos(a) - lejos(b))[0];
  };
  const out = new Set<string>();
  const rango = (a: string, b: string) => {
    if (!esFechaValida(a) || !esFechaValida(b)) return;
    for (let x = Date.parse(a), n = 0; x <= Date.parse(b) && n < 60; x += dia, n++) out.add(new Date(x).toISOString().slice(0, 10));
  };
  let anterior: { fin: number; ultima: string } | undefined;
  for (const m of s.matchAll(RE_FECHA)) {
    const mes = (MESES.indexOf(m[3]) + 1) || 9; // «septiembre»
    const partes = m[2].split(/\s*(,|\by\b|\be\b|\bal?\b|\bhasta\b)\s*(?:el\s+)?(?:dia\s+)?/);
    const isos = partes.filter((_, i) => i % 2 === 0).map((d) => aIso(Number(d), mes, m[4]));
    // «28 de julio al 2 de agosto»
    if (anterior && /^\s*(al?|hasta)( el)?( dia)?\s*$/.test(s.slice(anterior.fin, m.index))) rango(anterior.ultima, isos[0]);
    isos.forEach((iso, i) => {
      if (esFechaValida(iso)) out.add(iso);
      const union = partes[i * 2 - 1];
      if (i > 0 && (/^(al?|hasta)$/.test(union) || (m[1] && isos.length === 2))) rango(isos[i - 1], iso);
    });
    anterior = { fin: m.index + m[0].length, ultima: isos.at(-1)! };
  }
  return [...out].sort();
}

const RE_JUZGADOS = /\b(Juzgados?|Jdos?\.) ((?:Letrados?|Ldos?\.)(?: de Primera Instancia)?|de Paz(?: (?:Departamental(?:es)?|Dptal(?:es)?\.?))?) de (\p{Lu}[\p{L}]+(?: (?:de |de la |de los |del |y )?\p{Lu}[\p{L}]+)*) de ((?:\d{1,2}\s?[º°](?:\s*(?:,|y)\s*)?)+)\s*turnos?/giu;

/** A quién alcanza, solo si lo dice de una forma conocida; ante la duda, «a confirmar». */
export function alcanceEn(t: string): { alcance: Alcance; localidad: string | null; sedes: string[] } {
  const s = t.replace(/\s+/g, " ");
  const plano = pliegue(s);
  // «con excepción de…», «salvo…»: que lo defina quien lea la resolución
  if (/\b(excepcion|excepto|exceptuando|salvo)\b/.test(plano)) return { alcance: "a_confirmar", localidad: null, sedes: [] };
  const ciudad = /todos los [Jj]uzgados de la ciudad de (\p{Lu}[\p{L}]+(?: \p{Lu}[\p{L}]+)*)/u.exec(s);
  if (ciudad) return { alcance: "ciudad", localidad: ciudad[1], sedes: [] };
  const nombrados = [...s.matchAll(RE_JUZGADOS)];
  const lugares = new Set(nombrados.map((m) => m[3]));
  const sinLeer = plano.replace(/\bjuzgados?\b|\bjdos?\./g, "¤").split("¤").length - 1 - nombrados.length;
  if (lugares.size === 1 && !sinLeer) {
    const [localidad] = lugares;
    const sedes = nombrados.flatMap((m) => {
      const clase = /paz/i.test(m[2]) ? (/dep|dptal/i.test(m[2]) ? "Juzgado de Paz Departamental" : "Juzgado de Paz") : "Juzgado Letrado";
      return [...m[4].matchAll(/\d+/g)].map((n) => `${clase} de ${localidad} de ${Number(n[0])}º Turno`);
    });
    return { alcance: "sedes", localidad, sedes: [...new Set(sedes)] };
  }
  if (!nombrados.length && /(todas las|totalidad de las) (oficinas|sedes)( judiciales)?( del poder judicial)?( del pais| de todo el pais)?\s*([.,;)]|$)/.test(plano)) return { alcance: "pais", localidad: null, sedes: [] };
  return { alcance: "a_confirmar", localidad: null, sedes: [] };
}

export function organoEn(t: string): string {
  const s = pliegue(t);
  if (/suprema corte|\bscj\b/.test(s)) return "Suprema Corte de Justicia";
  return s.includes("direccion general de los servicios administrativos") ? "Dirección General de los Servicios Administrativos" : "Sin identificar";
}
