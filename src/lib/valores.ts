// Valores que usan las calculadoras (BPC, salario mínimo, UI, UR), en un solo lugar: src/data/valores.json.
// La tarea programada de los lunes actualiza ese archivo; validarValores() lo controla en las pruebas,
// así que un valor fuera de rango o sin fuente oficial frena la publicación.
import datos from "@/data/valores.json";

export interface Valor {
  valor: number;
  desde?: string; // AAAA-MM-DD desde cuando rige
  fecha?: string; // AAAA-MM-DD del dato (UI, que cambia cada día)
  mes?: string; // AAAA-MM (UR, que cambia cada mes)
  norma: string;
  fuente: string;
  proximo?: Valor; // valor ya fijado que rige más adelante (por ejemplo, el salario mínimo de enero)
}

export interface Valores {
  revisado: string;
  bpc: Valor;
  smn: Valor;
  ui: Valor;
  ur: Valor;
}

export const VALORES = datos as Valores;

const hoyIso = () => new Date().toLocaleDateString("sv-SE", { timeZone: "America/Montevideo" });

/** El valor que rige hoy: si ya llegó la fecha del próximo, ese. */
export function vigente(v: Valor, hoy = hoyIso()): Valor {
  return v.proximo?.desde && v.proximo.desde <= hoy ? v.proximo : v;
}

export const BPC = () => vigente(VALORES.bpc).valor;
export const UI = () => vigente(VALORES.ui).valor;
export const UR = () => vigente(VALORES.ur).valor;
export const SMN = () => vigente(VALORES.smn).valor;

/** Para inputs type=number: punto decimal, sin separador de miles. */
export const paraInput = (n: number) => String(n);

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
const RANGOS: Record<keyof Omit<Valores, "revisado">, [number, number, number]> = {
  // mínimo, máximo, decimales permitidos
  bpc: [4000, 20000, 0],
  smn: [15000, 80000, 0],
  ui: [5, 15, 4],
  ur: [1500, 5000, 2],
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

function validarUno(nombre: keyof typeof RANGOS, v: Valor, revisado: string, errores: string[], esProximo = false) {
  const p = esProximo ? `${nombre}.proximo` : nombre;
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
    else if (dias(`${v.mes}-01`, revisado) > 120 || dias(`${v.mes}-01`, revisado) < -40) errores.push(`${p}: el mes ${v.mes} no es reciente`);
  } else if (!v.desde || !FECHA.test(v.desde)) errores.push(`${p}: falta la fecha desde AAAA-MM-DD`);
  else if (!esProximo && v.desde > revisado) errores.push(`${p}: rige desde ${v.desde}, después de la revisión; va en "proximo"`);
  if (v.proximo) {
    if (esProximo) errores.push(`${p}: un próximo no puede tener otro próximo`);
    else {
      validarUno(nombre, v.proximo, revisado, errores, true);
      if (v.proximo.desde && v.desde && v.proximo.desde <= v.desde) errores.push(`${p}.proximo: debe regir después del actual`);
      const salto = Math.abs(v.proximo.valor / v.valor - 1);
      if (salto > 0.25) errores.push(`${p}.proximo: cambia ${(salto * 100).toFixed(1)}% respecto del actual, demasiado`);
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
