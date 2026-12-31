import { describe, expect, it } from "vitest";
import { extractJudgmentMeta, findDates, reflowPdfLines, shortCourt, wordsToNumber } from "@/lib/judgmentText";
import { htmlToText, importJudgmentFromUrl, parseCasacionPage, type Fetcher } from "@/lib/judgmentImport";

// Texto inventado con la forma de un PDF de la Corte: renglones cortados a ~55 caracteres.
const PDF = `//tencia Nº 57 MINISTRO REDACTOR:
DOCTOR JUAN PEREZ GOMEZ
Montevideo, treinta y uno de marzo de dos mil veinticinco
VISTOS:
Para sentencia definitiva, estos autos caratulados:
“AA – UN DELITO DE RAPIÑA - CASACIÓN PENAL”, IUE:
2-1234/2023, venidos a conocimiento de la Suprema Corte
de Justicia en virtud del recurso de casación
interpuesto por la defensa contra la sentencia
definitiva Nº 12/2024 del Tribunal de Apelaciones en lo
Penal de 2º Turno.
RESULTANDO:
I) Por sentencia de primera instancia Nº 81/2024 de
fecha 3 de mayo de 2024, dictada por el Juzgado Letrado
en lo Penal de 5º Turno, se condenó al imputado como
autor de un delito de rapiña.
II) En segunda instancia se confirmó la recurri-
da en todos sus términos.`;

describe("FT24 importar sentencias: lectura del texto", () => {
  it("números y fechas en palabras", () => {
    expect(wordsToNumber("veintiséis")).toBe(26);
    expect(wordsToNumber("treinta y uno")).toBe(31);
    expect(wordsToNumber("dos mil veintiséis")).toBe(2026);
    expect(wordsToNumber("mil novecientos noventa y ocho")).toBe(1998);
    expect(wordsToNumber("Montevideo")).toBeNull();
    expect(findDates("Montevideo, veintiséis de febrero de dos mil veintiséis\nVISTOS").map((d) => d.iso)).toEqual(["2026-02-26"]);
    expect(findDates("dictada el 3 de setiembre de 2024 y el 30/02/2024").map((d) => d.iso)).toEqual(["2024-09-03"]);
    expect(findDates("el primero de enero del año dos mil uno").map((d) => d.iso)).toEqual(["2001-01-01"]);
  });

  it("abrevia las sedes como las usa la base", () => {
    expect(shortCourt("Suprema Corte de Justicia")).toBe("SCJ");
    expect(shortCourt("Tribunal de Apelaciones en lo Penal de 1º Turno")).toBe("TAP 1°");
    expect(shortCourt("Tribunal de Apelaciones en lo Penal de Primer Turno")).toBe("TAP 1°");
    expect(shortCourt("Tribunal de Apelaciones en lo Civil de 7° Turno")).toBe("TAC 7°");
    expect(shortCourt("Sede Letrada en lo Penal de 33º Turno")).toBe("JLP 33°");
    expect(shortCourt("Juzgado Letrado de Primera Instancia en lo Penal de 5º Turno")).toBe("JLP 5°");
    expect(shortCourt("Juzgado de Paz")).toBeNull();
  });

  it("une los renglones del PDF en párrafos", () => {
    const { text, joined } = reflowPdfLines(PDF);
    const paras = text.split("\n");
    expect(joined).toBeGreaterThan(5);
    expect(paras).toContain("VISTOS:");
    expect(paras).toContain("RESULTANDO:");
    expect(paras.find((p) => p.startsWith("Para sentencia"))).toMatch(/IUE: 2-1234\/2023, venidos .* de 2º Turno\.$/);
    expect(paras.find((p) => p.startsWith("I)"))).toMatch(/de rapiña\.$/);
    expect(paras.find((p) => p.startsWith("II)"))).toBe("II) En segunda instancia se confirmó la recurrida en todos sus términos.");
    // un texto con un párrafo por línea (p. ej., copiado de una página web) no se toca
    const web = "Primer párrafo largo que ocupa varias líneas en pantalla pero viene en un solo renglón porque así lo copia el navegador desde la página.\nCorto.\nOtro párrafo, también en un solo renglón, que sigue sin cortes hasta terminar la idea completa con su punto final.";
    expect(reflowPdfLines(web)).toEqual({ text: web, joined: 0 });
  });

  it("propone los datos de la cabecera", () => {
    const { text } = reflowPdfLines(PDF);
    expect(extractJudgmentMeta(text)).toEqual({
      court: "SCJ",
      judgmentNumber: "57/2025",
      decidedAt: "2025-03-31",
      iue: "2-1234/2023",
      judges: "Redactor: Juan Perez Gomez",
      matter: "Penal",
      // el expediente empezó con el CPP de 2017 ya vigente
      cpp: "2017",
      cppWhy: "IUE de 2023",
    });
    // sentencia de un tribunal con número y año en la cabecera
    const tap = extractJudgmentMeta(
      "Tribunal de Apelaciones en lo Penal de 3er. Turno\nSENTENCIA DEFINITIVA N.° 145/2025\nMinistra Redactora: Dra. Ana Silva\nMontevideo, 5 de junio de 2025\nVISTOS: para sentencia estos autos, IUE 2-555/2024, imputado AA",
    );
    expect(tap.judgmentNumber).toBe("145/2025");
    expect(tap.decidedAt).toBe("2025-06-05");
    expect(tap.iue).toBe("2-555/2024");
    expect(tap.judges).toBe("Redactora: Ana Silva");
    expect(extractJudgmentMeta("Texto sin cabecera reconocible.")).toEqual({});
  });
});

