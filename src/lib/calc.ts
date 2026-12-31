import type { TasasFonasa } from "@/lib/valores";

export function fmt(n: number): string {
  return new Intl.NumberFormat("es-UY", {
    style: "currency",
    currency: "UYU",
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(n);
}

export function fmtN(n: number, dec = 2): string {
  return n.toLocaleString("es-UY", { minimumFractionDigits: dec, maximumFractionDigits: dec });
}

export function monthDiff(from: Date, to: Date): number {
  return (to.getFullYear() - from.getFullYear()) * 12 + (to.getMonth() - from.getMonth());
}

/** Aplica tramos progresivos: [[límite_superior_excl, tasa], ...] en la misma unidad que base */
export function brackets(base: number, trs: [number, number][]): number {
  let tax = 0;
  let prev = 0;
  for (const [lim, rate] of trs) {
    if (base <= prev) break;
    tax += (Math.min(base, lim) - prev) * rate;
    prev = lim;
    if (base <= lim) break;
  }
  return tax;
}

/** Convierte tramos expresados en BPC/mes a pesos y aplica al salario mensual */
// ── IRPF e IASS ──────────────────────────────────────────────────────────────
// Texto verificado en IMPO (T.O. 2023 de la DGI y Decreto 148/007), diciembre de 2026.
// Las escalas legales son anuales; para un mes se usan divididas entre 12.

/**
 * Escala del IRPF de rentas del trabajo (T.O. 2023, Título 7, art. 48 lit. A), en BPC por mes:
 * hasta 7 exento · 7–10 10% · 10–15 15% · 15–30 24% · 30–50 25% · 50–75 27% · 75–115 31% · más de 115 36%.
 * Devuelve el impuesto ANTES de deducciones.
 */
export function irpfCat2(rentaMensual: number, bpc: number): number {
  const trs: [number, number][] = [
    [7 * bpc, 0],
    [10 * bpc, 0.10],
    [15 * bpc, 0.15],
    [30 * bpc, 0.24],
    [50 * bpc, 0.25],
    [75 * bpc, 0.27],
    [115 * bpc, 0.31],
    [Infinity, 0.36],
  ];
  return brackets(rentaMensual, trs);
}

/** Tasa de las deducciones (T.O. 2023, Título 7, art. 49): 14% con ingresos de hasta 180 BPC al año (15 por mes), 8% por encima. */
export function tasaDeducciones(nominalMensual: number, bpc: number): number {
  return nominalMensual <= 15 * bpc ? 0.14 : 0.08;
}

/** Deducción por hijos (art. 49 lit. D): 20 BPC al año por hijo, el doble con discapacidad grave. En pesos por mes. */
export function deduccionHijosMensual(hijos: number, hijosDiscapacidad: number, bpc: number): number {
  return ((Math.max(0, hijos) * 20 + Math.max(0, hijosDiscapacidad) * 40) * bpc) / 12;
}

/**
 * FONASA personal, en fracción: la tasa depende de si la remuneración supera 2,5 BPC y de la situación familiar.
 * Las tasas (en %) salen de lib/valores.ts, según la fecha.
 */
export function tasaFonasaPersonal(nominalMensual: number, bpc: number, conyuge: boolean, conHijos: boolean, t: TasasFonasa): number {
  const { hasta25Bpc: a, mas25Bpc: b } = t;
  if (nominalMensual <= 2.5 * bpc) return (conyuge ? a.conConyuge : a.sinConyuge) / 100;
  if (conyuge) return (conHijos ? b.conyugeHijos : b.conyuge) / 100;
  return (conHijos ? b.hijos : b.solo) / 100;
}

/**
 * Retención mensual de IRPF de un dependiente (anticipo, Decreto 148/007 art. 60):
 * - si el sueldo supera 10 BPC, la parte gravada se incrementa un 6%;
 * - se aplica la escala;
 * - se resta la tasa de deducciones (14% u 8%) aplicada a aportes personales + hijos.
 * No contempla aguinaldo ni salario vacacional (van a tasa proporcional), ni otras deducciones (Fondo de Solidaridad, vivienda).
 */
export function irpfDependienteMensual(o: { nominal: number; bpc: number; aportesPersonales: number; hijos?: number; hijosDiscapacidad?: number }): {
  base: number;
  impuestoEscala: number;
  deducciones: number;
  tasaDeduccion: number;
  irpf: number;
} {
  const base = o.nominal > 10 * o.bpc ? o.nominal * 1.06 : o.nominal;
  const impuestoEscala = irpfCat2(base, o.bpc);
  const deducciones = o.aportesPersonales + deduccionHijosMensual(o.hijos ?? 0, o.hijosDiscapacidad ?? 0, o.bpc);
  const tasaDeduccion = tasaDeducciones(o.nominal, o.bpc);
  const irpf = Math.max(0, impuestoEscala - deducciones * tasaDeduccion);
  return { base, impuestoEscala, deducciones, tasaDeduccion, irpf };
}

/**
 * IASS (T.O. 2023, Título 12, art. 8), escala anual en BPC: hasta 108 exento · 108–180 6% (desde 2025) ·
 * 180–600 24% · más de 600 30%. Por mes: hasta 9 BPC exento · 9–15 6% · 15–50 24% · más de 50 30%.
 */
export const IASS_TRAMOS_MENSUALES: Array<{ hasta: number; tasa: number }> = [
  { hasta: 9, tasa: 0 },
  { hasta: 15, tasa: 0.06 },
  { hasta: 50, tasa: 0.24 },
  { hasta: Infinity, tasa: 0.30 },
];

export function iassTramos(jubPesos: number, bpc: number): number {
  return brackets(jubPesos, IASS_TRAMOS_MENSUALES.map((t) => [t.hasta * bpc, t.tasa] as [number, number]));
}

/**
 * Lee un número ingresado por el usuario para montos, cantidades o tasas que no pueden ser negativos.
 * Un valor negativo se trata como inválido (NaN), igual que un campo vacío, para que la calculadora
 * pida datos en lugar de mostrar resultados sin sentido.
 */
export function pos(v: string): number {
  const n = parseFloat(v);
  return n < 0 ? NaN : n;
}

/** Fecha de hoy (hora local del navegador) en formato AAAA-MM-DD. */
export function hoyLocal(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
