/**
 * Valores oficiales que cambian con el tiempo: un solo sistema, con vigencia y fuente.
 * - BPC, salario mínimo, tope jubilatorio, UI y UR: en src/data/valores.json, que actualiza la tarea de los lunes.
 * - Tasas de aportes, tabla de unipersonales y recargo del BPS: acá abajo; la tarea avisa si el BPS las cambia.
 * Cada valor rige de `desde` a `hasta`. Fuera de esas fechas no hay valor: la app avisa y lo pide, nunca usa el anterior
 * por su cuenta ni estima uno. Las tasas que fija la ley sin plazo no vencen (`SIN_PLAZO`): se usan con la fecha de su última
 * revisión a la vista.
 */
import datos from "@/data/valores.json";

export interface Vigente<T> {
  desde: string; // AAAA-MM-DD, inclusive
  hasta: string; // AAAA-MM-DD, inclusive
  valor: T;
  norma: string;
  fuente: string;
  revisado?: string; // AAAA-MM-DD de la última revisión, si no tiene plazo
}

/** `hasta` de lo que la ley fija sin plazo. */
export const SIN_PLAZO = "9999-12-31";

/** Un valor tal como está en valores.json. */
export interface Dato {
  valor: number;
  desde?: string; // AAAA-MM-DD desde cuando rige
  fecha?: string; // AAAA-MM-DD del dato (UI, que cambia cada día)
  mes?: string; // AAAA-MM (UR, que cambia cada mes)
  norma: string;
  fuente: string;
  anteriores?: Dato[]; // los que rigieron antes, del más viejo al más nuevo
  proximos?: Dato[]; // ya fijados, que rigen más adelante
  serie?: Record<string, number>; // UI: los demás días guardados (AAAA-MM-DD → valor), pasados y los que el INE publica de antemano
}

export interface Valores {
  revisado: string;
  /** fuentes que fallaron o no coincidieron en la última revisión: quedó el valor anterior */
  sinConfirmar?: string[];
  bpc: Dato;
  smn: Dato;
  ui: Dato;
  ur: Dato;
  /** tope de los aportes jubilatorios, personal y patronal */
  topeJub: Dato;
}

export const VALORES = datos as Valores;

/** El valor que rige en esa fecha; null si no hay uno revisado. */
export function valorEn<T>(serie: Vigente<T>[], fecha: string): Vigente<T> | null {
  return serie.find((v) => fecha >= v.desde && fecha <= v.hasta) ?? null;
}

const diaAntes = (f: string) => new Date(Date.parse(f) - 86_400_000).toISOString().slice(0, 10);

/** BPC, salario mínimo y tope se fijan por año: cada uno rige hasta el día antes del siguiente y nunca más allá del 31/12. */
export function serieDe(d: Dato): Vigente<number>[] {
  const xs = [...(d.anteriores ?? []), d, ...(d.proximos ?? [])];
  return xs.map((x, i) => {
    const finDeAnio = `${x.desde!.slice(0, 4)}-12-31`;
    const siguiente = xs[i + 1] ? diaAntes(xs[i + 1].desde!) : finDeAnio;
    return { desde: x.desde!, hasta: siguiente < finDeAnio ? siguiente : finDeAnio, valor: x.valor, norma: x.norma, fuente: x.fuente };
  });
}

/** Base de Prestaciones y Contribuciones, en pesos. */
export const BPC = serieDe(VALORES.bpc);
/** Salario mínimo nacional mensual, en pesos. */
export const SMN = serieDe(VALORES.smn);
/** Tope de los aportes jubilatorios, en pesos por mes. */
export const TOPE_JUB = serieDe(VALORES.topeJub);

/** La UI de ese día exacto, si el INE ya la publicó y está cargada; si no, null. */
export function uiEn(fecha: string, ui: Dato = VALORES.ui): { valor: number; fecha: string } | null {
  const valor = fecha === ui.fecha ? ui.valor : ui.serie?.[fecha];
  return valor ? { valor, fecha } : null;
}

