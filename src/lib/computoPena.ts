/**
 * Cómputo de pena y libertad anticipada. Textos verificados en IMPO el 28/12/2026:
 * CPP 1980 arts. 321 y 328; CPP 2017 arts. 16, 291, 298, 301 bis, 301 ter y 402; CP arts. 15, 68, 69 y 92.
 * La pena se liquida por calendario y la preventiva se descuenta un día por un día. Las fracciones se calculan sobre los días
 * reales entre el inicio y el vencimiento, no sobre el saldo. Los criterios por confirmar están en criteriosPena.ts.
 */
import { diaFinalDePena, redondearFraccion, sumarPena, ultimoDiaDelPeriodo } from "@/lib/criteriosPena";
import { sumarDias } from "@/lib/fechas";

export type Regimen = "1980" | "2017";
export type EspeciePena = "prision" | "penitenciaria";

/** Período de preventiva, con fechas AAAA-MM-DD */
export interface Periodo { desde: string; hasta: string }

export interface DatosPena {
  regimen: Regimen;
  especie: EspeciePena;
  anios: number;
  meses: number;
  dias: number;
  /** la privación de libertad fue continua desde la detención */
  continua: boolean;
  /** fechas AAAA-MM-DD; vacío si no hay dato */
  fechaDetencion: string;
  /** solo para mostrar la preventiva ya incluida en una detención continua */
  fechaSentencia: string;
  /** sin continuidad: desde cuándo se cumple la pena, y la preventiva a descontar como número o como períodos */
  fechaCumplimiento: string;
  diasPreventiva: number;
  periodos: Periodo[] | null;
  /** id de DELITOS_EXCLUIDOS, o vacío si el delito no está en la lista */
  delito: string;
  tentativa: boolean;
  /** reiteración o reincidencia (art. 301 ter) */
  reiteracion: boolean;
  /** solo con reiteración o reincidencia */
  fechaPrimerHecho: string;
  /** el hecho o, con reiteración o reincidencia, el último */
  fechaHecho: string;
  /** la sentencia impuso medidas de seguridad eliminativas (CP art. 92); no se deduce del delito */
  eliminativas: boolean;
  hoy: string;
}

export interface Hito {
  id: "cualquier-tiempo" | "mitad" | "dos-tercios";
  label: string;
  norma: string;
  /** null: no depende de una fecha */
  fecha: Date | null;
  cumplida: boolean;
  /** se muestra junto a la fecha, con la misma visibilidad */
  nota?: string;
}

/** Día en que cada ley fue obligatoria: diez días después de publicada, salvo la Ley 19.924 (art. 3: 1/1/2021). */
const LEY_19653 = "2018-09-06"; // publicada el 27/8/2018
const LEY_19889 = "2020-07-24"; // publicada el 14/7/2020
const LEY_19924 = "2021-01-01";

export interface DelitoExcluido {
  id: string;
  label: string;
  /** excluido siempre (CPP 2017 art. 301 bis) */
  bis?: { lit: string; desde: string };
  /** literal del art. 301 ter: excluido solo con reiteración o reincidencia (Ley 19.653 art. 11) */
  ter?: string;
}

