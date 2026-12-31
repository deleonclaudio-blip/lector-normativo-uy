/**
 * Al arrancar el servidor: abre la base (y la actualiza si hace falta) para que las tareas de fondo
 * (fechas de encabezado, búsqueda semanal en la BJN) empiecen aunque nadie entre a la página, y revisa el portal del
 * Poder Judicial si pasaron más de 24 horas. Sin await: la app atiende enseguida.
 */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs" || process.env.NEXT_PHASE === "phase-production-build") return;
  const { getDb } = await import("./db/client");
  const db = getDb();
  if (process.env.E2E === "1") return;
  const { revisarSiHaceFalta } = await import("./lib/revision");
  setTimeout(() => {
    try {
      revisarSiHaceFalta(db).catch((err) => console.error("Revisión del portal:", err));
    } catch (err) {
      console.error("Revisión del portal:", err);
    }
  }, 5_000).unref();
}
