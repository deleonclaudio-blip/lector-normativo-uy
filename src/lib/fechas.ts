/** Suma de plazos por calendario. */

export interface Plazo { anios?: number; meses?: number; dias?: number }

/**
 * Criterio prudente, por analogía del Decreto 500/991 art. 113: si en el mes del vencimiento no hay día equivalente,
 * el plazo expira el último día del mes. La norma lo dice para los plazos en meses; acá se usa también para los años (29/2).
 */
export const AVISO_FIN_DE_MES =
  "Si el mes de vencimiento no tiene ese día, se toma el último del mes. Es un criterio prudente, por analogía del Decreto 500/991 art. 113, que trae esa regla solo para los plazos en meses; para los años la app la aplica por analogía.";

function sumarMeses(d: Date, meses: number): Date {
  const r = new Date(d);
  r.setDate(1);
  r.setMonth(r.getMonth() + meses);
  const ultimo = new Date(r.getFullYear(), r.getMonth() + 1, 0).getDate();
  r.setDate(Math.min(d.getDate(), ultimo));
  return r;
}

export function sumarDias(d: Date, dias: number): Date {
  const r = new Date(d);
  r.setDate(r.getDate() + dias);
  return r;
}

/** Suma años y meses de una sola vez, con un único ajuste a fin de mes, y al final los días. */
export function sumarPlazo(d: Date, { anios = 0, meses = 0, dias = 0 }: Plazo): Date {
  return sumarDias(sumarMeses(d, anios * 12 + meses), dias);
}