/** Tasas de FONASA personal, en %: [sin cónyuge a cargo, con cónyuge a cargo], sin y con hijos. */
export interface TasasFonasa {
  hasta25Bpc: { sinConyuge: number; conConyuge: number };
  mas25Bpc: { solo: number; hijos: number; conyuge: number; conyugeHijos: number };
}

/** Aportes de un dependiente de Industria y Comercio, en %. */
export interface TasasAportes {
  jubilatorio: number;
  frl: number;
  fonasa: TasasFonasa;
  jubilatorioPatronal: number;
  fonasaPatronal: number;
  frlPatronal: number;
}

export const APORTES: Vigente<TasasAportes>[] = [
  {
    // la más nueva de estas tasas rige desde 2019 (FRL). El Poder Ejecutivo puede subir el FRL hasta 0,125% (mismo art. 17)
    desde: "2019-01-01",
    hasta: SIN_PLAZO,
    revisado: "2026-12-31",
    valor: {
      jubilatorio: 15, // Ley 16.713 art. 181
      frl: 0.1, // Ley 19.689 art. 17: Fondo de Reconversión Laboral, 0,10% desde el 1/1/2019
      fonasa: { hasta25Bpc: { sinConyuge: 3, conConyuge: 5 }, mas25Bpc: { solo: 4.5, hijos: 6, conyuge: 6.5, conyugeHijos: 8 } }, // Ley 18.211 art. 61 lits. A a C, más 2% por cónyuge (art. 66)
      jubilatorioPatronal: 7.5, // Ley 18.083 art. 87
      fonasaPatronal: 5, // Ley 18.211 art. 61
      frlPatronal: 0.1, // Ley 19.689 art. 17
    },
    norma: "Leyes 16.713 art. 181, 18.083 art. 87, 18.211 arts. 61 y 66 (FONASA) y 19.689 art. 17 (FRL)",
    fuente: "https://www.impo.com.uy/bases/leyes/18211-2007/61",
  },
];

/**
 * Aporte patronal al Fondo de Garantía de Créditos Laborales, en %. Solo empleadores del ámbito del BPS: el art. 6 del
 * Decreto 77/019, que lo extendía a las demás cajas, fue anulado con efectos generales y absolutos (SENTENCIA_GARANTIA).
 * Si el Poder Ejecutivo lo reduce o lo suspende (mismo art. 10, inc. 3), ese tramo va como una vigencia más.
 */
export const GARANTIA: Vigente<number>[] = [
  { desde: "2019-01-01", hasta: SIN_PLAZO, revisado: "2027-01-02", valor: 0.025, norma: "Ley 19.690 art. 10", fuente: "https://www.impo.com.uy/bases/leyes/19690-2018/10" },
];
export const SENTENCIA_GARANTIA = { norma: "sentencia TCA 348/022", fuente: "https://www.impo.com.uy/bases/sentencias-tca-originales/348-2022" };

/** Escalas del IRPF y del IASS y demás tasas del T.O. 2023 (en lib/calc.ts): hasta cuándo están revisadas. */
export const ESCALAS_REVISADAS_HASTA = "2026-12-31";

export interface CategoriaUnipersonal {
  cat: string;
  bfc: number;
  gravado: number;
  /** SS 1, SS 15, SS 16, SS 17, SS 2/28/29/30 y no beneficiario del SNS (SS 9/99) */
  totales: [number, number, number, number, number, number];
}

