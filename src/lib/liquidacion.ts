import { pos } from "@/lib/calc";

/**
 * Liquidación de egreso de un trabajador mensual. Normas leídas en IMPO en diciembre de 2026.
 * La antigüedad se cuenta por aniversarios de calendario y el día del egreso cuenta como trabajado.
 */

export type Egreso = "despido" | "otro" | "malaconducta";

export interface LiquidacionInputs {
  tipo: Egreso;
  salario: string;
  ingreso: string;
  egreso: string;
  licAnterior: string;
  descuentos: string;
}

const DIA = 86400000;

function parseFecha(v: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v);
  return m ? new Date(Date.UTC(+m[1], +m[2] - 1, +m[3])) : null;
}

/** Días corridos entre dos fechas, ambas incluidas. */
function diasIncl(a: Date, b: Date): number {
  return Math.round((b.getTime() - a.getTime()) / DIA) + 1;
}

export interface Antiguedad {
  /** años enteros cumplidos */
  anios: number;
  /** días trabajados después del último aniversario */
  diasRestantes: number;
}

/**
 * Años cumplidos y días sobrantes. Del 1/1/2024 al 31/12/2024 es un año justo; al 1/1/2025, un año y un día.
 * Quien ingresó un 29/2 cumple el año el 1/3 si el año no es bisiesto: recién ahí trabajó el año entero.
 */
export function antiguedad(ingreso: Date, egreso: Date): Antiguedad {
  const fin = new Date(egreso.getTime() + DIA); // primer día ya no trabajado
  const aniversario = (n: number) => new Date(Date.UTC(ingreso.getUTCFullYear() + n, ingreso.getUTCMonth(), ingreso.getUTCDate()));
  let anios = fin.getUTCFullYear() - ingreso.getUTCFullYear();
  if (aniversario(anios) > fin) anios--;
  return { anios, diasRestantes: Math.round((fin.getTime() - aniversario(anios).getTime()) / DIA) };
}

/** Un mes por cada año o fracción de actividad, con máximo de seis (Ley 10.489 art. 4). */
export function mesesDespido(a: Antiguedad): number {
  return Math.min(6, a.anios + (a.diasRestantes > 0 ? 1 : 0));
}

/** Veinte días (Ley 12.590 art. 1) y, con MÁS de cinco años, uno más por cada cuatro de antigüedad (art. 2). */
export function diasLicenciaAnual(a: Antiguedad): number {
  const masDeCinco = a.anios > 5 || (a.anios === 5 && a.diasRestantes > 0);
  return 20 + (masDeCinco ? Math.floor(a.anios / 4) : 0);
}

export function calcLiquidacion(i: LiquidacionInputs) {
  const sal = pos(i.salario) || 0;
  const ing = parseFecha(i.ingreso);
  const egr = parseFecha(i.egreso);
  const pctDesc = pos(i.descuentos);
  if (!sal || !ing || !egr || egr < ing || !(pctDesc >= 0)) return null; // sin el descuento no se calcula: vacío no es 0%

  const ant = antiguedad(ing, egr);
  const jornal = sal / 30; // Ley 12.590 art. 10 A)
  const desc = Math.min(100, pctDesc) / 100;

  const mesesIndemnizacion = mesesDespido(ant);
  const indemnizacion = i.tipo === "despido" ? sal * mesesIndemnizacion : 0;

  // Aguinaldo: 1/12 de lo percibido desde el 1/12 o 1/6 anterior (Ley 12.840 arts. 2-3)
  const y = egr.getUTCFullYear(), mo = egr.getUTCMonth();
  let iniAg = mo >= 11 ? new Date(Date.UTC(y, 11, 1)) : mo >= 5 ? new Date(Date.UTC(y, 5, 1)) : new Date(Date.UTC(y - 1, 11, 1));
  if (iniAg < ing) iniAg = ing;
  const diasAg = diasIncl(iniAg, egr);
  const aguinaldo = i.tipo === "malaconducta" ? 0 : (sal * diasAg / 30) / 12;

  // Licencia generada en el año del egreso (Ley 12.590 arts. 1, 2 y 4)
  const diasAnuales = diasLicenciaAnual(ant);
  let iniAño = new Date(Date.UTC(y, 0, 1));
  if (iniAño < ing) iniAño = ing;
  const diasAñoEgr = diasIncl(iniAño, egr);
  const diasAño = (Date.UTC(y + 1, 0, 1) - Date.UTC(y, 0, 1)) / DIA;
  const licGenerada = Math.round((diasAnuales * diasAñoEgr / diasAño) * 100) / 100;
  const licAnterior = Math.max(0, pos(i.licAnterior) || 0);
  const diasLic = licGenerada + licAnterior;
  const licencia = jornal * diasLic;
  // Salario vacacional: 100% del jornal líquido (Ley 16.101 art. 4)
  const salVacacional = jornal * (1 - desc) * diasLic;

  const total = indemnizacion + aguinaldo + licencia + salVacacional;
  return { ant, mesesIndemnizacion, indemnizacion, iniAg, diasAg, aguinaldo, diasAnuales, licGenerada, licAnterior, diasLic, licencia, salVacacional, total, desc };
}
