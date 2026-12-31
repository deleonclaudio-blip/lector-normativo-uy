/**
 * Plazos de prescripción y caducidad. Cada fila se cotejó con el texto de IMPO en la fecha de `verificado`.
 * Las decisiones sobre dudas jurídicas (transiciones, clasificación, alcance) están anotadas en cada caso.
 */
import { sumarPlazo } from "@/lib/fechas";
import { esFeria, esHabil, esTurismo, esFechaValida, fecha as fechaUTC } from "@/lib/plazos";

export type Naturaleza = "prescripcion" | "caducidad" | "sin-calificar";

export const NATURALEZAS: Record<Naturaleza, string> = {
  prescripcion: "Prescripción",
  caducidad: "Caducidad",
  "sin-calificar": "Extinción, sin calificar por la ley",
};

export interface Accion {
  id: string;
  naturaleza: Naturaleza;
  grupo: string;
  label: string;
  anios?: number;
  meses?: number;
  dias?: number;
  /** desde cuándo se cuenta, según la norma */
  desde: string;
  fuente: string;
  url: string;
  verificado: string;
  nota?: string;
  /** advertencias que se muestran siempre, en forma destacada */
  avisos?: string[];
  /** si el inicio depende de la causa, hay que elegirla */
  causas?: Array<{ id: string; label: string; desde: string }>;
}

const V = "2026-12-28";
const IMPO = "https://www.impo.com.uy/bases/";
const CC = IMPO + "codigo-civil/16603-1994/";
const CP = IMPO + "codigo-penal/9155-1933/";
const CCA = IMPO + "codigo-contencioso-administrativo/20333-2024/";

const DESDE_DELITO = "consumación del delito";
const NOTA_DELITO =
  "Inicio según el art. 119 CP: en la tentativa, cuando se suspendió la ejecución; en los delitos continuados, el último hecho; en los permanentes, el cese. Hay regla especial para delitos sexuales contra niños, niñas y adolescentes.";
const INTERRUPCION_LABORAL = "El plazo se interrumpe con la solicitud de audiencia de conciliación ante el MTSS (art. 3) y con la demanda u otra gestión judicial para cobrar (art. 4).";
const SIN_CALIFICAR = "La ley no lo califica como prescripción ni caducidad. De eso puede depender si se interrumpe o se suspende.";
const AVISOS_VICIOS = [SIN_CALIFICAR, "La venta de animales y ganados tiene el plazo de su ley especial (CC art. 1727)."];

