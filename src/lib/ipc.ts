import datos from "@/lib/ipc.json";

/**
 * Actualización por IPC según el Decreto-Ley 14.500 art. 2 (leído en IMPO en diciembre de 2026): el índice del mes de
 * nacimiento o exigibilidad contra el del mes anterior a la extinción o, si no se publicó, el último publicado.
 * La serie es la mensual del INE (src/lib/ipc.json); se actualiza con `npm run update-ipc`.
 */

const { indices, desde } = datos;
const [ANIO0, MES0] = desde.split("-").map(Number);

// los meses se cuentan desde el primero de la serie: 0 = julio de 1937
const posicion = (fecha: string) => (Number(fecha.slice(0, 4)) - ANIO0) * 12 + Number(fecha.slice(5, 7)) - MES0;
const mesDe = (pos: number) => new Date(Date.UTC(ANIO0, MES0 - 1 + pos, 1)).toISOString().slice(0, 7);

export const IPC = { fuente: datos.fuente, base: datos.base, pagina: datos.pagina, copiado: datos.copiado, primerMes: desde, ultimoMes: mesDe(indices.length - 1) };

/** «2026-11» → «noviembre de 2026» */
export function nombreMes(mes: string): string {
  return new Date(`${mes.slice(0, 7)}-01T00:00:00Z`).toLocaleDateString("es-UY", { month: "long", year: "numeric", timeZone: "UTC" });
}

/** Índice de un mes («AAAA-MM»), o null si no está en la serie. */
export function indiceIpc(mes: string): number | null {
  return indices[posicion(mes)] ?? null;
}

export interface Actualizacion {
  mesInicial: string;
  indiceInicial: number | null;
  mesFinal: string;
  indiceFinal: number;
  factor: number;
  /** mes que pide la norma, si la serie no lo tiene y se usó el último */
  mesFaltante: string | null;
  /** el índice final no es posterior al inicial: no hay variación que aplicar */
  sinVariacion: boolean;
}

/** `nacimiento` y `pago` en AAAA-MM-DD. Null si las fechas no sirven o son anteriores a la serie. */
export function factorIpc(nacimiento: string, pago: string): Actualizacion | null {
  const fecha = /^\d{4}-\d{2}-\d{2}$/;
  if (!fecha.test(nacimiento) || !fecha.test(pago) || pago < nacimiento) return null;
  const ini = posicion(nacimiento);
  if (ini < 0) return null;
  const pedido = posicion(pago) - 1;
  const fin = Math.min(pedido, indices.length - 1);
  if (fin < 0) return null;
  // pago en el mismo mes o en el siguiente al nacimiento: comparar hacia atrás no mide una variación posterior
  const sinVariacion = fin <= ini;
  return {
    mesInicial: mesDe(ini),
    indiceInicial: indices[ini] ?? null,
    mesFinal: mesDe(fin),
    indiceFinal: indices[fin],
    factor: sinVariacion ? 1 : indices[fin] / indices[ini],
    mesFaltante: pedido > fin ? mesDe(pedido) : null,
    sinVariacion,
  };
}

const DIA = 86400000;

/** Interés sobre el valor ya actualizado (Decreto-Ley 14.500 art. 4 inc. 2). Año de 365 días. */
export function interes(valorActualizado: number, tasaAnual: number, desdeFecha: string, hasta: string, modalidad: "simple" | "compuesto") {
  const dias = Math.round((Date.parse(hasta) - Date.parse(desdeFecha)) / DIA);
  if (!(dias >= 0) || !(tasaAnual >= 0)) return null;
  const t = tasaAnual / 100;
  return { dias, interes: valorActualizado * (modalidad === "simple" ? (t * dias) / 365 : Math.pow(1 + t, dias / 365) - 1) };
}
