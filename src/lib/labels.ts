export const LEVEL_LABEL: Record<string, string> = {
  parte: "Parte",
  libro: "Libro",
  titulo: "Título",
  capitulo: "Capítulo",
  seccion: "Sección",
  subseccion: "Subsección",
};

export const KIND_LABEL: Record<string, string> = {
  constitucion: "Constitución",
  codigo: "Código",
  texto_ordenado: "Texto ordenado",
  ley: "Ley",
  decreto_ley: "Decreto-ley",
  decreto: "Decreto",
  resolucion: "Resolución",
  acordada_scj: "Acordada SCJ",
  sentencia: "Sentencia",
  otro: "Tratados y otras normas",
};


/** Nombre corto para listas y vínculos: "CPP", "Ley 19.574", "Decreto-Ley 14.294" o, si no hay, el título. */
export function docLabel(d: { kind: string; shortTitle: string | null; number: string | null; title: string }): string {
  if (d.shortTitle) return d.shortTitle;
  const n = d.number && /^\d{4,}$/.test(d.number) ? d.number.replace(/\B(?=(\d{3})+(?!\d))/g, ".") : d.number;
  if (d.kind === "ley" && n) return `Ley ${n}`;
  if (d.kind === "decreto_ley" && n) return `Decreto-Ley ${n}`;
  if (d.kind === "decreto" && n) return `Decreto ${n}`;
  return d.title;
}
