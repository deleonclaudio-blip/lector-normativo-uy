/**
 * Enmascarado de cédulas de identidad en el texto de las sentencias. Lo usan saveJudgment y scripts/enmascarar-cedulas.ts.
 * Se tapa: a) 1.234.567-8 con dígito verificador válido; b) cualquier formato precedido por «C.I.», «cédula» o variantes, aunque
 * el dígito no cierre; «C.1.» y «C.l.» valen como «C.I.» mal escrito si sigue una cédula completa. Otros formatos con dígito válido y sin esa referencia no se tocan: se cuentan aparte para revisarlos.
 */
export const MASCARA = "[cédula]";

export type TipoCedula =
  | "formato con dígito válido"
  | "con referencia, dígito válido"
  | "con referencia, dígito que no cierra"
  | "con referencia, sin dígito";

/** Dígito verificador de la cédula uruguaya: 6 o 7 cifras y el dígito. */
export function digitoValido(numero: string): boolean {
  const d = numero.replace(/\D/g, "").padStart(8, "0");
  if (d.length !== 8 || /^0+$/.test(d)) return false;
  const suma = [2, 9, 8, 7, 6, 3, 4].reduce((t, peso, k) => t + peso * Number(d[k]), 0);
  return (10 - (suma % 10)) % 10 === Number(d[7]);
}

const LETRA = "a-záéíóúüñ";
// el corchete evita leer la propia máscara como referencia
const REFERENCIA = `(?<![\\[${LETRA}\\d])(?:c ?\\. ?i(?![${LETRA}])\\.?|ci(?![${LETRA}])\\.?|c[ée]d(?:ulas?|s?\\.)(?: de)?(?: identidad| id\\.)?|documentos? de identidad)`;
const RELLENO = `(?:[\\s:;,.()"“”'\\-–º°ª]|(?:uruguaya|oriental|nacional|titular|identidad|n[úu]meros?|n[úu]ms?|nros?|nos?|n|del?|la|el|con|es|su)(?![${LETRA}])){0,16}`;
// lo que sigue descarta IUE, fechas, rangos de fojas y montos: el número no puede continuar ni ser una suma de dinero
const FIN = `(?!\\d|[.,]\\d| ?[/\\-–—] ?\\d|\\s*(?:pesos|d[óo]lares|u\\.?i\\b|u\\.?r\\b|\\$))`;
const DIGITO = "(?: ?[-–—] ?\\d|[/.]\\d)";

// 7 u 8 cifras con el dígito final separado; admite puntos que faltan o cambiados por comas, así que solo vale tras una referencia
const COMPLETA = `(?:\\d[.,]?)?\\d{3}[.,]?\\d{3}${DIGITO}`;
const CON_REFERENCIA = new RegExp(`(${REFERENCIA}${RELLENO})((?:\\d{1,2}[. ]{0,2})?\\d{3}[. ]{0,2}\\d{3}${DIGITO}?|${COMPLETA})${FIN}`, "gi");
// «C.I.» mal escrito (C.1., C.l., C1): también puede ser un apartado, por eso exige la forma completa y de inmediato
const REFERENCIA_ERRADA = new RegExp(`((?<![\\[${LETRA}\\d])c ?(?:\\. ?)?[1l]\\.? {0,2})(${COMPLETA})${FIN}`, "gi");
// con un nombre u otras palabras en el medio se exige el dígito o las cifras corridas: «150.000» podría ser un monto
const CON_REFERENCIA_LEJOS = new RegExp(`(${REFERENCIA})([^\\d\\n]{1,40}?)((?:\\d\\.?)?\\d{3}\\.?\\d{3}${DIGITO}|\\d{6,8})${FIN}`, "gi");
const NO_ES_CEDULA = new RegExp(
  `\\$|(?<![${LETRA}])(?:iue|i\\.u\\.e|fs?|fojas?|ley|decreto|art|art[íi]culo|expedientes?|fichas?|autos|causa|sentencia|montos?|sumas?|pesos|d[óo]lares|tel[ée]fono|tel|cel|celular|matr[íi]cula|padr[óo]n|cuenta)(?![${LETRA}])`,
  "i",
);
const EN_LISTA = new RegExp(`(\\[cédula\\]\\s*(?:,|;|y|e)\\s*)(\\d\\.\\d{3}\\.\\d{3} ?[-–—] ?\\d)${FIN}`, "g");
const FORMATO = new RegExp(`(?<![\\d$]|\\d[.,/\\-–—]|\\$ )(\\d\\.\\d{3}\\.\\d{3} ?[-–—] ?\\d)${FIN}`, "g");

function tipoConReferencia(numero: string): TipoCedula {
  if (digitoValido(numero) && /[-–—/.] ?\d$/.test(numero)) return "con referencia, dígito válido";
  return new RegExp(`${DIGITO}$`).test(numero) || numero.replace(/\D/g, "").length === 8 ? (digitoValido(numero) ? "con referencia, dígito válido" : "con referencia, dígito que no cierra") : "con referencia, sin dígito";
}

export function enmascararCedulas(texto: string): { texto: string; tipos: TipoCedula[] } {
  const tipos: TipoCedula[] = [];
  const tapar = (numero: string, tipo = tipoConReferencia(numero)) => {
    tipos.push(tipo);
    return MASCARA;
  };
  let t = texto
    .replace(CON_REFERENCIA, (_, antes: string, numero: string) => antes + tapar(numero))
    .replace(CON_REFERENCIA_LEJOS, (todo, ref: string, medio: string, numero: string) => (NO_ES_CEDULA.test(medio) || medio.includes(MASCARA) ? todo : ref + medio + tapar(numero)));
  // «cédulas 1…, 2… y 3…»: la referencia vale para todas
  for (let previo = ""; previo !== t; ) {
    previo = t;
    t = t.replace(EN_LISTA, (_, antes: string, numero: string) => antes + tapar(numero));
  }
  t = t.replace(FORMATO, (todo, numero: string) => (digitoValido(numero) ? tapar(numero, "formato con dígito válido") : todo));
  t = t.replace(REFERENCIA_ERRADA, (_, antes: string, numero: string) => antes + tapar(numero));
  return { texto: t, tipos };
}

/** Lo que queda sin tapar y conviene mirar a mano. Se aplica al texto ya enmascarado. */
export function dudosos(texto: string): { otroFormatoValido: number; formatoInvalido: number; referenciaSinTapar: number } {
  const otros = [...texto.matchAll(/(?<![\d$]|\d[.,/\-–—]|\$ )(?:\d\.\d{3}\.\d{3}(?: ?\/ ?|\.)\d|(?:\d{3}\.\d{3}|\d{6,7}) ?[-–—] ?\d)(?!\d|[.,/\-–—] ?\d)/g)];
  const cerca = [...texto.matchAll(new RegExp(`${REFERENCIA}([^\\d\\n]{0,40})(\\d[\\d. ]{4,9}\\d(?: ?[-–—] ?\\d)?)${FIN}`, "gi"))];
  return {
    formatoInvalido: [...texto.matchAll(FORMATO)].length, // los válidos ya están tapados
    otroFormatoValido: otros.filter((m) => digitoValido(m[0])).length,
    referenciaSinTapar: cerca.filter((m) => !NO_ES_CEDULA.test(m[1]) && m[2].replace(/\D/g, "").length >= 6 && !/^\d{1,2}\.\d{1,2}\.\d{4}$/.test(m[2])).length,
  };
}
