/**
 * Días declarados inhábiles y su efecto en los plazos. Sin acceso a la base: lo usa también el navegador.
 * Solo se aplican las declaraciones confirmadas que alcanzan a la sede; el resto, como mucho, genera un aviso.
 */
import { pliegue } from "@/lib/courts";
import { calcularVencimiento, esFechaValida, type UnidadPlazo, type Vencimiento } from "@/lib/plazos";

export type Alcance = "pais" | "ciudad" | "sedes" | "a_confirmar";
export type EstadoDeclaracion = "pendiente" | "confirmado" | "descartado";

export const ALCANCES: Record<Alcance, string> = {
  pais: "Todo el país",
  ciudad: "Una ciudad",
  sedes: "Sedes determinadas",
  a_confirmar: "A confirmar",
};

export interface Declaracion {
  id: string;
  fechas: string[];
  alcance: Alcance;
  localidad: string | null;
  sedes: string[];
  organo: string;
  resolucion: string | null;
  fechaResolucion: string | null;
  enlace: string | null;
  adjunto: string | null;
  publicado: string | null;
  estado: EstadoDeclaracion;
  nota: string | null;
  /** datos sacados de la noticia o circular, sin cotejar con la resolución */
  sinCotejar: boolean;
}

/** Desde cuándo hay declaraciones cargadas: antes de esta fecha no se revisó nada. */
export const DESDE = "2026-01-01";
/** Último día en que se revisaron a mano las noticias y circulares: vale hasta la primera revisión automática. */
export const REVISADO_A_MANO = "2026-12-30";

/** Capitales departamentales; a la lista se suman las localidades que aparezcan en el registro. */
const CAPITALES = [
  "Artigas", "Canelones", "Colonia del Sacramento", "Durazno", "Florida", "Fray Bentos", "Maldonado", "Melo", "Mercedes", "Minas",
  "Montevideo", "Paysandú", "Rivera", "Rocha", "Salto", "San José de Mayo", "Tacuarembó", "Treinta y Tres", "Trinidad",
];

/** «Otra localidad» u «otra sede»: se sabe que no es ninguna de la lista, a diferencia de "" (sin elegir). */
export const OTRA = "otra";

const clave = (s: string) => pliegue(s).replace(/°/g, "º").replace(/\s+/g, " ").trim();
const igual = (a: string | null, b: string) => a !== null && clave(a) === clave(b);

function sinRepetir(xs: string[]): string[] {
  return [...new Map(xs.map((x) => [clave(x), x] as const)).values()].sort((a, b) => a.localeCompare(b, "es", { numeric: true }));
}

const vigentes = (ds: Declaracion[]) => ds.filter((d) => d.estado !== "descartado");

export function localidades(ds: Declaracion[]): string[] {
  return sinRepetir([...vigentes(ds).flatMap((d) => d.localidad ?? []), ...CAPITALES]);
}

/** Sedes de esa localidad con alguna declaración propia. */
export function sedesDe(ds: Declaracion[], localidad: string): string[] {
  return sinRepetir(vigentes(ds).filter((d) => d.alcance === "sedes" && igual(d.localidad, localidad)).flatMap((d) => d.sedes));
}

export interface Lugar {
  /** "" = sin elegir */
  localidad: string;
  sede: string;
}

/** ¿La declaración alcanza a la sede? «quizas»: falta definir el alcance, la localidad o la sede. */
export function alcanza(d: Declaracion, { localidad, sede }: Lugar): "si" | "no" | "quizas" {
  if (d.alcance === "pais") return "si";
  if (d.alcance === "a_confirmar" || !localidad) return "quizas";
  if (!igual(d.localidad, localidad)) return "no";
  if (d.alcance === "ciudad") return "si";
  if (!sede) return "quizas";
  return d.sedes.some((s) => igual(s, sede)) ? "si" : "no";
}

export interface ResultadoPlazo {
  /** con los días declarados y confirmados que alcanzan a la sede */
  con: Vencimiento;
  /** sin ningún día declarado: nunca es posterior a `con` */
  sin: Vencimiento;
  cambia: boolean;
  aplicadas: Declaracion[];
  /** no se aplicaron (pendientes, o falta localidad o sede) y podrían cambiar la fecha */
  posibles: Declaracion[];
  /** el plazo corre en parte antes de `DESDE` */
  sinRevisar: boolean;
}

export function calcularConDeclarados(notif: Date, cantidad: number, unidad: UnidadPlazo, ds: Declaracion[], lugar: Lugar): ResultadoPlazo {
  const calcular = (usar: Declaracion[]) => calcularVencimiento(notif, cantidad, unidad, new Set(usar.flatMap((d) => d.fechas)));
  const influyen = (usar: Declaracion[], v: Vencimiento) => usar.filter((d) => d.fechas.some((f) => v.declarados.includes(f)));

  const confirmadas = ds.filter((d) => d.estado === "confirmado" && alcanza(d, lugar) === "si");
  const dudosas = vigentes(ds).filter((d) => !confirmadas.includes(d) && alcanza(d, lugar) !== "no");
  const sin = calcular([]);
  const con = calcular(confirmadas);
  // todas juntas: dos declaraciones seguidas pueden mover la fecha aunque una sola no lo haga
  const conTodas = calcular([...confirmadas, ...dudosas]);
  return {
    con,
    sin,
    cambia: con.vence.getTime() !== sin.vence.getTime(),
    aplicadas: influyen(confirmadas, con),
    posibles: conTodas.vence.getTime() !== con.vence.getTime() ? influyen(dudosas, conTodas) : [],
    sinRevisar: sin.inicio.toISOString().slice(0, 10) < DESDE,
  };
}

/** «SCJ 1064/2026 y 1101/2026» → ["1064/2026", "1101/2026"] */
export const numerosDeResolucion = (s: string | null) => [...(s ?? "").matchAll(/(\d{1,4})\s*\/\s*(20\d\d)/g)].map((m) => `${Number(m[1])}/${m[2]}`);

export const aDMA = (iso: string) => iso.split("-").reverse().join("/");

/** «8/9/2026, 09/09/2026» o una por renglón → fechas ISO en orden y sin repetir. */
export function leerFechas(texto: string): string[] {
  const fechas = texto.split(/[\s,;]+/).filter(Boolean).map((t) => {
    const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(t);
    const iso = m ? `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}` : "";
    if (!esFechaValida(iso)) throw new Error(`«${t}» no es una fecha válida: escribila como día/mes/año, por ejemplo 24/12/2026.`);
    return iso;
  });
  if (!fechas.length) throw new Error("Falta al menos una fecha.");
  return [...new Set(fechas)].sort();
}

export function alcanceTexto(d: Declaracion): string {
  if (d.alcance === "ciudad") return `Ciudad de ${d.localidad}`;
  if (d.alcance === "sedes") return `${d.localidad}: ${d.sedes.join("; ")}`;
  return d.alcance === "pais" ? "Todo el país" : "Alcance a confirmar";
}

export const fechasTexto = (d: Declaracion) => d.fechas.map(aDMA).join(", ") || "Fechas sin identificar";

/** «Resolución 1598/2026, Suprema Corte de Justicia» */
export const fuenteTexto = (d: Declaracion) => (d.resolucion ? `Resolución ${d.resolucion}, ${d.organo}` : `${d.organo}, sin número de resolución`);