/** Delitos sin libertad anticipada. El literal i) del 301 bis (medidas eliminativas) se marca aparte. */
export const DELITOS_EXCLUIDOS: DelitoExcluido[] = [
  { id: "violacion", label: "Violación (CP 272)", bis: { lit: "a", desde: LEY_19653 } },
  { id: "abuso-sexual", label: "Abuso sexual (CP 272 bis)", bis: { lit: "b", desde: LEY_19653 } },
  { id: "abuso-sexual-agravado", label: "Abuso sexual especialmente agravado (CP 272 ter)", bis: { lit: "c", desde: LEY_19653 } },
  { id: "atentado-pudor", label: "Atentado violento al pudor (CP 273)", bis: { lit: "d", desde: LEY_19653 } },
  { id: "abuso-sin-contacto", label: "Abuso sexual sin contacto corporal (CP 273 bis)", bis: { lit: "e", desde: LEY_19653 } },
  { id: "secuestro", label: "Secuestro (CP 346)", bis: { lit: "f", desde: LEY_19653 } },
  { id: "homicidio-agravado", label: "Homicidio agravado (CP 311 y 312)", bis: { lit: "g", desde: LEY_19653 } },
  { id: "ley-18026", label: "Crímenes y delitos de la Ley 18.026", bis: { lit: "h", desde: LEY_19653 } },
  { id: "rapina", label: "Rapiña (CP 344)", bis: { lit: "j", desde: LEY_19889 }, ter: "d" },
  { id: "copamiento", label: "Rapiña con privación de libertad, copamiento (CP 344 bis)", bis: { lit: "k", desde: LEY_19889 }, ter: "e" },
  { id: "extorsion", label: "Extorsión (CP 345)", bis: { lit: "l", desde: LEY_19889 }, ter: "f" },
  { id: "ley-17815", label: "Delitos de la Ley 17.815", bis: { lit: "m", desde: LEY_19924 } },
  { id: "estupefacientes", label: "Estupefacientes (Decreto-Ley 14.294)", bis: { lit: "n", desde: LEY_19924 }, ter: "h" },
  { id: "homicidio", label: "Homicidio (CP 310)", ter: "g" },
  { id: "lesiones-graves", label: "Lesiones graves con peligro de vida (CP 317 num. 1)", ter: "a" },
  { id: "lesiones-gravisimas", label: "Lesiones gravísimas (CP 318)", ter: "b" },
  { id: "hurto-agravado", label: "Hurto agravado (CP 341)", ter: "c" },
  { id: "ley-19574", label: "Delitos de la Ley 19.574 (lavado de activos)", ter: "i" },
];

const aFecha = (iso: string) => new Date(iso + "T12:00:00");
const dmy = (iso: string) => iso.split("-").reverse().map(Number).join("/");

const diasEntre = (a: Date, b: Date) => Math.round((b.getTime() - a.getTime()) / 86400000);

/** Días de cada período, sin contar dos veces ninguno ni los que ya son de cumplimiento de la pena. */
function contarPeriodos(periodos: Periodo[], cumplimiento: Date) {
  let libre: Date | null = null; // primer día todavía no contado
  return [...periodos].sort((a, b) => a.desde.localeCompare(b.desde)).map((p) => {
    const desde = aFecha(p.desde);
    const hasta = ultimoDiaDelPeriodo(aFecha(p.hasta));
    const primero = libre && libre > desde ? libre : desde;
    const ultimo = hasta < cumplimiento ? hasta : sumarDias(cumplimiento, -1);
    const dias = Math.max(0, diasEntre(primero, ultimo) + 1);
    if (dias) libre = sumarDias(ultimo, 1);
    return { ...p, dias };
  });
}

/** Qué falta o está mal en los datos de la liquidación; null si se puede calcular. */
export function errorDatos(i: DatosPena): string | null {
  if (![i.anios, i.meses, i.dias, i.diasPreventiva].every((n) => Number.isInteger(n) && n >= 0)) return "Usá números enteros para la pena y los días de preventiva.";
  if (!i.anios && !i.meses && !i.dias) return "Ingresá la pena.";
  if (i.continua) return i.fechaDetencion ? null : "Ingresá la fecha de detención.";
  if (!i.fechaCumplimiento) return "Ingresá la fecha desde la que se cumple la pena.";
  for (const p of i.periodos ?? []) {
    if (!p.desde || !p.hasta) return "Cada período de preventiva necesita fecha de inicio y de fin.";
    if (p.hasta < p.desde) return `El período que empieza el ${dmy(p.desde)} termina antes de empezar: revisá las fechas.`;
  }
  return null;
}

/** La pena como fue impuesta, sin convertirla. */
function penaTexto({ anios, meses, dias }: DatosPena): string {
  const partes = [[anios, "año", "años"], [meses, "mes", "meses"], [dias, "día", "días"]] as const;
  const t = partes.filter(([n]) => n).map(([n, uno, varios]) => `${n} ${n === 1 ? uno : varios}`);
  return t.length > 1 ? `${t.slice(0, -1).join(", ")} y ${t[t.length - 1]}` : t[0]!;
}

const NOTA_CP_69 =
  "El CP art. 69 prevé otra proporción para penitenciaría, pero la SCJ, en la sentencia 174/2016, entendió que el CPP 1980 art. 321 derogó tácitamente esa parte. El CPP 2017 art. 291 a) también descuenta uno por uno.";
