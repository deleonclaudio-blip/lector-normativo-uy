// Cuándo un texto bajado de IMPO conviene volver a verificarlo (`npm run check-updates`).
/** Más de 90 días desde que se bajó o verificó el texto. */
export const STALE_DAYS = 90;
export function staleDays(fetchedAt: Date | null, now = new Date()): number | null {
  if (!fetchedAt) return null;
  const days = Math.floor((now.getTime() - fetchedAt.getTime()) / 86_400_000);
  return days > STALE_DAYS ? days : null;
}