const CASACION_HTML = `<!DOCTYPE html><html><head><title>26/02/2026 - “AA - Un delito de homicidio - Casación Penal”, IUE: 2-8430/2022 | Poder Judicial</title></head>
<body><nav><a href="/">Inicio</a></nav><main><h1>26/02/2026 - “AA - Un delito de homicidio - Casación Penal”, IUE: 2-8430/2022</h1>
<h2>Adjuntos</h2><a href="/sites/default/files/2026-04/122%20sentencia.pdf">Ver Sentencia 122-26</a></main></body></html>`;

const fake =
  (pages: Record<string, { status?: number; type?: string; body?: string; url?: string }>): Fetcher =>
  async (url) => {
    const p = pages[url];
    if (!p) throw new Error("sin red");
    return { url: p.url ?? url, status: p.status ?? 200, contentType: p.type ?? "text/html; charset=UTF-8", body: p.body ?? "" };
  };

describe("FT24 importar sentencias: enlaces", () => {
  const CAS = "https://www.poderjudicial.gub.uy/sentencias-de-casacion/26022026-aa-un-delito-de-homicidio";

  it("un carácter inválido no interrumpe la importación y se conserva tal cual", async () => {
    const malos = ["&#99999999;", "&#x110000;", "&#xFFFFFFFFFFFFFFFFFFFF;", "&#0;", "&#xD800;"];
    for (const m of malos) expect(htmlToText(`<p>antes ${m} despu&#233;s</p>`)).toBe(`antes ${m} después`);
    expect(htmlToText("&#65;&#x42;&#x10FFFF;&#128512;")).toBe("AB\u{10FFFF}😀");
    const conMalo = CASACION_HTML.replace("Casación Penal”", "Casación &#99999999; Penal”").replace("<h2>", "<p>&#99999999;</p><h2>");
    const r = await importJudgmentFromUrl(CAS, fake({ [CAS]: { body: conMalo } }));
    expect(r.ok).toBe(true);
    expect(r.values).toMatchObject({ iue: "2-8430/2022", decidedAt: "2026-02-26" });
  });

  it("un enlace al PDF mal formado no interrumpe la importación", async () => {
    const body = CASACION_HTML.replace("/sites/default/files/2026-04/122%20sentencia.pdf", "https://%zz&#99999999;/x.pdf");
    const r = await importJudgmentFromUrl(CAS, fake({ [CAS]: { body } }));
    expect(r).toMatchObject({ ok: true, values: { iue: "2-8430/2022" } });
    expect(r.notice).toContain("no tiene un PDF adjunto");
  });

  it("lee la página de casación: carátula, IUE y PDF", async () => {
    expect(parseCasacionPage(CASACION_HTML, CAS)).toEqual({
      title: "26/02/2026 - “AA - Un delito de homicidio - Casación Penal”, IUE: 2-8430/2022",
      pdfUrl: "https://www.poderjudicial.gub.uy/sites/default/files/2026-04/122%20sentencia.pdf",
      iue: "2-8430/2022",
      labelDate: "2026-02-26",
    });
    const r = await importJudgmentFromUrl(CAS, fake({ [CAS]: { body: CASACION_HTML } }));
    expect(r.ok).toBe(true);
    expect(r.values).toMatchObject({ court: "SCJ", iue: "2-8430/2022", decidedAt: "2026-02-26", matter: "Penal", sourceUrl: CAS });
    expect(r.pdfUrl).toMatch(/\.pdf$/);
    expect(r.notice).toMatch(/Completar desde el texto/);
  });

  it("explica cuando la BJN está en mantenimiento", async () => {
    const BJN = "http://bjn.poderjudicial.gub.uy/BJNPUBLICA/hojaInsumo2.seam?cid=1";
    const r = await importJudgmentFromUrl(
      BJN,
      fake({ [BJN]: { body: "<p>Se está trabajando en una nueva Base de Jurisprudencia Nacional que será habilitada próximamente.</p>" } }),
    );
    expect(r).toMatchObject({ ok: false, error: expect.stringMatching(/mantenimiento/) });
  });

  it("toma el texto visible de una ficha HTML", async () => {
    const URL1 = "https://bjn.poderjudicial.gub.uy/ficha?id=9";
    const html = `<script>var x = "<p>no</p>";</script><div>Suprema Corte de Justicia</div><p>Sentencia N&ordm; 9/2024</p><p>Montevideo, 2 de abril de 2024</p><p>IUE: 2-1/2023 &amp; otros</p>`;
    expect(htmlToText(html)).toBe("Suprema Corte de Justicia\nSentencia Nº 9/2024\nMontevideo, 2 de abril de 2024\nIUE: 2-1/2023 & otros");
    const r = await importJudgmentFromUrl(URL1, fake({ [URL1]: { body: html } }));
    expect(r.values).toMatchObject({ court: "SCJ", judgmentNumber: "9/2024", decidedAt: "2024-04-02", iue: "2-1/2023" });
    expect(r.values?.text).toMatch(/^Suprema Corte/);
  });

  it("rechaza otros sitios, redirecciones afuera, errores y caídas", async () => {
    expect(await importJudgmentFromUrl("no es un enlace")).toMatchObject({ ok: false, error: expect.stringMatching(/enlace completo/) });
    expect(await importJudgmentFromUrl("https://example.com/sentencia")).toMatchObject({ ok: false, error: expect.stringMatching(/solo importo/) });
    const r1 = await importJudgmentFromUrl(CAS, fake({ [CAS]: { url: "https://otro.example/x", body: CASACION_HTML } }));
    expect(r1.error).toMatch(/redirige/);
    expect((await importJudgmentFromUrl(CAS, fake({ [CAS]: { status: 404 } }))).error).toMatch(/404/);
    expect((await importJudgmentFromUrl(CAS, fake({}))).error).toMatch(/No pude abrir/);
  });
});

