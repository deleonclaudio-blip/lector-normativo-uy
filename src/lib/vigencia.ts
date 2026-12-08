// Vigencia de un artículo según las notas de IMPO. Se muestra la línea tal como la escribe IMPO
// («Derogado/s por: Ley Nº 19.549 de 25/10/2017 artículo 36.»): no se reescribe ni se interpreta más allá
// de distinguir derogación entera, parcial o mera historia.

export interface NoteLink {
  text: string;
  href: string;
}

export interface NoteLine {
  text: string;
  /** enlaces de la línea, con su posición en ella */
  links: Array<NoteLink & { at: number }>;
}

/** Como indexOf, pero un número no se toma dentro de otro ni de una fecha («30» en «30/08/2019»). */
function findWhole(line: string, needle: string, from: number): number {
  const numeric = /^\d/.test(needle);
  for (let at = line.indexOf(needle, from); at !== -1; at = line.indexOf(needle, at + 1)) {
    if (!numeric) return at;
    const before = line[at - 1] ?? "";
    const after = line[at + needle.length] ?? "";
    if (!/[\d/]/.test(before) && !/[\d/]/.test(after)) return at;
  }
  return -1;
}

/** Reparte los enlaces de las notas entre sus líneas: vienen en el mismo orden que el texto. */
export function noteLines(text: string, links: NoteLink[] | null): NoteLine[] {
  const queue = [...(links ?? [])];
  return text.split("\n").map((line) => {
    const out: NoteLine["links"] = [];
    let cursor = 0;
    while (queue.length) {
      const at = findWhole(line, queue[0].text, cursor);
      if (at === -1) break;
      const link = queue.shift()!;
      out.push({ ...link, at });
      cursor = at + link.text.length;
    }
    return { text: line, links: out };
  });
}

export type VigenciaStatus = "vigente" | "derogado" | "parcial";

export interface Vigencia {
  status: VigenciaStatus;
  /** líneas de las notas que dicen qué se derogó o suprimió y por qué norma */
  lines: NoteLine[];
}

// «Derogado/s por:», «Numeral 3) derogado/s por:», «Redacción derogada por:», «Inciso final suprimido/s por:».
// No cuentan «Derogado anteriormente por:» ni «Anteriormente suprimido/s por:»: es historia, no vigencia.
const CURRENT = /^(?!.*anteriormente)(?:.*\s)?(?:derogad[oa]s?|suprimid[oa]s?)(?:\/s)?\s+por:/i;

export function vigencia(text: string | null, notes: string | null, links: NoteLink[] | null = null): Vigencia {
  if (!notes) return { status: "vigente", lines: [] };
  const lines = noteLines(notes, links).filter((l) => CURRENT.test(l.text));
  if (!lines.length) return { status: "vigente", lines };
  // sin texto propio y con una derogación vigente: no queda nada en vigor
  return { status: text?.trim() ? "parcial" : "derogado", lines };
}

/** Atajo para listas y enlaces: ¿el artículo entero está derogado? */
export const isDerogated = (text: string | null, notes: string | null) => vigencia(text, notes).status === "derogado";