export const ACCIONES: Accion[] = [
  { id: "personal", naturaleza: "prescripcion", grupo: "Civil", label: "Acción personal ordinaria", anios: 10, desde: "día en que la deuda es exigible", fuente: "CC art. 1216 (red. Ley 19.889 art. 463)", url: CC + "1216", verificado: V, nota: "Salvo plazos de leyes especiales. La vía ejecutiva por acción personal prescribe a los cinco años (art. 1217)." },
  { id: "extracontractual", naturaleza: "prescripcion", grupo: "Civil", label: "Responsabilidad extracontractual", anios: 4, desde: "perpetración del hecho ilícito", fuente: "CC art. 1332", url: CC + "1332", verificado: V },
  { id: "letra", naturaleza: "prescripcion", grupo: "Títulos valores", label: "Letra de cambio, contra el aceptante", anios: 3, desde: "vencimiento de la letra", fuente: "Decreto-Ley 14.701 art. 116", url: IMPO + "decretos-ley/14701-1977/116", verificado: V, nota: "Contra endosantes y librador es un año desde el protesto (o el vencimiento, si no es protestable); entre endosantes, seis meses. A vales, pagarés y conformes se les aplica en lo pertinente (art. 125)." },
  { id: "cheque-tenedor", naturaleza: "prescripcion", grupo: "Títulos valores", label: "Cheque: tenedor contra librador y endosantes", meses: 6, desde: "vencimiento del plazo de presentación al cobro", fuente: "Decreto-Ley 14.412 art. 68", url: IMPO + "decretos-ley/14412-1975/68", verificado: V, nota: "El plazo de presentación es, en general, de 15 días en la misma plaza y 30 entre plazas distintas (art. 29)." },
  { id: "cheque-endosante", naturaleza: "prescripcion", grupo: "Títulos valores", label: "Cheque: endosante contra librador u otros endosantes", meses: 6, desde: "día en que el endosante reembolsó el importe", fuente: "Decreto-Ley 14.412 art. 68", url: IMPO + "decretos-ley/14412-1975/68", verificado: V },
  { id: "laboral-cese", naturaleza: "prescripcion", grupo: "Laboral", label: "Acciones laborales, desde el cese", anios: 1, desde: "cese de la relación laboral (corre desde el día siguiente)", fuente: "Ley 18.091 art. 1", url: IMPO + "leyes/18091-2007/1", verificado: V, avisos: ["Además, cada crédito prescribe a los cinco años desde que fue exigible (art. 2): controlá los dos plazos.", INTERRUPCION_LABORAL] },
  { id: "laboral-credito", naturaleza: "prescripcion", grupo: "Laboral", label: "Créditos laborales, desde que son exigibles", anios: 5, desde: "día en que el crédito pudo exigirse", fuente: "Ley 18.091 art. 2", url: IMPO + "leyes/18091-2007/2", verificado: V, avisos: ["Además, la acción prescribe en un año desde el día siguiente al cese (art. 1): controlá los dos plazos.", INTERRUPCION_LABORAL] },
  { id: "accidente", naturaleza: "prescripcion", grupo: "Laboral", label: "Accidente de trabajo: obligaciones de la Ley 16.074 (art. 66)", anios: 10, desde: "día en que la obligación se hizo exigible (puede no coincidir con el accidente)", fuente: "Ley 16.074 art. 66", url: IMPO + "leyes/16074-1989/66", verificado: V, avisos: ["No incluye la acción contra el empleador por dolo o culpa grave (art. 7) ni otros reclamos de daños. Su plazo puede ser menor: verificalo aparte.", "Los recursos administrativos o jurisdiccionales del interesado suspenden el plazo (art. 66): la fecha no lo contempla."] },
  { id: "penal-20", naturaleza: "prescripcion", grupo: "Penal", label: "Penitenciaría, máximo de más de 20 años", anios: 20, desde: DESDE_DELITO, fuente: "CP art. 117 num. 1 lit. a", url: CP + "117", verificado: V, nota: NOTA_DELITO },
  { id: "penal-15", naturaleza: "prescripcion", grupo: "Penal", label: "Penitenciaría, máximo de más de 10 hasta 20 años", anios: 15, desde: DESDE_DELITO, fuente: "CP art. 117 num. 1 lit. b", url: CP + "117", verificado: V, nota: NOTA_DELITO },
  { id: "penal-10", naturaleza: "prescripcion", grupo: "Penal", label: "Penitenciaría, máximo de más de 2 hasta 10 años", anios: 10, desde: DESDE_DELITO, fuente: "CP art. 117 num. 1 lit. c", url: CP + "117", verificado: V, nota: NOTA_DELITO },
  { id: "penal-4", naturaleza: "prescripcion", grupo: "Penal", label: "Prisión, multa o inhabilitación absoluta", anios: 4, desde: DESDE_DELITO, fuente: "CP art. 117 num. 2", url: CP + "117", verificado: V, nota: NOTA_DELITO },
  { id: "penal-2", naturaleza: "prescripcion", grupo: "Penal", label: "Inhabilitación especial o suspensión", anios: 2, desde: DESDE_DELITO, fuente: "CP art. 117 num. 3", url: CP + "117", verificado: V, nota: NOTA_DELITO },
  { id: "faltas", naturaleza: "prescripcion", grupo: "Penal", label: "Faltas", meses: 6, desde: "fecha del hecho", fuente: "CP art. 118 (red. Ley 19.120)", url: CP + "118", verificado: V },
  { id: "tca", naturaleza: "caducidad", grupo: "Contencioso-administrativo", label: "Demanda de nulidad ante el TCA", dias: 90, desde: "notificación personal o publicación, según corresponda, del acto que agota la vía administrativa", fuente: "Ley 20.333 arts. 55 a 57", url: CCA + "55", verificado: V, nota: "Días corridos desde el siguiente a la notificación o publicación, suspendidos en ferias judiciales y Semana de Turismo; si vence en día inhábil, pasa al hábil siguiente (art. 57).", avisos: ["El art. 55 prevé reglas propias para la denegatoria ficta, la falta de notificación o publicación y los actos posteriores que confirman, interpretan o modifican el acto. Este cálculo no las contempla.", "No se aplican los días que la Suprema Corte declara inhábiles: alcanzan a las oficinas del Poder Judicial, que el TCA no integra. Si el último día fuera uno de ellos, se muestra igual esa fecha, que es la más temprana."] },
  {
    id: "nulidad-relativa", naturaleza: "sin-calificar", grupo: "Civil", label: "Nulidad relativa", anios: 4, desde: "según la causa de la nulidad", fuente: "CC art. 1568", url: CC + "1568", verificado: V,
    causas: [
      { id: "violencia", label: "Violencia", desde: "día en que cesó la violencia" },
      { id: "error-dolo", label: "Error o dolo", desde: "celebración del acto o contrato" },
      { id: "incapacidad", label: "Incapacidad", desde: "día en que terminó la incapacidad" },
    ],
    avisos: [
      SIN_CALIFICAR,
      "Personas jurídicas asimiladas a los menores: el plazo se duplica y corre desde el acto o contrato (CC art. 1568).",
      "Herederos: los mayores tienen el plazo íntegro si no había empezado en vida del causante, o lo que reste; a los menores les corre desde la mayoría de edad, sin pasar de veinte años desde el acto (CC art. 1569).",
    ],
  },
  { id: "redhibitoria", naturaleza: "sin-calificar", grupo: "Civil", label: "Vicios ocultos: rescisión (redhibitoria)", meses: 6, desde: "entrega de la cosa vendida", fuente: "CC art. 1726", url: CC + "1726", verificado: V, avisos: AVISOS_VICIOS },
  { id: "quanti-minoris", naturaleza: "sin-calificar", grupo: "Civil", label: "Vicios ocultos: rebaja del precio (quanti minoris)", meses: 6, desde: "entrega de la cosa vendida", fuente: "CC art. 1726", url: CC + "1726", verificado: V, avisos: AVISOS_VICIOS },
];

