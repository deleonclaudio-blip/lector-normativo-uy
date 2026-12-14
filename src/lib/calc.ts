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
export function irpfCat2(salarioPesos: number, bpc: number): number {
  const trs: [number, number][] = [
    [7 * bpc, 0],
    [10 * bpc, 0.10],
    [15 * bpc, 0.15],
    [50 * bpc, 0.20],
    [100 * bpc, 0.22],
    [Infinity, 0.25],
  ];
  return brackets(salarioPesos, trs);
}

export function iassTramos(jubPesos: number, bpc: number): number {
  const trs: [number, number][] = [
    [3 * bpc, 0],
    [6 * bpc, 0.10],
    [15 * bpc, 0.20],
    [50 * bpc, 0.25],
    [Infinity, 0.30],
  ];
  return brackets(jubPesos, trs);
}