import { makePdf, paragraphsPage } from "./helpers/pdf";
import { judgmentFromPdf } from "@/lib/judgmentImport";
import { pdfToText } from "@/lib/pdfText";

const PAGE1 = paragraphsPage([
  ["Sentencia Nº 57 MINISTRO REDACTOR:"],
  ["DOCTOR JUAN PEREZ GOMEZ"],
  ["Montevideo, treinta y uno de marzo de dos mil veinticinco"],
  ["VISTOS:"],
  [
    "Para sentencia definitiva, estos autos caratulados: “AA - UN",
    "DELITO DE RAPIÑA - CASACIÓN PENAL”, IUE: 2-1234/2023, venidos",
    "a conocimiento de la Suprema Corte de Justicia en virtud del",
    "recurso de casación interpuesto por la defensa contra la",
    "sentencia definitiva Nº 12/2024 del Tribunal de Apelaciones en",
    "lo Penal de 2º Turno.",
  ],
  ["RESULTANDO:"],
  [
    "I) Por sentencia de primera instancia se condenó al imputado",
    "como autor de un delito de rapiña, con aplicación de los arts.",
  ],
]);
const PAGE2 = paragraphsPage([
  ["344 y 46 del Código Penal, a la pena de cuatro años de"],
  ["penitenciaría."],
  ["II) En segunda instancia se confirmó la recurrida en todos sus", "términos."],
]).map((l, i) => (i < 2 ? { ...l, x: 72 } : l)); // la página 2 sigue el párrafo: sin sangría

