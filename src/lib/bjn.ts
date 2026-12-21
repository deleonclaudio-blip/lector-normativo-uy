/**
 * Base de Jurisprudencia Nacional (bjn.poderjudicial.gub.uy): lectura de los datos que la BJN guarda
 * aparte del texto (tipo de sentencia y tematizaciones, que la BJN muestra como «Resumen»).
 * Solo lectura, con el mismo buscador público que usa la página de la BJN.
 */

export const BJN_BASE = "https://bjn.poderjudicial.gub.uy";
/** las materias con que se importaron las sentencias penales */
export const BJN_MATERIAS = ["DERECHO PENAL", "DERECHO PROCESAL PENAL"];

export interface BjnHit {
  _id: string;
  _source: Record<string, unknown>;
}

/** Busca por materia (página desde 1) o, con `numero`, una sentencia por su número («473/2025» o «473»). */
export type BjnSearch = (materia: string, page: number, size: number, numero?: string) => Promise<{ hits: BjnHit[]; total: number }>;

export class BjnRateLimit extends Error {
  constructor(public captcha: boolean) {
    super(
      captcha
        ? "La BJN pidió verificar que no es un robot (bloqueo por muchas consultas). Probá de nuevo dentro de unas horas o mañana."
        : "La BJN pidió esperar: demasiadas consultas.",
    );
  }
}

export const bjnSearch: BjnSearch = async (materia, page, size, numero = "") => {
  const body = {
    fechaDesde: "",
    fechaHasta: "",
    procedimiento: "",
    materia,
    materiaOperador: "AND",
    redactor: "",
    redactorOperador: "AND",
    firmante: "",
    firmanteOperador: "AND",
    numeroSentencia: numero.split("/")[0]?.trim() ?? "",
    discorde: "",
    discordeOperador: "AND",
    importancia: false,
    importanciaSelect: "",
    tipo: false,
    tipoSelect: "",
    texto: "",
    sedes: [],
    ordenarPor: "Fecha descendente",
    page,
    size,
  };
  const res = await fetch(`${BJN_BASE}/api/search`, {
    method: "POST",
    headers: { "content-type": "application/json", "user-agent": "lector-normativo (uso personal)" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(30_000),
  });
  if (res.status === 429) {
    const b = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    throw new BjnRateLimit(Boolean(b["requiresCaptcha"]));
  }
  if (!res.ok) throw new Error(`La BJN respondió con un error (${res.status}).`);
  const data = (await res.json()) as { hits?: { hits?: BjnHit[]; total?: { value?: number } } };
  return { hits: data.hits?.hits ?? [], total: data.hits?.total?.value ?? 0 };
};

/** El enlace con que se guardan las sentencias importadas de la BJN. */
export function bjnUrl(id: string): string {
  return `${BJN_BASE}/?sentencia=${encodeURIComponent(id)}`;
}

export function bjnType(src: Record<string, unknown>): "definitiva" | "interlocutoria" | null {
  const t = typeof src["tipo"] === "string" ? src["tipo"].trim().toLowerCase() : "";
  return t === "definitiva" || t === "interlocutoria" ? t : null;
}

/**
 * Las tematizaciones, una por renglón: la ruta de voces y, si la BJN la trae, la frase que la resume.
 * null si no hay ninguna.
 */
export function bjnSummary(src: Record<string, unknown>): string | null {
  const list = src["tematizaciones"];
  if (!Array.isArray(list)) return null;
  const lines: string[] = [];
  for (const t of list) {
    if (!t || typeof t !== "object") continue;
    const ruta = clean((t as Record<string, unknown>)["ruta"]);
    const abstract = clean((t as Record<string, unknown>)["abstract"]);
    const line = ruta && abstract ? `${ruta}: ${abstract}` : ruta || abstract;
    if (line && !lines.includes(line)) lines.push(line);
  }
  return lines.length ? lines.join("\n") : null;
}

function clean(v: unknown): string {
  return typeof v === "string" ? v.replace(/\s+/g, " ").trim() : "";
}
