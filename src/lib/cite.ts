// Citas en el formato habitual en escritos y sentencias uruguayas.
import { formatCivilDate, formatInstant } from "./format";

export interface CiteDoc {
  kind: string;
  title: string;
  shortTitle: string | null;
  number: string | null;
  fetchedAt: Date | null;
  source: string;
  promulgatedAt?: string | null;
}

export interface CiteSection {
  level: string;
  number: string | null;
  text: string | null;
}

export interface CiteJudgment {
  court: string;
  judgmentNumber: string | null;
  decidedAt: string | null;
  iue: string | null;
}

/** "19293" → "19.293"; "9155" → "9.155". Deja intacto lo que no es un número entero. */
export function lawNumber(n: string): string {
  return /^\d{4,}$/.test(n) ? n.replace(/\B(?=(\d{3})+(?!\d))/g, ".") : n;
}

/**
 * Entre el golpe de Estado (27/6/1973) y la restauración democrática (15/2/1985) no hubo leyes sino
 * decretos-ley, también los que aprobaron códigos (CPP de 1980: Decreto-Ley 15.032).
 */
function approvalInstrument(promulgatedAt: string | null | undefined): "Ley" | "Decreto-Ley" {
  return promulgatedAt && promulgatedAt >= "1973-06-27" && promulgatedAt < "1985-02-15" ? "Decreto-Ley" : "Ley";
}

export function documentCitation(doc: CiteDoc, judgment?: CiteJudgment | null): string {
  switch (doc.kind) {
    case "codigo":
      // IMPO agrega el año de entrada en vigor al nombre ("Código del Proceso Penal 2017")
      return `${doc.title.replace(/\s+\d{4}$/, "")}${doc.number ? ` (${approvalInstrument(doc.promulgatedAt)} N° ${lawNumber(doc.number)})` : ""}`;
    case "constitucion":
      return "Constitución de la República";
    case "ley":
      return `Ley N° ${lawNumber(doc.number ?? "")}`;
    case "decreto_ley":
      return `Decreto-Ley N° ${lawNumber(doc.number ?? "")}`;
    case "sentencia":
      if (judgment) {
        const date = judgment.decidedAt ? ` de ${formatCivilDate(judgment.decidedAt)}` : "";
        const iue = judgment.iue ? `, IUE ${judgment.iue}` : "";
        return `${judgment.court}, Sentencia N° ${judgment.judgmentNumber ?? "s/n"}${date}${iue}`;
      }
      return doc.title;
    default:
      return doc.title;
  }
}

/** "del CPP", "de la Ley N° 19.574", "de la Constitución". */
function ofDocument(doc: CiteDoc, full: string): string {
  switch (doc.kind) {
    case "constitucion":
      return "de la Constitución";
    case "ley":
      return `de la ${full}`;
    case "decreto_ley":
    case "decreto":
      return `del ${full}`;
    default:
      return doc.shortTitle ? `del ${doc.shortTitle}` : `del ${full}`;
  }
}

export function citations(doc: CiteDoc, section: CiteSection | null, judgment?: CiteJudgment | null) {
  const full = documentCitation(doc, judgment);
  const art = section?.level === "articulo" && section.number ? section.number : null;
  const short = doc.shortTitle && doc.kind !== "constitucion" && doc.kind !== "sentencia" ? doc.shortTitle : full;
  const source =
    doc.source === "impo" && doc.fetchedAt ? ` (texto según IMPO al ${formatInstant(doc.fetchedAt)})` : "";
  const artShort = art ? `art. ${art} ${ofDocument(doc, full)}` : null;
  const quoted = section?.text ? `«${section.text.replace(/\n\n/g, " ")}»` : null;
  return {
    corta: artShort ?? short,
    completa: art ? `${full}, art. ${art}` : full,
    conTexto: quoted ? `${quoted} (${artShort ?? full})` : null,
    conFuente: `${art ? `${full}, art. ${art}` : full}${source}`,
  };
}

export interface CiteOption {
  label: string;
  text: string;
}

/** Las variantes que ofrece el botón «citar», sin repetidas. */
export function citeOptions(doc: CiteDoc, section: CiteSection | null, judgment: CiteJudgment | null): CiteOption[] {
  const c = citations(doc, section, judgment);
  const options = [
    { label: "Corta", text: c.corta },
    { label: "Completa", text: c.completa },
    { label: "Con fuente y fecha", text: c.conFuente },
    ...(c.conTexto && section?.level === "articulo" ? [{ label: "Con el texto", text: c.conTexto }] : []),
  ];
  // sin fecha de IMPO (sentencias) "con fuente" coincide con "completa": no repetir
  return options.filter((o, i) => options.findIndex((x) => x.text === o.text) === i);
}