describe("FT24 importar sentencias: PDF", () => {
  it("lee el PDF con párrafos por sangría", async () => {
    const { text, ...n } = await pdfToText(makePdf([PAGE1, PAGE2]));
    expect(n).toEqual({ read: 2, total: 2, empty: 0 });
    expect(text).toContain("\n\nVISTOS:");
    expect(text).toContain("Turno.\n\nRESULTANDO:");
  });

  it("propone texto y datos desde el PDF", async () => {
    const r = await judgmentFromPdf(makePdf([PAGE1, PAGE2]), "https://www.poderjudicial.gub.uy/x.pdf", { court: "XX", decidedAt: "2000-01-01" });
    expect(r.ok).toBe(true);
    expect(r.values).toMatchObject({
      court: "SCJ",
      judgmentNumber: "57/2025",
      decidedAt: "2025-03-31",
      iue: "2-1234/2023",
      judges: "Redactor: Juan Perez Gomez",
      matter: "Penal",
      // el expediente empezó con el CPP de 2017 ya vigente
      cpp: "2017",
      cppWhy: "IUE de 2023",
    });
    const paras = r.values!.text!.split("\n");
    expect(paras).toContain("RESULTANDO:");
    expect(paras.find((p) => p.startsWith("Para sentencia"))).toMatch(/“AA - UN DELITO DE RAPIÑA - CASACIÓN PENAL”, IUE: 2-1234\/2023, venidos a conocimiento .* de 2º Turno\.$/);
    // el párrafo sigue de una página a otra
    expect(paras.find((p) => p.startsWith("I)"))).toBe(
      "I) Por sentencia de primera instancia se condenó al imputado como autor de un delito de rapiña, con aplicación de los arts. 344 y 46 del Código Penal, a la pena de cuatro años de penitenciaría.",
    );
    expect(paras.at(-1)).toBe("II) En segunda instancia se confirmó la recurrida en todos sus términos.");
    expect(r.notice).toMatch(/Leí el PDF \(2 páginas\)/);
    expect(r.partial).toBeUndefined();
  });

  describe("más de 300 páginas", { timeout: 20_000 }, () => {
    const hojas = (n: number) => makePdf(Array.from({ length: n }, (_, i) => [{ x: 72, y: 700, text: `Contenido de la hoja ${i + 1}` }]));

    it("300 justas: las lee todas", async () => {
      const r = await judgmentFromPdf(hojas(300), "u");
      expect(r.partial).toBeUndefined();
      expect(r.notice).toMatch(/^Leí el PDF \(300 páginas\)/);
    });

    it("301: dice cuántas leyó y nunca que leyó todo", async () => {
      const r = await judgmentFromPdf(hojas(301), "u");
      expect(r.partial).toEqual({ read: 300, total: 301 });
      expect(r.notice).toMatch(/^Leí 300 de las 301 páginas del PDF: el texto está incompleto\./);
      expect(r.values?.text).toContain("hoja 300");
      expect(r.values?.text).not.toContain("hoja 301");
    });

    it("escaneado: también dice cuántas leyó", async () => {
      const r = await judgmentFromPdf(makePdf(Array.from({ length: 301 }, () => [])), "u");
      expect(r).toMatchObject({ partial: { read: 300, total: 301 }, notice: expect.stringMatching(/^Leí 300 de las 301 páginas/) });
    });
  });

  it("cuenta las páginas sin texto", async () => {
    const r = await judgmentFromPdf(makePdf([PAGE1, [], PAGE2]), "u");
    expect(r.notice).toMatch(/Leí el PDF \(3 páginas\)\. Sin texto seleccionable \(en blanco o escaneadas\): 1 página\./);
  });

  it("PDF escaneado, archivo que no es PDF", async () => {
    const scanned = await judgmentFromPdf(makePdf([[{ x: 72, y: 700, text: "12" }]]), "u");
    expect(scanned).toMatchObject({ ok: true, notice: expect.stringMatching(/escaneada/) });
    expect(await judgmentFromPdf(new TextEncoder().encode("<html>hola</html>"), "u")).toMatchObject({ ok: false, error: "El archivo no es un PDF." });
  });

  it("de la página de casación baja el PDF y lo lee", async () => {
    const CAS = "https://www.poderjudicial.gub.uy/sentencias-de-casacion/26022026-aa";
    const PDF_URL = "https://www.poderjudicial.gub.uy/sites/default/files/2026-04/122%20sentencia.pdf";
    const fetcher: Fetcher = async (url) =>
      url === CAS
        ? { url, status: 200, contentType: "text/html", body: CASACION_HTML }
        : url === PDF_URL
          ? { url, status: 200, contentType: "application/pdf", body: "", bytes: makePdf([PAGE1, PAGE2]) }
          : Promise.reject(new Error("sin red"));
    const r = await importJudgmentFromUrl(CAS, fetcher);
    // los datos del texto mandan sobre los de la página (fecha del rótulo, IUE)
    expect(r.values).toMatchObject({ court: "SCJ", decidedAt: "2025-03-31", judgmentNumber: "57/2025", iue: "2-1234/2023", sourceUrl: CAS });
    expect(r.values?.text).toMatch(/^Sentencia Nº 57/);
    expect(r.pdfUrl).toBe(PDF_URL);
    // si el PDF no baja, quedan los datos de la página y el enlace para abrirlo
    const r2 = await importJudgmentFromUrl(CAS, async (url) => (url === CAS ? { url, status: 200, contentType: "text/html", body: CASACION_HTML } : { url, status: 500, contentType: "text/html", body: "" }));
    expect(r2).toMatchObject({ ok: true, pdfUrl: PDF_URL, values: { iue: "2-8430/2022" }, notice: expect.stringMatching(/No pude bajar el PDF \(El sitio respondió con un error \(500\)/) });
  });
});
