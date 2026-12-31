import { pos } from "@/lib/calc";
import { esFechaValida, fecha } from "@/lib/plazos";

export interface DatosIrpfInmueble {
  precioVenta: string;
  /** valor real vigente fijado por la Dirección Nacional de Catastro: piso del valor de venta (art. 29) */
  valorCatastro: string;
  /** AAAA-MM-DD */
  fechaAdquisicion: string;
  /** AAAA-MM-DD */
  fechaVenta: string;
  /** null: sin contestar */
  esRural: boolean | null;
  /** adquirido por herencia o donación, o sin precio */
  heredadoODonado: boolean;
  costoAdquisicion: string;
  /** solo para compras anteriores a la UI: costo que la persona ya actualizó (IPC y después UI) */
  costoYaActualizado: string;
  /** ITP a cargo del vendedor: se resta solo en el criterio real */
  itp: string;
  /** UI del primer día del mes siguiente a la adquisición (art. 29) */
  uiAdquisicion: string;
  /** UI del último día del mes anterior a la venta (art. 29) */
  uiActual: string;
  /** se vende la vivienda permanente y se invoca la exoneración del art. 38 lit. L */
  esViviendaPermanente: boolean;
  /** porcentaje de la operación que corresponde a quien pide la devolución */
  porcentaje: string;
  mitadReinvertida: boolean;
  dentroDe12Meses: boolean;
  nuevaHasta1800000: boolean;
  criterio: "ficto" | "real";
}

/**
 * Condiciones de la exoneración que no están confirmadas (T.O. 2023, Título 7, art. 38 lit. L). Vacío: se cumplen las cuatro.
 * La ley dice «monto de la operación». El tope se controla como en los instructivos de la DGI de los formularios 1700 y 5700:
 * el mayor entre el precio y el valor real de Catastro, por el porcentaje de quien pide la devolución, en UI del último día del
 * mes anterior a la venta. Las otras tres condiciones las confirma la persona.
 */
export function condicionesPendientes(i: DatosIrpfInmueble): string[] {
  const catastro = pos(i.valorCatastro) || 0;
  const parte = pos(i.porcentaje) || 0;
  const monto = (Math.max(pos(i.precioVenta) || 0, catastro) * parte) / 100;
  const ui = pos(i.uiActual) || 0;
  const p: string[] = [];
  const parteValida = parte > 0 && parte <= 100;
  if (!parteValida) p.push("Indicá qué porcentaje de la operación corresponde a quien pide la devolución (hasta 100).");
  if (!ui) p.push("Falta la UI del último día del mes anterior a la venta para controlar el tope de 1.200.000 UI.");
  else if (parteValida && monto > 1_200_000 * ui) p.push("La operación supera 1.200.000 UI, según el mayor entre el precio y el valor real de Catastro.");
  else if (!catastro) p.push("Falta el valor real de Catastro para controlar el tope de 1.200.000 UI.");
  if (!i.mitadReinvertida) p.push("Falta confirmar que al menos el 50% del producido se destina a la nueva vivienda permanente.");
  if (!i.dentroDe12Meses) p.push("Falta confirmar que no pasan más de 12 meses entre las dos operaciones.");
  if (!i.nuevaHasta1800000) p.push("Falta confirmar que la nueva vivienda vale hasta 1.800.000 UI.");
  return p;
}

/** un año anterior a 1900 es una fecha a medio escribir */
const fechaValida = (v: string) => /^(19|20)/.test(v) && esFechaValida(v);

export const dmy = (iso: string) => iso.split("-").reverse().map(Number).join("/");

/**
 * Días cuya UI se usa para actualizar el costo (art. 29): el primero del mes siguiente a la adquisición y el último del mes
 * anterior a la enajenación. Null si falta la fecha.
 */
export function fechasUI(i: Pick<DatosIrpfInmueble, "fechaAdquisicion" | "fechaVenta">): { compra: string | null; venta: string | null } {
  const dia = (v: string, meses: number, d: number) => {
    if (!fechaValida(v)) return null;
    const [y, m] = v.split("-").map(Number);
    return fecha(y, m + meses, d).toISOString().slice(0, 10);
  };
  return { compra: dia(i.fechaAdquisicion, 1, 1), venta: dia(i.fechaVenta, 0, 0) };
}

/** Decreto 210/002: la UI existe desde el 1/6/2002. */
const INICIO_UI = "2002-06-01";
export const anteriorALaUI = (i: Pick<DatosIrpfInmueble, "fechaAdquisicion">) => fechaValida(i.fechaAdquisicion) && i.fechaAdquisicion < INICIO_UI;

export const AVISO_ANTERIOR_UI =
  "La compra es anterior al 1/6/2002, cuando empezó la UI. El art. 29 actualiza el costo por IPC hasta esa fecha y después por UI, y esta calculadora no tiene el IPC: el costo se ingresa ya actualizado.";

