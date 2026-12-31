import { pliegue } from "./courts";
import { judgmentTypeFromText } from "./judgmentText";

// Tipo de una sentencia. Sin acceso a la base: también lo usa el formulario, en el navegador.

export const year4 = (y: string) => (y.length === 2 ? (Number(y) > 50 ? `19${y}` : `20${y}`) : y);

export type JudgmentType = "definitiva" | "interlocutoria";

/**
 * Número y año de una sentencia: «87» de 2023, «87/2023», «087/23» y «N° 87/2023» son el mismo. Si el número trae año, manda
 * ese y no el de la fecha. La «i» inicial («i87/2023») es de la BJN: marca las interlocutorias. «87 bis» es otro número.
 */
export function judgmentNumberKey(number: string, decidedAt: string): { key: string; digits: string; type: JudgmentType | null } {
  const s = pliegue(number).replace(/\s+/g, "").replace(/^(?:n(?:ro|um|umero)?[.º°]*o?[.º°]*)(?=[i\d])/, "");
  const m = s.match(/^(i[-.]?)?(\d[\d.]*)(?:\/+(\d{4}|\d{2}))?(bis|ter)?$/) ?? s.match(/^(i[-.]?)?(\d[\d.]*)(bis|ter)\/+(\d{4}|\d{2})$/);
  const year = decidedAt.slice(0, 4);
  if (!m) return { key: `${s}|${year}`, digits: "", type: null };
  const [y, suffix] = /^\d/.test(m[3] ?? "") || !m[3] ? [m[3], m[4]] : [m[4], m[3]];
  const digits = m[2].replaceAll(".", "").replace(/^0+(?=\d)/, "");
  return { key: `${digits}${suffix ?? ""}|${y ? year4(y) : year}`, digits, type: m[1] ? "interlocutoria" : null };
}

/**
 * Definitiva o interlocutoria, según lo que la sentencia dice de sí misma: la «i» del número, «Vistos para (sentencia)
 * definitiva» o el encabezado con su propio número. Null si no lo dice: las otras menciones suelen ser de la sentencia recurrida.
 */
export function judgmentType(number: string, decidedAt: string, text: string): JudgmentType | null {
  const { type, digits } = judgmentNumberKey(number, decidedAt);
  if (type) return type;
  const head = pliegue(text.slice(0, 3000)).replace(/\s+/g, " ");
  const own = head.match(/\bpara (?:(?:el )?dictado de |dictar )?(?:la )?(?:(?:sentencia|providencia|resolucion) )?(definitiva|interlocutoria)\b/);
  const title = digits ? head.match(new RegExp(`\\b(definitiva|interlocutoria)(?: de (?:primera|segunda) instancia| con fuerza de definitiva| penal)* n[^\\d]{0,6}0*${digits}(?!\\d)`)) : null;
  return ((own ?? title)?.[1] as JudgmentType | undefined) ?? null;
}

/**
 * El tipo cuando la BJN no lo trae: el que ven los dos detectores, o el único que lo reconoce. Si se contradicen, null («sin determinar»).
 * Lo que sale de acá se guarda marcado como detectado automáticamente.
 */
export function detectarTipo(number: string, decidedAt: string, text: string): JudgmentType | null {
  const a = judgmentType(number, decidedAt, text);
  const b = judgmentTypeFromText(text);
  return a && b && a !== b ? null : (a ?? b);
}

/** «definitiva», «definitiva (detectada automáticamente)» o «sin determinar». */
export const textoTipo = (type: string | null | undefined, auto: boolean | number | null | undefined) => (!type ? "sin determinar" : auto ? `${type} (detectada automáticamente)` : type);