/** BPS, Industria y Comercio: empresas unipersonales sin dependientes. Pesos por mes. */
export const UNIPERSONAL: Vigente<CategoriaUnipersonal[]>[] = [
  {
    desde: "2026-01-01",
    hasta: "2026-12-31",
    valor: [
      { cat: "1.a", bfc: 11, gravado: 20328, totales: [9502, 8833, 10394, 9725, 5143, 4594] },
      { cat: "2.a", bfc: 15, gravado: 27719, totales: [11173, 10504, 12065, 11396, 6814, 6265] },
      { cat: "3.a", bfc: 20, gravado: 36959, totales: [13261, 12592, 14153, 13484, 8902, 8353] },
      { cat: "4.a", bfc: 25, gravado: 46199, totales: [15349, 14680, 16241, 15572, 10990, 10441] },
      { cat: "5.a", bfc: 30, gravado: 55439, totales: [17437, 16768, 18329, 17660, 13078, 12529] },
      { cat: "6.a", bfc: 36, gravado: 66527, totales: [19944, 19275, 20836, 20167, 15585, 15036] },
      { cat: "7.a", bfc: 42, gravado: 77614, totales: [22449, 21780, 23341, 22672, 18090, 17541] },
      { cat: "8.a", bfc: 48, gravado: 88702, totales: [24955, 24286, 25847, 25178, 20596, 20047] },
      { cat: "9.a", bfc: 54, gravado: 99790, totales: [27461, 26792, 28353, 27684, 23102, 22553] },
      { cat: "10.a", bfc: 60, gravado: 110878, totales: [29967, 29298, 30859, 30190, 25608, 25059] },
    ],
    norma: "Tabla del BPS, vigencia enero de 2026",
    fuente: "https://www.bps.gub.uy/6665/industria-y-comercio.html",
  },
];

/**
 * Recargo por mora del BPS, en % mensual capitalizable cada cuatro meses. Es el del mes revisado: cambia, y para otros
 * períodos hay que verificarlo.
 */
export const MORA_BPS: Vigente<number>[] = [
  { desde: "2026-12-01", hasta: "2026-12-31", valor: 0.8, norma: "BPS, «Valores actuales»", fuente: "https://www.bps.gub.uy/5478/valores-actuales.html" },
];
/** Tasa anual efectiva: tres capitalizaciones de cuatro meses, en %. */
export const moraBpsAnual = (mensual: number) => Math.round((Math.pow(1 + (4 * mensual) / 100, 3) - 1) * 10_000) / 100;

/** "6,7389" / "1.948,97" / "6.864" */
export const fmtValor = (n: number, decimales = 0) =>
  n.toLocaleString("es-UY", { minimumFractionDigits: decimales, maximumFractionDigits: decimales });

const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "setiembre", "octubre", "noviembre", "diciembre"];
export const mesTexto = (aaaaMm: string) => {
  const [a, m] = aaaaMm.split("-").map(Number);
  return `${MESES[m - 1]} ${a}`;
};
export const fechaTexto = (iso: string) => iso.split("-").reverse().join("/");

// ---- control ----

const FECHA = /^\d{4}-\d{2}-\d{2}$/;
const MES = /^\d{4}-(0[1-9]|1[0-2])$/;
const RANGOS: Record<keyof Omit<Valores, "revisado" | "sinConfirmar">, [number, number, number]> = {
  // mínimo, máximo, decimales permitidos
  bpc: [4000, 20000, 0],
  smn: [15000, 80000, 0],
  ui: [5, 15, 4],
  ur: [1500, 5000, 2],
  topeJub: [150000, 800000, 0],
};

export function fuenteOficial(url: string): boolean {
  try {
    const u = new URL(url);
    if (u.protocol !== "https:") return false;
    const h = u.hostname.toLowerCase();
    return h === "gub.uy" || h.endsWith(".gub.uy") || h === "impo.com.uy" || h.endsWith(".impo.com.uy") || h === "bhu.com.uy" || h.endsWith(".bhu.com.uy");
  } catch {
    return false;
  }
}

const dias = (a: string, b: string) => (Date.parse(b) - Date.parse(a)) / 86400000;