/** Motivo por el que no se puede calcular el criterio real (art. 29), o null si están todos los datos. */
export function motivoSinReal(i: DatosIrpfInmueble): string | null {
  if (!fechaValida(i.fechaAdquisicion)) return "Ingresá la fecha de adquisición: de ella depende qué UI se usa.";
  if (!fechaValida(i.fechaVenta)) return "Ingresá la fecha de venta: de ella depende qué UI se usa.";
  if (anteriorALaUI(i)) return pos(i.costoYaActualizado) ? null : "Ingresá el costo de adquisición ya actualizado.";
  const { compra, venta } = fechasUI(i);
  if (compra! > venta!)
    return `La compra y la venta son demasiado cercanas: la UI de la compra sería la del ${dmy(compra!)} y la de la venta, la del ${dmy(venta!)}, que es anterior. El costo no se puede actualizar con la regla del art. 29.`;
  if (!pos(i.costoAdquisicion)) return "Ingresá el costo de adquisición: sin él no se puede calcular la renta.";
  if (!pos(i.uiAdquisicion) || !pos(i.uiActual)) return "Completá la UI";
  return null;
}

/** Motivo por el que no hay resultado con el criterio elegido, o null. */
export function motivoSinCalculo(i: DatosIrpfInmueble): string | null {
  if (ventaAnterior(i)) return "La fecha de venta es anterior a la de adquisición: revisalas.";
  return i.criterio === "ficto" ? motivoSinFicto(i) : motivoSinReal(i);
}
const ventaAnterior = (i: DatosIrpfInmueble) => fechaValida(i.fechaAdquisicion) && fechaValida(i.fechaVenta) && i.fechaVenta < i.fechaAdquisicion;

/** T.O. 2023, Título 7, art. 29: el ficto es solo para lo adquirido antes de esta fecha. */
const INICIO_IRPF = "2007-07-01";

export const AVISO_RURAL =
  "Los inmuebles rurales adquiridos antes del 1/7/2007 tienen una fórmula ficta propia (IMIPVIR), que esta calculadora no hace: usá el simulador de la DGI.";

/** Motivo por el que no se puede calcular el ficto del 15% (art. 29), o null si corresponde. */
export function motivoSinFicto(i: Pick<DatosIrpfInmueble, "fechaAdquisicion" | "esRural">): string | null {
  if (!fechaValida(i.fechaAdquisicion)) return "Ingresá la fecha de adquisición: sin ella no se puede calcular el ficto.";
  if (i.fechaAdquisicion >= INICIO_IRPF)
    return "Solo corresponde el criterio real: el ficto es para inmuebles adquiridos antes del 1/7/2007 (T.O. 2023, Título 7, art. 29).";
  if (i.esRural === null) return "Indicá si el inmueble es rural: el ficto del 15% es solo para los no rurales.";
  return i.esRural ? AVISO_RURAL : null;
}

export function irpfInmueble(i: DatosIrpfInmueble) {
  const pv = pos(i.precioVenta) || 0;
  if (!pv || ventaAnterior(i)) return null;
  const pendientes = i.esViviendaPermanente ? condicionesPendientes(i) : [];
  const exonerado = i.esViviendaPermanente && !pendientes.length;
  if (motivoSinCalculo(i) && !exonerado) return null;
  const permiteFicto = !motivoSinFicto(i);
  const permiteReal = !motivoSinReal(i);

  // En los dos criterios el valor considerado no puede ser inferior al valor real de Catastro (art. 29)
  const catastro = pos(i.valorCatastro) || 0;
  const valorVenta = Math.max(pv, catastro);

  // Ficto (T.O. 2023, Título 7, art. 29): 15%, solo inmuebles no rurales adquiridos antes del 1/7/2007. Tasa 12% (art. 37)
  const baseFicto = permiteFicto ? valorVenta * 0.15 : 0;
  const impFicto = baseFicto * 0.12;

  // Real (art. 29): valor de venta menos costo fiscal actualizado y el ITP del vendedor (no incluye mejoras documentadas)
  const itp = pos(i.itp) || 0;
  const costoActualizado = !permiteReal ? 0 : anteriorALaUI(i) ? pos(i.costoYaActualizado) : pos(i.costoAdquisicion) * (pos(i.uiActual) / pos(i.uiAdquisicion));
  const gananciaReal = permiteReal ? Math.max(0, valorVenta - costoActualizado - itp) : 0;
  const impReal = gananciaReal * 0.12;

  const impFinal = exonerado ? 0 : (i.criterio === "ficto" ? impFicto : impReal);

  return { valorVenta, usaCatastro: catastro > pv, faltaCatastro: !catastro, baseFicto, impFicto, costoActualizado, itp, faltaItp: Number.isNaN(pos(i.itp)), gananciaReal, impReal, impFinal, exonerado, pendientes };
}
