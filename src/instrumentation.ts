/**
 * Al arrancar el servidor: abre la base (y la actualiza si hace falta) para que las tareas de fondo
 * (fechas de encabezado, búsqueda semanal en la BJN) empiecen aunque nadie entre a la página.
 */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs" || process.env.NEXT_PHASE === "phase-production-build") return;
  const { getDb } = await import("./db/client");
  getDb();
}