/** Vale para todas las filas y para el modo delito. */
export const AVISO_GENERAL = "La fecha no contempla interrupciones ni suspensiones del plazo. Verificá caso por caso.";

export function plazoTexto(p: { anios?: number; meses?: number; dias?: number }): string {
  if (p.dias) return `${p.dias} días`;
  if (p.meses) return `${p.meses} meses`;
  return `${p.anios} ${p.anios === 1 ? "año" : "años"}`;
}

const aFecha = (iso: string) => new Date(iso + "T12:00:00");

/** Ley 19.889: publicada el 14/7/2020, obligatoria diez días después. */
const LUC = "2020-07-24";
/** Ley 19.889 art. 467, inciso 2: dos años desde que la ley fue obligatoria. */
const PISO_LUC = "2022-07-24";
/** Ley 20.061 art. 1: cuarenta y ocho meses más para el MVOT, el BHU y la ANV. */
const PISO_LEY_20061 = "2026-07-24";
/** Ley 20.333 art. 205: noventa días corridos desde el siguiente a su publicación (25/9/2024). */
const VIGENCIA_CCA = "2024-12-24";

/** Días corridos sin contar ferias ni Semana de Turismo, desde el día siguiente (Ley 20.333 arts. 55 y 57). */
function corridosTCA(desde: string, dias: number): Date {
  const [y, m, d] = desde.split("-").map(Number);
  const x = fechaUTC(y, m, d);
  const avanzar = () => x.setUTCDate(x.getUTCDate() + 1);
  for (let n = 0; n < dias; ) {
    avanzar();
    if (!esFeria(x) && !esTurismo(x)) n++;
  }
  while (!esHabil(x)) avanzar();
  return aFecha(x.toISOString().slice(0, 10));
}

const dmy = (d: Date) => `${d.getDate()}/${d.getMonth() + 1}/${d.getFullYear()}`;

