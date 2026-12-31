// Registro de días declarados inhábiles: lectura y cambios de estado.
import { and, eq } from "drizzle-orm";
import type { DB } from "@/db/client";
import { nonworkingDays } from "@/db/schema";
import { ALCANCES, leerFechas, type Alcance, type Declaracion } from "@/lib/inhabiles";
import { esFechaValida } from "@/lib/plazos";

/** Todas, de la más reciente a la más vieja. */
export function listDeclaraciones(db: DB): Declaracion[] {
  return db
    .select()
    .from(nonworkingDays)
    .all()
    .map((r) => ({
      id: r.id,
      fechas: r.dates,
      alcance: r.scope,
      localidad: r.city,
      sedes: r.offices ?? [],
      organo: r.issuer,
      resolucion: r.resolution,
      fechaResolucion: r.resolvedAt,
      enlace: r.sourceUrl,
      adjunto: r.attachmentUrl,
      publicado: r.publishedAt,
      estado: r.status,
      nota: r.note,
      sinCotejar: r.unverified,
    }))
    .sort((a, b) => (b.fechas[0] ?? "9").localeCompare(a.fechas[0] ?? "9")); // sin fechas identificadas: primero
}

/** Los campos tal como llegan del formulario. */
export interface DatosDeclaracion {
  id?: string;
  fechas: string;
  alcance: string;
  localidad: string;
  sedes: string;
  organo: string;
  resolucion: string;
  fechaResolucion: string;
  enlace: string;
  adjunto: string;
  publicado: string;
  nota: string;
  /** el usuario marcó que leyó la resolución: sin eso no se confirma */
  leida?: boolean;
}

const limpio = (s: string) => s.replace(/\s+/g, " ").trim();

function fechaOpcional(v: string, campo: string): string | null {
  if (!v) return null;
  if (!esFechaValida(v)) throw new Error(`La ${campo} no es una fecha válida.`);
  return v;
}

function enlaceOpcional(v: string, campo: string): string | null {
  if (!v.trim()) return null;
  const url = URL.parse(v.trim());
  if (url?.protocol !== "https:") throw new Error(`El ${campo} tiene que empezar con https://`);
  return url.href;
}

/**
 * Guarda una declaración pendiente, nueva o existente, y la confirma si `confirmar`.
 * Una confirmada o descartada no se edita: primero vuelve a pendiente.
 */
export function saveDeclaracion(db: DB, d: DatosDeclaracion, confirmar = false): string {
  if (!Object.hasOwn(ALCANCES, d.alcance)) throw new Error("Elegí el alcance.");
  const scope = d.alcance as Alcance;
  const conLugar = scope === "ciudad" || scope === "sedes";
  const city = conLugar ? limpio(d.localidad) : null;
  if (conLugar && !city) throw new Error("Falta la localidad.");
  const offices = scope === "sedes" ? d.sedes.split("\n").map(limpio).filter(Boolean) : null;
  if (offices && !offices.length) throw new Error("Falta al menos una sede, una por renglón.");
  const issuer = limpio(d.organo);
  if (!issuer) throw new Error("Falta quién lo resolvió.");
  const values = {
    dates: leerFechas(d.fechas),
    scope,
    city,
    offices,
    issuer,
    resolution: limpio(d.resolucion) || null,
    resolvedAt: fechaOpcional(d.fechaResolucion, "fecha de la resolución"),
    sourceUrl: enlaceOpcional(d.enlace, "enlace"),
    attachmentUrl: enlaceOpcional(d.adjunto, "adjunto"),
    publishedAt: fechaOpcional(d.publicado, "fecha de publicación"),
    note: d.nota.trim() || null,
    status: confirmar ? ("confirmado" as const) : ("pendiente" as const),
    confirmedAt: confirmar ? new Date() : null,
    ...(confirmar && { unverified: false }),
  };
  if (confirmar && !d.leida) throw new Error("Para confirmar, marcá que leíste la resolución.");
  if (confirmar && scope === "a_confirmar") throw new Error("No se puede confirmar sin definir el alcance.");
  if (confirmar && !values.sourceUrl && !values.note) throw new Error("Para confirmar hace falta el enlace o una nota que diga en qué se apoya.");

  if (!d.id) return db.insert(nonworkingDays).values(values).returning({ id: nonworkingDays.id }).get().id;
  const { changes } = db.update(nonworkingDays).set(values).where(and(eq(nonworkingDays.id, d.id), eq(nonworkingDays.status, "pendiente"))).run();
  if (!changes) throw new Error("Esta declaración ya no está pendiente: recargá la página.");
  return d.id;
}

/** Descarta una pendiente, o vuelve a pendiente una confirmada o descartada. Confirmar, solo con `saveDeclaracion`. */
export function setEstado(db: DB, id: string, status: "pendiente" | "descartado"): void {
  const desde = eq(nonworkingDays.id, id);
  db.update(nonworkingDays)
    .set({ status, confirmedAt: null })
    .where(status === "descartado" ? and(desde, eq(nonworkingDays.status, "pendiente")) : desde)
    .run();
}
