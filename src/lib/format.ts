const dateFmt = new Intl.DateTimeFormat("es-UY", { day: "numeric", month: "long", year: "numeric" });

/** Fecha civil "AAAA-MM-DD" (promulgación, publicación) → "19 de diciembre de 2014". */
export function formatCivilDate(iso: string | null): string | null {
  if (!iso) return null;
  const [y, m, d] = iso.split("-").map(Number);
  return dateFmt.format(new Date(Date.UTC(y, m - 1, d, 12)));
}

/** Instante (fecha de corte) → fecha en hora de Montevideo. */
// crear un Intl.DateTimeFormat es caro: uno solo para toda la app
const instantFmt = new Intl.DateTimeFormat("es-UY", { dateStyle: "long", timeZone: "America/Montevideo" });

export function formatInstant(date: Date | null): string | null {
  if (!date) return null;
  return instantFmt.format(date);
}