/** Los noventa días del art. 55 con el tope de dos años desde los recursos del art. 56. */
function vencimientoTCA(desde: string, dias: number, recursos?: string): VencimientoAccion {
  if (!esFechaValida(desde)) return { fecha: null, avisos: ["Ingresá una fecha válida de notificación o publicación del acto."] };
  if (recursos && !esFechaValida(recursos)) return { fecha: null, avisos: ["Ingresá una fecha válida de interposición de los recursos administrativos."] };
  if (desde < VIGENCIA_CCA) {
    return {
      fecha: null,
      avisos: ["Notificación o publicación anterior al 24/12/2024, cuando empezó a regir el Código de lo Contencioso Administrativo (CCA, Ley 20.333 art. 205). Su art. 206 dice: «Las normas procesales se aplicarán a los procesos iniciados a partir de su vigencia». Los dos plazos posibles son 60 días (Ley 15.869 art. 9) y 90 días (CCA art. 55). Cuál corresponde es discutible: no se calcula el vencimiento."],
    };
  }
  const noventa = corridosTCA(desde, dias);
  if (!recursos) {
    return { fecha: noventa, avisos: ["Ingresá la fecha en que se interpusieron los recursos administrativos: la acción también caduca a los dos años desde ese día (art. 56) y ese tope no está controlado."] };
  }
  if (recursos > desde) return { fecha: null, avisos: ["Los recursos no pueden ser posteriores al acto que agota la vía administrativa: revisá las fechas."] };
  const tope = sumarPlazo(aFecha(recursos), { anios: 2 });
  if (tope.getTime() === aFecha(desde).getTime()) {
    return {
      fecha: null,
      avisos: [`Los dos años desde los recursos se cumplen el mismo día de la notificación o publicación. Según los arts. 55 y 56 del CCA, los 90 días se cuentan desde el día siguiente y el tope se extiende solo si están corriendo. Es discutible si la acción caducó ese día o si vence el ${dmy(noventa)}: no se la da por vigente ni por caducada.`],
    };
  }
  if (tope < aFecha(desde)) return { fecha: tope, avisos: ["Los dos años desde los recursos (art. 56) se cumplieron antes de que empezaran a correr los 90 días."] };
  if (tope < noventa) return { fecha: noventa, avisos: ["Los dos años desde los recursos se cumplen mientras corren los 90 días: el plazo se extiende hasta que terminen (art. 56)."] };
  return { fecha: noventa, avisos: [] };
}

/** Datos que solo piden algunas filas */
export interface DatosExtra {
  /** acción personal: el acreedor es el MVOT, el BHU o la ANV (Ley 20.061) */
  acreedorPublico?: boolean;
  /** TCA: fecha en que se interpusieron los recursos administrativos (art. 56) */
  recursos?: string;
  /** nulidad relativa: id de la causa */
  causa?: string;
}

export interface VencimientoAccion {
  /** null: no se calcula, ver avisos */
  fecha: Date | null;
  avisos: string[];
}

export function vencimiento(a: Accion, desde: string, extra: DatosExtra = {}): VencimientoAccion {
  if (a.causas && !a.causas.some((c) => c.id === extra.causa)) return { fecha: null, avisos: ["Elegí la causa: de ella depende desde cuándo se cuenta."] };
  if (a.id === "tca") return vencimientoTCA(desde, a.dias!, extra.recursos);

  const fecha = sumarPlazo(aFecha(desde), a);
  if (a.id === "personal" && desde < LUC) {
    // art. 467: rige el plazo nuevo, pero lo que la reducción daría por consumado antes se consuma recién en `piso`;
    // que no pase de los veinte años de la redacción anterior es una interpretación, y se avisa
    const piso = aFecha(extra.acreedorPublico ? PISO_LEY_20061 : PISO_LUC);
    const anterior = sumarPlazo(aFecha(desde), { anios: 20 });
    if (anterior < aFecha(LUC)) return { fecha: anterior, avisos: ["Los 20 años originales se cumplieron antes de la Ley 19.889."] };
    const sinTope = fecha < piso ? piso : fecha;
    const conTope = anterior < sinTope;
    const avisos = [
      "Deuda anterior a la Ley 19.889, que redujo el plazo de 20 a 10 años. Se aplica su art. 467: ninguna prescripción se consuma por la reducción antes del 24/7/2022.",
      `El tope de los 20 años originales es una interpretación: el art. 467 no lo dice en forma expresa.${conTope ? ` Sin ese tope la fecha sería el ${dmy(sinTope)}.` : ""}`,
      extra.acreedorPublico
        ? "Ley 20.061: para el MVOT, el BHU y la ANV, el 24/7/2022 se prorrogó 48 meses, hasta el 24/7/2026."
        : "Si el acreedor es el MVOT, el BHU o la ANV, marcalo arriba: la Ley 20.061 prorrogó esa fecha hasta el 24/7/2026.",
    ];
    return { fecha: conTope ? anterior : sinTope, avisos };
  }
  return { fecha, avisos: [] };
}
