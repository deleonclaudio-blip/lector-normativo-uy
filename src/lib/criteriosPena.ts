import { sumarDias, sumarPlazo, type Plazo } from "@/lib/fechas";

/**
 * Criterios de la liquidación de pena PENDIENTES DE CONFIRMAR. Están todos acá: para cambiar uno, alcanza con tocar este archivo
 * (y las pruebas de test/liquidacion-pena.test.ts que lo describen).
 */

/**
 * 1. Extremos de un período de preventiva: último día que se cuenta. Hoy se incluye el día de fin, en los dos códigos.
 * El CPP 2017 art. 291 a) descuenta «por cada día o fracción de efectiva detención»; el CPP 1980 art. 321, un día por un día.
 * Para no incluirlo: `sumarDias(hasta, -1)`.
 */
export const ultimoDiaDelPeriodo = (hasta: Date): Date => sumarDias(hasta, 0);

/**
 * 2. Día final de la pena y de sus fracciones. Hoy es el mismo día del calendario que el inicio: del 15/1/2024, seis años vencen
 * el 15/1/2030. Para que venza el día anterior: `sumarDias(d, -1)`.
 */
export const diaFinalDePena = (d: Date): Date => sumarDias(d, 0);

/** 3. Fracción de día en la mitad o los dos tercios. Hoy se redondea hacia arriba. */
export const redondearFraccion = (dias: number): number => Math.ceil(dias);

/**
 * 4. Suma de la pena. Hoy los años y los meses se suman juntos, con un solo ajuste a fin de mes, y al final los días.
 * Solo cambia el resultado cuando el cómputo empieza un 29 de febrero y la pena combina años y meses: en ese caso vence un día
 * después que sumando por pasos (29/2/2024 más un año y un mes: 29/3/2025, no 28/3/2025). No hay diferencia si al sumar los
 * años se cae en otro bisiesto, o si el mes final no tiene día 29.
 * Para sumar por pasos: `sumarPlazo(sumarPlazo(inicio, { anios }), { meses, dias })`.
 */
export const sumarPena = (inicio: Date, { anios, meses, dias }: Plazo): Date => sumarPlazo(inicio, { anios, meses, dias });

export const AVISO_CRITERIOS =
  "La fecha no es definitiva: los criterios con que se calcula están por confirmar. El resultado puede variar en un día según el criterio de la sede y no sustituye la liquidación de la oficina.";
