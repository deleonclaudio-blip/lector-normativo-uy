/**
 * Cómputo de plazos procesales (CGP arts. 93-96; LOT art. 86 en redacción de la Ley 19.830).
 * Todas las fechas se manejan en UTC a medianoche para evitar problemas de huso horario.
 */

export type UnidadPlazo = "dias" | "anios";

const DIA = 86400000;

export function fecha(y: number, m: number, d: number): Date {
  return new Date(Date.UTC(y, m - 1, d));
}

export function parseISO(v: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v);
  return m ? fecha(+m[1], +m[2], +m[3]) : null;
}

/** AAAA-MM-DD y día que existe en el calendario */
export const esFechaValida = (v: string) => parseISO(v)?.toISOString().slice(0, 10) === v;

function addDias(d: Date, n: number): Date {
  return new Date(d.getTime() + n * DIA);
}

/** Domingo de Pascua (algoritmo anónimo gregoriano). */
export function pascua(y: number): Date {
  const a = y % 19, b = Math.floor(y / 100), c = y % 100;
  const d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const mes = Math.floor((h + l - 7 * m + 114) / 31), dia = ((h + l - 7 * m + 114) % 31) + 1;
  return fecha(y, mes, dia);
}

/** Feriado trasladable: martes y miércoles pasan al lunes anterior; jueves y viernes al lunes siguiente. */
function trasladado(y: number, m: number, d: number): Date {
  const f = fecha(y, m, d);
  const dow = f.getUTCDay();
  if (dow === 2) return addDias(f, -1);
  if (dow === 3) return addDias(f, -2);
  if (dow === 4) return addDias(f, 4);
  if (dow === 5) return addDias(f, 3);
  return f;
}

const mismoDia = (a: Date, b: Date) => a.getTime() === b.getTime();

/** Semana de Turismo: de lunes a domingo de la semana anterior a Pascua. */
export function esTurismo(d: Date): boolean {
  const p = pascua(d.getUTCFullYear());
  return d >= addDias(p, -6) && d <= p;
}

/** Ferias judiciales: 25/12 al 31/1 y 1 al 15 de julio (LOT art. 86). */
export function esFeria(d: Date): boolean {
  const m = d.getUTCMonth() + 1, dia = d.getUTCDate();
  return (m === 12 && dia >= 25) || m === 1 || (m === 7 && dia <= 15);
}

export function esFeriado(d: Date): boolean {
  const y = d.getUTCFullYear(), m = d.getUTCMonth() + 1, dia = d.getUTCDate();
  const fijos: Array<[number, number]> = [[1, 1], [1, 6], [5, 1], [6, 19], [7, 18], [8, 25], [11, 2], [12, 25]];
  if (fijos.some(([fm, fd]) => fm === m && fd === dia)) return true;
  if ([trasladado(y, 4, 19), trasladado(y, 5, 18), trasladado(y, 10, 12)].some(t => mismoDia(t, d))) return true;
  const p = pascua(y);
  if (mismoDia(d, addDias(p, -48)) || mismoDia(d, addDias(p, -47))) return true; // Carnaval
  return false;
}

/** Día hábil judicial: no es sábado, domingo, feriado, feria ni Semana de Turismo. */
export function esHabil(d: Date): boolean {
  const dow = d.getUTCDay();
  return dow !== 0 && dow !== 6 && !esFeriado(d) && !esFeria(d) && !esTurismo(d);
}

export interface Vencimiento {
  inicio: Date;
  vence: Date;
  prorrogado: boolean;
  regla: string;
  /** días declarados inhábiles que el cálculo salteó (AAAA-MM-DD) */
  declarados: string[];
}

/**
 * Calcula el vencimiento de un plazo notificado en `notif`.
 * - Días, hasta 15: sólo días hábiles (CGP art. 94, segunda oración).
 * - Días, más de 15: corridos, suspendidos en ferias y Semana de Turismo (art. 94).
 * - Años: días hábiles e inhábiles (art. 94, último inciso).
 * El plazo empieza el día hábil siguiente a la notificación (art. 93) y, si vence en día inhábil,
 * se prorroga al primer día hábil siguiente (art. 95).
 * `inhabiles` son los días declarados inhábiles que alcanzan a la sede (art. 96.1). Son inhábiles, no feria:
 * en los plazos de más de 15 días no suspenden y solo pesan en el comienzo y en el vencimiento.
 */
export function calcularVencimiento(notif: Date, cantidad: number, unidad: UnidadPlazo, inhabiles: ReadonlySet<string> = new Set()): Vencimiento {
  const declarados = new Set<string>();
  const habil = (d: Date) => {
    if (!esHabil(d)) return false;
    const iso = d.toISOString().slice(0, 10);
    if (!inhabiles.has(iso)) return true;
    declarados.add(iso);
    return false;
  };
  const siguienteHabil = (d: Date) => {
    let x = d;
    while (!habil(x)) x = addDias(x, 1);
    return x;
  };
  const inicio = siguienteHabil(addDias(notif, 1));
  let ultimo: Date;
  let regla: string;
  if (unidad === "anios") {
    const y = notif.getUTCFullYear() + cantidad, m = notif.getUTCMonth(), d = notif.getUTCDate();
    ultimo = new Date(Date.UTC(y, m, d));
    if (ultimo.getUTCMonth() !== m) ultimo = new Date(Date.UTC(y, m + 1, 0)); // 29/2 en año no bisiesto
    regla = "Años: se cuentan días hábiles e inhábiles (CGP art. 94)";
  } else if (cantidad <= 15) {
    let x = inicio, n = 1;
    while (n < cantidad) { x = addDias(x, 1); if (habil(x)) n++; }
    ultimo = x;
    regla = "Hasta 15 días: sólo días hábiles (CGP art. 94)";
  } else {
    let x = inicio, n = 1;
    while (n < cantidad) { x = addDias(x, 1); if (!esFeria(x) && !esTurismo(x)) n++; }
    ultimo = x;
    regla = "Más de 15 días: corridos, sin contar ferias judiciales ni Semana de Turismo (CGP art. 94)";
  }
  const vence = siguienteHabil(ultimo);
  return { inicio, vence, prorrogado: !mismoDia(vence, ultimo), regla, declarados: [...declarados] };
}
