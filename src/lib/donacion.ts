import { pos } from "@/lib/calc";

export interface DatosDonacion {
  /** líquido hereditario sin la donación; puede ser 0 */
  patrimonio: string;
  donacion: string;
  hijos: string;
  ascendientes: boolean;
}

// Código Civil art. 887: porción legitimaria 1/2, 2/3 o 3/4 según haya 1, 2 o 3+ hijos;
// sin descendientes, la mitad para los ascendientes. El cónyuge no es legitimario (art. 885).
// Lo disponible es siempre el acervo dividido entre este número.
function divisorDisponible(hijos: number, ascendientes: boolean): [number, string] {
  if (hijos === 1) return [2, "1/2 (un hijo, art. 887)"];
  if (hijos === 2) return [3, "1/3 (dos hijos, art. 887)"];
  if (hijos >= 3) return [4, "1/4 (tres o más hijos, art. 887)"];
  if (ascendientes) return [2, "1/2 (ascendientes, art. 887)"];
  return [1, "Total (sin legitimarios)"];
}

/** Null si falta un dato: vacío no es cero. */
export function calcularDonacion(i: DatosDonacion) {
  const p = pos(i.patrimonio);
  const d = pos(i.donacion);
  const h = pos(i.hijos);
  if (!Number.isFinite(p) || !Number.isFinite(d) || d <= 0 || !Number.isInteger(h)) return null;
  const [divisor, nota] = divisorDisponible(h, i.ascendientes);
  // Art. 889: al líquido hereditario se suma imaginariamente el valor de las donaciones
  const acervo = p + d;
  const disponible = acervo / divisor;
  return { acervo, disponible, legitima: acervo - disponible, inoficiosa: Math.max(0, d - disponible), nota, pctLD: 100 / divisor };
}
