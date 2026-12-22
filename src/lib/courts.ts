// Nombres de sedes: la BJN los escribe largos («Tribunal Apelaciones Penal 2º Tº») y la carga manual o por enlace,
// abreviados («TAP 2°», «SCJ»). Para buscar y para no cargar dos veces la misma sentencia se comparan por una clave común.

/** minúsculas y sin tildes */
export function pliegue(s: string): string {
  return s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
}

const KINDS: [RegExp, string][] = [
  [/\bapel\w*\b.*\bpenal\b|^tap\b/, "tap"],
  [/\bapel\w*\b.*\bcivil\b|^tac\b/, "tac"],
  [/\bapel\w*\b.*\btrabajo\b|^tat\b/, "tat"],
  [/\bapel\w*\b.*\bfamilia\b|^taf\b/, "taf"],
  [/contencioso|^tca\b/, "tca"],
  [/crimen organizado|^jlco\b/, "jlco"],
  [/\bletr\w*\b.*\bpenal\b|^jlp\b/, "jlp"],
];

/** Palabras que no distinguen una sede de otra del mismo tipo y turno («de», «turno», «Montevideo»…). */
const FILLER = new Set(
  (
    "tribunal trib tribunales de del la las el en lo los y apelaciones apelacion apel penal penales civil trabajo familia " +
    "turno t tno juzgado juzg juz letrado letrada letr lt primera 1a instancia inst especializado especializada crimen organizado " +
    "contencioso administrativo suprema corte justicia tap tac tat taf tca jlp jlco scj montevideo sede nro n no"
  ).split(" "),
);
const ORDINAL = /^(\d{1,2})(?:er|era|ero|do|da|ro|ra|to|ta|vo|va|mo|ma|no|na|o|a)?$/;

/**
 * Clave para reconocer la misma sede escrita de distintas formas:
 * «Tribunal Apelaciones Penal 2º Tº», «Trib.Apel. Penal 2 T», «TAP 2°» → «tap 2»; «Suprema Corte de Justicia», «SCJ» → «scj».
 * Lo que distingue a dos sedes del mismo tipo y turno (departamento, especialidad) queda en la clave:
 * «Juzgado Letrado de Primera Instancia de Paysandú en lo Penal de 1er Turno» → «jlp 1 paysandu», distinta de «jlp 1».
 */
export function courtKey(name: string): string {
  const s = pliegue(name)
    .replace(/[ºª°]/g, " ")
    .replace(/[.,;:()\-–/]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (/suprema corte|^scj\b/.test(s)) return "scj";
  for (const [re, abbr] of KINDS) {
    if (!re.test(s)) continue;
    let turno = "";
    const rest: string[] = [];
    for (const tok of s.split(" ")) {
      const m = tok.match(ORDINAL);
      if (m && !turno) turno = String(Number(m[1]));
      else if (!m && !FILLER.has(tok)) rest.push(tok);
    }
    return [abbr, turno, ...rest].filter(Boolean).join(" ");
  }
  return s;
}
