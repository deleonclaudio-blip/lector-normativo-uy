import { pos } from "@/lib/calc";

export interface DatosComision { precio: string; tipo: "venta" | "arrendamiento"; pct: string; }

export function comisionInmobiliaria(i: DatosComision) {
  const p = pos(i.precio) || 0;
  const ingresado = pos(i.pct);
  // vacío: el porcentaje habitual que muestra el campo; un 0 escrito es 0
  const pct = (Number.isNaN(ingresado) ? (i.tipo === "venta" ? 3 : 5) : ingresado) / 100;
  if (!p) return null;

  // Venta: el porcentaje es por parte (usual 3% vendedor + 3% comprador)
  // Arrendamiento: el porcentaje es sobre los doce alquileres del primer año, a medias entre las partes
  const comisionTotal = i.tipo === "venta" ? p * pct * 2 : p * 12 * pct;
  const porParte = comisionTotal / 2;
  const iva = comisionTotal * 0.22;
  const totalConIva = comisionTotal + iva;

  return { comisionTotal, porParte, iva, totalConIva };
}
