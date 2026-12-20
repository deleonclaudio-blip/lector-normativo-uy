// Nombres de sedes: la BJN los escribe largos («Tribunal Apelaciones Penal 2º Tº») y la carga manual o por enlace,
// abreviados («TAP 2°», «SCJ»). Para buscar y para no cargar dos veces la misma sentencia se comparan por una clave común.

/** minúsculas y sin tildes */
export function pliegue(s: string): string {
  return s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
}

const KINDS: [RegExp, string][] = [
  [/apelaciones?\b.*\bpenal|^tap\b/, "tap"],
  [/apelaciones?\b.*\bcivil|^tac\b/, "tac"],
  [/apelaciones?\b.*\btrabajo|^tat\b/, "tat"],
  [/apelaciones?\b.*\bfamilia|^taf\b/, "taf"],
  [/contencioso|^tca\b/, "tca"],
  [/crimen organizado|^jlco\b/, "jlco"],
  [/letrad[oa]\b.*\bpenal|^jlp\b/, "jlp"],
];

/** «Tribunal Apelaciones Penal 2º Tº», «TAP 2°» → «tap 2»; «Suprema Corte de Justicia», «SCJ» → «scj». */
export function courtKey(name: string): string {
  const s = pliegue(name).replace(/\s+/g, " ").trim();
  if (/suprema corte|^scj\b/.test(s)) return "scj";
  for (const [re, abbr] of KINDS) {
    if (!re.test(s)) continue;
    const turno = s.match(/\b(\d{1,2})\s*(?:[º°o]|er|do|ro|to|vo|no)?(?:\s*t(?:[º°o]|urno)?\b|\s*$|\s)/);
    return turno ? `${abbr} ${Number(turno[1])}` : abbr;
  }
  return s;
}