const NOTA_OTROS_DESCUENTOS =
  "El CPP 2017 art. 291 b), c) y d) prevé otros descuentos (ciertas medidas cautelares, trabajo y estudio) que esta calculadora no incluye.";

const TEMPORAL =
  "La aplicación temporal es discutible (CPP 2017 art. 16 y CP art. 15) y puede importar cuándo empezó la investigación o el proceso. La fecha de abajo supone que la exclusión no se aplica.";

/** Cómo juega una exclusión según la fecha del hecho (o del primero y el último). */
function exclusion(norma: string, desde: string, fechas: string[], tentativa: boolean): { estado: "excluye" | "falta-fecha" | "discutible"; avisos: string[] } {
  if (fechas.some((f) => !f)) {
    const cual = fechas.length > 1 ? "del primer y del último hecho" : "del hecho";
    return { estado: "falta-fecha", avisos: [`Ingresá la fecha ${cual}: ${norma} rige desde el ${dmy(desde)}.`] };
  }
  const avisos: string[] = [];
  const posteriores = fechas.filter((f) => f >= desde).length;
  if (posteriores === 0) avisos.push(`Hecho anterior a la vigencia de ${norma} (${dmy(desde)}). ${TEMPORAL}`);
  else if (posteriores < fechas.length) avisos.push(`Hay hechos anteriores y posteriores a la vigencia de ${norma} (${dmy(desde)}), y la norma no dice cuál cuenta. ${TEMPORAL}`);
  if (tentativa) avisos.push(`Tentativa: se discute si ${norma} alcanza al delito tentado. La fecha de abajo supone que no.`);
  if (avisos.length) return { estado: "discutible", avisos };
  return { estado: "excluye", avisos: [`Sin libertad anticipada: delito excluido por ${norma}, vigente desde el ${dmy(desde)}.`] };
}