function validarUno(nombre: keyof typeof RANGOS, v: Dato, revisado: string, errores: string[], rol: "vigente" | "proximo" | "anterior" = "vigente") {
  const esProximo = rol !== "vigente";
  const p = esProximo ? `${nombre}.${rol}` : nombre;
  const [min, max, dec] = RANGOS[nombre];
  if (typeof v?.valor !== "number" || !Number.isFinite(v.valor)) return void errores.push(`${p}: falta el valor numérico`);
  if (v.valor < min || v.valor > max) errores.push(`${p}: ${v.valor} fuera de rango (${min}–${max})`);
  if (Math.abs(Math.round(v.valor * 10 ** dec) - v.valor * 10 ** dec) > 1e-6) errores.push(`${p}: más de ${dec} decimales`);
  if (!v.norma?.trim()) errores.push(`${p}: falta la norma`);
  if (!fuenteOficial(v.fuente)) errores.push(`${p}: la fuente no es un sitio oficial (gub.uy, impo.com.uy, bhu.com.uy)`);
  if (nombre === "ui") {
    if (!v.fecha || !FECHA.test(v.fecha)) errores.push(`${p}: falta la fecha AAAA-MM-DD`);
    else if (Math.abs(dias(v.fecha, revisado)) > 45) errores.push(`${p}: la fecha ${v.fecha} está a más de 45 días de la revisión`);
  } else if (nombre === "ur") {
    if (!v.mes || !MES.test(v.mes)) errores.push(`${p}: falta el mes AAAA-MM`);
    else if (rol !== "anterior" && (dias(`${v.mes}-01`, revisado) > 120 || dias(`${v.mes}-01`, revisado) < -40)) errores.push(`${p}: el mes ${v.mes} no es reciente`);
  } else if (!v.desde || !FECHA.test(v.desde)) errores.push(`${p}: falta la fecha desde AAAA-MM-DD`);
  else if (!esProximo && v.desde > revisado) errores.push(`${p}: rige desde ${v.desde}, después de la revisión; va en "proximos"`);
  const proximos = v.proximos ?? [];
  if (!Array.isArray(proximos)) errores.push(`${p}.proximos: tiene que ser una lista`);
  else if (proximos.length) {
    if (esProximo) errores.push(`${p}: un próximo no puede tener próximos`);
    let previo = v;
    for (const [i, x] of proximos.entries()) {
      validarUno(nombre, x, revisado, errores, "proximo");
      if (x.desde && previo.desde && x.desde <= previo.desde) errores.push(`${p}.proximos[${i}]: tiene que regir después del anterior`);
      const salto = Math.abs(x.valor / previo.valor - 1);
      if (salto > 0.25) errores.push(`${p}.proximos[${i}]: cambia ${(salto * 100).toFixed(1)}% respecto del anterior, demasiado`);
      previo = x;
    }
  }
  let antes: Dato | null = null;
  for (const [i, x] of (v.anteriores ?? []).entries()) {
    validarUno(nombre, x, revisado, errores, "anterior");
    const [d, previo, vigente] = [x, antes, v].map((y) => y?.desde ?? y?.mes); // la UR va por mes
    if (previo && d && d <= previo) errores.push(`${p}.anteriores[${i}]: están desordenados`);
    if (d && vigente && d >= vigente) errores.push(`${p}.anteriores[${i}]: tiene que ser anterior al vigente`);
    antes = x;
  }
  if (v.serie !== undefined) {
    if (nombre !== "ui") errores.push(`${p}: solo la UI lleva serie`);
    else {
      if (v.fecha && v.fecha in v.serie) errores.push(`${p}.serie: repite el ${v.fecha}`);
      const [primero, ...resto] = Object.entries({ ...v.serie, [v.fecha ?? ""]: v.valor }).sort();
      let ant = primero;
      for (const [f, n] of [primero, ...resto]) {
        if (!FECHA.test(f)) errores.push(`${p}.serie: fecha ${f} inválida`);
        else if (typeof n !== "number" || n < min || n > max || Math.abs(Math.round(n * 1e4) - n * 1e4) > 1e-6) errores.push(`${p}.serie: valor ${n} del ${f} inválido`);
        else if (Math.abs(n / ant[1] - 1) > 0.005 * Math.max(1, dias(ant[0], f))) errores.push(`${p}.serie: salto raro el ${f}`);
        ant = [f, n];
      }
      if (ant[0] && v.fecha && dias(v.fecha, ant[0]) > 60) errores.push(`${p}.serie: llega demasiado lejos`);
    }
  }
}

/** Lista de problemas; vacía si el archivo está bien. */
export function validarValores(v: Valores): string[] {
  const errores: string[] = [];
  if (!v?.revisado || !FECHA.test(v.revisado)) errores.push("revisado: falta la fecha AAAA-MM-DD");
  for (const k of Object.keys(RANGOS) as (keyof typeof RANGOS)[]) {
    if (!v?.[k]) errores.push(`${k}: falta`);
    else validarUno(k, v[k], v.revisado, errores);
  }
  return errores;
}