export function computoPena(i: DatosPena) {
  if (errorDatos(i)) return null;

  // Con privación continua el inicio es la detención y la preventiva ya está adentro: no se resta además.
  const base = aFecha(i.continua ? i.fechaDetencion : i.fechaCumplimiento);
  const periodos = !i.continua && i.periodos ? contarPeriodos(i.periodos, base) : [];
  const descuento = i.continua ? 0 : i.periodos ? periodos.reduce((t, p) => t + p.dias, 0) : i.diasPreventiva;
  const inicio = sumarDias(base, -descuento);
  const vence = sumarPena(inicio, i);
  const diasTotales = diasEntre(inicio, vence);
  if (!Number.isFinite(diasTotales)) return null; // fechas fuera de rango
  const preventiva = {
    total: i.continua ? (i.fechaSentencia > i.fechaDetencion ? diasEntre(base, aFecha(i.fechaSentencia)) : 0) : descuento,
    incluida: i.continua,
    periodos,
  };

  const hoy = i.hoy ? aFecha(i.hoy) : null;
  const alCumplir = (dias: number) => {
    const fecha = diaFinalDePena(sumarDias(inicio, dias));
    return { fecha, cumplida: !!hoy && fecha <= hoy };
  };

  const mitad = (norma: string): Hito => ({ id: "mitad", label: "1/2 de la pena: puede pedirse la libertad anticipada", norma, ...alCumplir(redondearFraccion(diasTotales / 2)) });
  const dosTercios = (label: string, norma: string): Hito => ({ id: "dos-tercios", label, norma, ...alCumplir(redondearFraccion((diasTotales * 2) / 3)) });
  const cualquierTiempo = (norma: string): Hito => ({ id: "cualquier-tiempo", label: "Libertad anticipada: puede pedirse sea cual fuere el tiempo de reclusión", norma, fecha: null, cumplida: true });

  const avisos: string[] = [];
  const avisosPreventiva: string[] = [];
  if (i.continua && i.fechaSentencia && i.fechaSentencia < i.fechaDetencion) {
    avisosPreventiva.push(`Las fechas están invertidas: la sentencia (${dmy(i.fechaSentencia)}) es anterior a la detención (${dmy(i.fechaDetencion)}). Por eso la preventiva figura en 0 días: revisalas.`);
  }
  for (const p of periodos) {
    if (p.desde >= i.fechaCumplimiento) {
      avisosPreventiva.push(`El período del ${dmy(p.desde)} al ${dmy(p.hasta)} cuenta 0 días de preventiva: empieza cuando la pena ya se estaba cumpliendo (desde el ${dmy(i.fechaCumplimiento)}), y esos días ya cuentan como pena.`);
    }
  }
  if (preventiva.total >= diasTotales) {
    const cumplida = diaFinalDePena(vence).toLocaleDateString("es-UY", { day: "numeric", month: "numeric", year: "numeric" });
    avisosPreventiva.push(`La preventiva (${preventiva.total} días) cubre toda la pena (${diasTotales} días): la pena se cumplió el ${cumplida}.${i.continua ? "" : " Esa fecha surge de descontar la preventiva hacia atrás desde el inicio del cumplimiento."}`);
  }
  const mesesPena = i.anios * 12 + i.meses;
  const pasa = (tope: number) => mesesPena > tope || (mesesPena === tope && i.dias > 0);
  if (i.especie === "prision" ? mesesPena < 3 || pasa(24) : mesesPena < 24 || pasa(360)) {
    avisos.push("La duración no corresponde a la especie elegida: la prisión va de 3 a 24 meses y la penitenciaría, de 2 a 30 años (CP art. 68).");
  }

  let hitos: Hito[] = [];
  let excluido = false;

  if (i.regimen === "1980") {
    hitos = [
      i.especie === "prision" ? cualquierTiempo("CPP 1980 art. 328 num. 2") : mitad("CPP 1980 art. 328 num. 1"),
      dosTercios("2/3 de la pena: se concede, salvo negativa por resolución fundada", "CPP 1980 art. 328 num. 3"),
    ];
  } else {
    const d = DELITOS_EXCLUIDOS.find((x) => x.id === i.delito);
    const exclusiones = [];
    if (d?.bis) exclusiones.push(exclusion(`CPP 2017 art. 301 bis ${d.bis.lit})`, d.bis.desde, [i.fechaHecho], i.tentativa));
    if (d?.ter && i.reiteracion) exclusiones.push(exclusion(`CPP 2017 art. 301 ter ${d.ter}), por reiteración o reincidencia`, LEY_19653, [i.fechaPrimerHecho, i.fechaHecho], i.tentativa));
    // literal i): en penitenciaría choca con el art. 298.4 c), y se muestran las dos normas sin elegir una.
    // La regla de los 2/3 ya estaba en el texto original (298.3 c): la Ley 19.889 la reprodujo.
    const conflicto = i.eliminativas && i.especie === "penitenciaria";
    const literalI = i.eliminativas ? exclusion("CPP 2017 art. 301 bis i)", LEY_19653, [i.fechaHecho], false) : null;
    if (literalI && !conflicto) exclusiones.push(literalI);
    excluido = exclusiones.some((x) => x.estado === "excluye");
    // si una exclusión se aplica, las dudas sobre la otra ya no cambian el resultado
    avisos.push(...exclusiones.filter((x) => !excluido || x.estado === "excluye").flatMap((x) => x.avisos));
    if (conflicto) {
      if (literalI!.estado !== "excluye") avisos.push(...literalI!.avisos);
      hitos = [{
        ...dosTercios("2/3 de la pena", "CPP 2017 art. 298.4 c)"),
        nota: "El art. 298.4 c) prevé el beneficio en este caso, pero el art. 301 bis i) lo excluye. Su aplicación es discutible",
      }];
    } else if (!excluido && !exclusiones.some((x) => x.estado === "falta-fecha")) {
      hitos = [i.especie === "prision" ? cualquierTiempo("CPP 2017 art. 298.4 a)") : mitad("CPP 2017 art. 298.4 b)")];
    }
  }

  const notas = i.especie === "penitenciaria" ? [NOTA_CP_69, NOTA_OTROS_DESCUENTOS] : [NOTA_OTROS_DESCUENTOS];
  return { pena: penaTexto(i), inicio, diasTotales, preventiva, hitos, avisos, avisosPreventiva, notas, excluido, fin: alCumplir(diasTotales) };
}
