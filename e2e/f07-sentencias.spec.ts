import { checkA11y, counts, expect, hydrated, test } from "./fixtures";
import type { Page } from "@playwright/test";
import { makePdf, paragraphsPage } from "../test/helpers/pdf";

async function cargar(page: Page, v: { sede: string; numero: string; fecha: string; iue?: string; texto: string }) {
  await page.goto("/sentencias/nueva");
  await hydrated(page);
  await page.getByLabel("Sede").fill(v.sede);
  await page.getByLabel("Número").fill(v.numero);
  await page.getByLabel("Fecha").fill(v.fecha);
  if (v.iue) await page.getByLabel("IUE").fill(v.iue);
  await page.getByLabel("Texto").fill(v.texto);
  await page.getByRole("button", { name: "Guardar sentencia" }).click();
  await expect(page.getByRole("heading", { level: 1, name: new RegExp(`Sentencia N° ${v.numero.replace("/", "\\/")}`) })).toBeVisible();
  await hydrated(page);
}

test.describe("F07 sentencias: carga, citas detectadas e historia del caso", () => {
  test("F07-H1 cargar, confirmar citas y verlas en el artículo", async ({ page, request }) => {
    await page.goto("/sentencias");
    await expect(page.getByText("Todavía no cargaste sentencias.")).toBeVisible();
    await page.goto("/sentencias/nueva");
    await checkA11y(page, "formulario de sentencia");
    await cargar(page, {
      sede: "TAP 1º",
      numero: "77/2026",
      fecha: "2026-03-10",
      texto: "Se aplican los arts. 266 y 81 bis del CPP.\nEl art. 310 del Código Penal y la Ley N° 19.889.",
    });
    await checkA11y(page, "sentencia");
    await expect(page.getByRole("region", { name: "Herramientas de la sentencia" }).getByText(/3 por revisar/)).toBeVisible();
    await expect(page.getByText("la norma no está cargada")).toBeVisible();
    await page.getByRole("button", { name: "Descartar CP, art. 310" }).click();
    await page.getByRole("button", { name: "Vincular las 2" }).click();
    // el panel sigue abierto aunque ya no quede nada por revisar
    await expect(page.getByRole("heading", { name: "Ya vinculadas" })).toBeVisible();
    await expect(page.getByText(/por revisar/)).toHaveCount(0);
    const c = await counts(request);
    expect(c.links).toBe(2);
    expect(c.dismissed).toBe(1);

    // un enlace por artículo de la lista
    await expect(page.getByRole("link", { name: "81 bis del CPP" })).toHaveAttribute("href", /#art-81-bis$/);
    await page.getByRole("link", { name: "arts. 266", exact: true }).click();
    await expect(page).toHaveURL(/#art-266$/);
    await page.locator("#art-266").getByText(/^(Vínculos|\+ Vínculo)/).click();
    await expect(page.locator("#art-266").getByText("Citado por")).toBeVisible();
    await expect(page.locator("#art-266").getByText("(cita detectada)")).toBeVisible();
  });

  test("F07-N1 error de validación no borra lo escrito; doble envío crea una", async ({ page, request }) => {
    await page.goto("/sentencias/nueva");
    await hydrated(page);
    await page.getByLabel("Sede").fill("SCJ");
    await page.getByLabel("Número").fill("1/2024");
    await page.getByLabel("Fecha").fill("2024-02-28");
    // el campo de fecha del navegador ya impide fechas imposibles; el servidor valida el texto
    await page.getByLabel("Texto").fill("   \n  ");
    await page.getByRole("button", { name: "Guardar sentencia" }).click();
    await expect(page.getByText("Pegá el texto de la sentencia.")).toBeVisible();
    await expect(page.getByLabel("Sede")).toHaveValue("SCJ");
    await expect(page.getByLabel("Fecha")).toHaveValue("2024-02-28");
    await page.getByLabel("Texto").fill("Texto de prueba.");
    await page.getByRole("button", { name: "Guardar sentencia" }).dblclick();
    await expect(page.getByRole("heading", { level: 1, name: /Sentencia N° 1\/2024/ })).toBeVisible();
    expect((await counts(request)).judgments).toBe(1);
  });

  test("F07-H2 historia del caso por IUE", async ({ page }) => {
    await cargar(page, { sede: "JLP 3º", numero: "10/2023", fecha: "2023-03-01", iue: "2-1111/2023", texto: "Primera instancia." });
    await cargar(page, { sede: "TAP 2º", numero: "200/2023", fecha: "2023-09-15", iue: "2-1111/2023", texto: "Apelación." });
    const hist = page.getByRole("region", { name: "Historia del caso" });
    await hist.getByRole("button", { name: "JLP 3º 10/2023 es la instancia anterior" }).click();
    await expect(hist.getByRole("listitem")).toHaveCount(2);
    await expect(hist.getByText("TAP 2º 200/2023 (esta sentencia)")).toBeVisible();
    await checkA11y(page, "historia del caso");
    await hist.getByRole("link", { name: "JLP 3º 10/2023" }).click();
    await expect(page.getByRole("region", { name: "Historia del caso" }).getByRole("link", { name: "TAP 2º 200/2023" })).toBeVisible();
  });

  test("F07-N2 borrar sentencia pide confirmación", async ({ page, request }) => {
    await cargar(page, { sede: "SCJ", numero: "5/2024", fecha: "2024-05-05", texto: "Texto." });
    page.once("dialog", (d) => d.dismiss());
    await page.getByRole("button", { name: "Borrar sentencia" }).click();
    expect((await counts(request)).judgments).toBe(1);
    page.once("dialog", (d) => d.accept());
    await page.getByRole("button", { name: "Borrar sentencia" }).click();
    await expect(page).toHaveURL(/\/sentencias$/);
    expect((await counts(request)).judgments).toBe(0);
  });
});

test.describe("F07 importar sentencias (FT24)", () => {
  const PDF_TEXT = [
    "//tencia Nº 57 MINISTRO REDACTOR:",
    "DOCTOR JUAN PEREZ GOMEZ",
    "Montevideo, treinta y uno de marzo de dos mil veinticinco",
    "VISTOS:",
    "Para sentencia definitiva, estos autos caratulados:",
    "“AA – UN DELITO DE RAPIÑA - CASACIÓN PENAL”, IUE:",
    "2-1234/2023, venidos a conocimiento de la Suprema Corte",
    "de Justicia en virtud del recurso de casación",
    "interpuesto por la defensa contra la sentencia",
    "definitiva Nº 12/2024 del Tribunal de Apelaciones en lo",
    "Penal de 2º Turno, que aplicó el art. 344 del CP.",
  ].join("\n");

  test("F07-H3 completar los datos desde el texto pegado de un PDF", async ({ page }) => {
    await page.goto("/sentencias/nueva");
    await hydrated(page);
    await page.getByLabel("Sede").fill("Mi sede");
    await page.getByLabel("Texto").fill(PDF_TEXT);
    await page.getByRole("button", { name: "Completar desde el texto" }).click();
    const status = page.getByRole("status");
    await expect(status).toContainText("Completé número, fecha, IUE, materia, tipo, código procesal y redactor.");
    await expect(status).toContainText("Sugerí el CPP de 2017 por: IUE de 2023");
    await expect(status).toContainText(/Uní \d+ renglones/);
    // lo que escribió el usuario no se pisa
    await expect(page.getByLabel("Sede")).toHaveValue("Mi sede");
    await expect(page.getByLabel("Número")).toHaveValue("57/2025");
    await expect(page.getByLabel("Tipo")).toHaveValue("definitiva");
    await expect(page.getByLabel("Fecha")).toHaveValue("2025-03-31");
    await expect(page.getByLabel("IUE")).toHaveValue("2-1234/2023");
    await expect(page.getByLabel("Texto")).toHaveValue(/caratulados: “AA – UN DELITO DE RAPIÑA - CASACIÓN PENAL”, IUE: 2-1234\/2023, venidos/);
    await checkA11y(page, "formulario con datos completados");
    await page.getByLabel("Sede").fill("SCJ");
    await page.getByRole("button", { name: "Guardar sentencia" }).click();
    await expect(page.getByRole("heading", { level: 1, name: /Sentencia N° 57\/2025 – SCJ/ })).toBeVisible();
  });

  test("F07-H5 código procesal de la causa: sugerido, guardado y aplicado a las citas", async ({ page }) => {
    await page.goto("/sentencias/nueva");
    await hydrated(page);
    await page.getByLabel("Sede").fill("TAP 2º");
    await page.getByLabel("Número").fill("88/2019");
    await page.getByLabel("Fecha").fill("2019-06-01");
    await page.getByLabel("Texto").fill("IUE 2-777/2015.\nSe dispuso el procesamiento con prisión de AA. Rige el art. 266 del CPP.");
    await page.getByRole("button", { name: "Completar desde el texto" }).click();
    await expect(page.getByRole("status")).toContainText("Sugerí el CPP de 1980 por: IUE de 2015, «auto de procesamiento». Es una pista, no una certeza: confirmalo.");
    await expect(page.getByLabel("Código procesal de la causa")).toHaveValue("1980");
    await page.getByRole("button", { name: "Guardar sentencia" }).click();
    await expect(page.getByRole("heading", { level: 1, name: /Sentencia N° 88\/2019/ })).toBeVisible();
    await expect(page.getByText("CPP de 1980 (Decreto-Ley 15.032)")).toBeVisible();
    // el CPP de 1980 no está cargado en la base de prueba: la cita se lista como no cargada (panel cerrado)
    await page.getByRole("region", { name: "Herramientas de la sentencia" }).getByText(/^Citas detectadas/).click();
    await expect(page.getByText("CPP 1980, art. 266")).toBeVisible();

    // sin indicar: «CPP» vuelve a ser el de 2017, y la ficha avisa con la sugerencia
    await page.getByRole("link", { name: "Editar datos" }).click();
    await hydrated(page);
    await page.getByLabel("Código procesal de la causa").selectOption("");
    await page.getByRole("button", { name: "Guardar cambios" }).click();
    await expect(page.getByText(/Sin indicar: «CPP» a secas se toma como el de 2017/)).toBeVisible();
    await expect(page.getByText("Las pistas apuntan al CPP de 1980 (IUE de 2015, «auto de procesamiento»).")).toBeVisible();
    await expect(page.getByText("CPP, art. 266")).toBeVisible();
    await checkA11y(page, "sentencia sin código procesal");
  });

  test("F07-N3 un enlace de otro sitio se rechaza sin salir a la red", async ({ page }) => {
    await page.goto("/sentencias/nueva");
    await hydrated(page);
    await page.getByLabel("Enlace de la sentencia").fill("https://example.com/sentencia/1");
    await page.getByRole("button", { name: "Traer datos" }).click();
    await expect(page.getByRole("status")).toContainText("Por ahora solo importo enlaces del Poder Judicial");
    await page.getByRole("button", { name: "Completar desde el texto" }).click();
    await expect(page.getByRole("status")).toContainText("Primero pegá el texto");
  });

  test("F07-H4 leer un PDF subido completa datos y texto", async ({ page }) => {
    const pdf = makePdf([
      paragraphsPage([
        ["Sentencia Nº 57 MINISTRO REDACTOR:"],
        ["DOCTOR JUAN PEREZ GOMEZ"],
        ["Montevideo, treinta y uno de marzo de dos mil veinticinco"],
        ["VISTOS:"],
        [
          "Para sentencia definitiva, estos autos caratulados: AA - UN",
          "DELITO DE RAPIÑA - CASACIÓN PENAL, IUE: 2-1234/2023, venidos",
          "a conocimiento de la Suprema Corte de Justicia en virtud del",
          "recurso de casación interpuesto por la defensa contra la",
          "sentencia del Tribunal, que aplicó el art. 344 del Código Penal.",
        ],
      ]),
    ]);
    await page.goto("/sentencias/nueva");
    await hydrated(page);
    await page.getByRole("button", { name: "Leer PDF" }).click();
    await expect(page.getByRole("status")).toContainText("Elegí un archivo PDF.");
    await page.getByLabel("PDF de la sentencia").setInputFiles({ name: "sentencia.pdf", mimeType: "application/pdf", buffer: Buffer.from(pdf) });
    await page.getByRole("button", { name: "Leer PDF" }).click();
    await expect(page.getByRole("status")).toContainText("Completé sede, número, fecha, IUE, materia, tipo, código procesal, redactor y el texto.");
    await expect(page.getByRole("status")).toContainText("Leí el PDF (1 página)");
    await expect(page.getByLabel("Número")).toHaveValue("57/2025");
    await expect(page.getByLabel("Tipo")).toHaveValue("definitiva");
    await expect(page.getByLabel("Texto")).toHaveValue(/caratulados: AA - UN DELITO DE RAPIÑA - CASACIÓN PENAL, IUE: 2-1234\/2023, venidos/);
    await checkA11y(page, "formulario tras leer un PDF");
    await page.getByRole("button", { name: "Guardar sentencia" }).click();
    await expect(page.getByRole("heading", { level: 1, name: /Sentencia N° 57\/2025 – SCJ/ })).toBeVisible();
  });

  test("F07-H6b un PDF de más de 300 páginas avisa que el texto quedó incompleto, también al guardar", async ({ page }) => {
    const pdf = makePdf(Array.from({ length: 301 }, (_, i) => [{ x: 72, y: 700, text: `Contenido de la hoja ${i + 1}` }]));
    await page.goto("/sentencias/nueva");
    await hydrated(page);
    await page.getByLabel("PDF de la sentencia").setInputFiles({ name: "larga.pdf", mimeType: "application/pdf", buffer: Buffer.from(pdf) });
    await page.getByRole("button", { name: "Leer PDF" }).click();
    await expect(page.getByRole("status")).toContainText("Leí 300 de las 301 páginas del PDF: el texto está incompleto.");
    await expect(page.getByRole("status")).not.toContainText("Leí el PDF (");
    const aviso = page.getByRole("alert").filter({ hasText: "Texto incompleto" });
    await expect(aviso).toContainText("leí 300 de las 301 páginas");
    await expect(page.getByRole("button", { name: "Guardar texto incompleto" })).toBeVisible();
    await checkA11y(page, "aviso de texto incompleto");
    await page.getByRole("button", { name: "Ya agregué lo que faltaba" }).click();
    await expect(aviso).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Guardar sentencia" })).toBeVisible();
  });

  test("F07-H6 filtrar por tipo y por tema de la BJN", async ({ page }) => {
    const datos = [
      { numero: "10/2025", tipo: "interlocutoria", resumen: "DERECHO PROCESAL PENAL → MEDIDAS CAUTELARES → PRISIÓN PREVENTIVA" },
      { numero: "11/2025", tipo: "definitiva", resumen: "DERECHO PROCESAL PENAL → MEDIDAS CAUTELARES → PRISIÓN PREVENTIVA\nDERECHO PENAL → DE LAS PENAS → MONTO" },
      { numero: "12/2025", tipo: "definitiva", resumen: "DERECHO PENAL → DELITOS CONTRA LA PROPIEDAD → HURTO" },
    ];
    for (const d of datos) {
      await page.goto("/sentencias/nueva");
      await hydrated(page);
      await page.getByLabel("Sede").fill("TAP 2º");
      await page.getByLabel("Número").fill(d.numero);
      await page.getByLabel("Fecha").fill("2025-06-01");
      await page.getByLabel("Texto").fill(`Texto de la sentencia ${d.numero}.`);
      await page.getByLabel("Tipo").selectOption(d.tipo);
      await page.getByLabel("Resumen").fill(d.resumen);
      await page.getByRole("button", { name: "Guardar sentencia" }).click();
      await expect(page.getByRole("heading", { level: 1, name: new RegExp(`Sentencia N° ${d.numero.replace("/", "\\/")}`) })).toBeVisible();
    }

    // la lista de temas, con cuántas tiene cada uno, lleva a sus sentencias
    await page.goto("/sentencias/temas");
    await checkA11y(page, "temas");
    const tema = page.getByRole("link", { name: /MEDIDAS CAUTELARES → PRISIÓN PREVENTIVA\s*2/ });
    await expect(tema).toBeVisible();
    await tema.click();
    await expect(page.getByText(/de 2 que coinciden/)).toBeVisible();
    await expect(page.getByLabel(/^Tema/)).toHaveValue("MEDIDAS CAUTELARES → PRISIÓN PREVENTIVA");

    // tema escrito sin tildes + tipo
    await page.getByLabel(/^Tema/).fill("prision preventiva");
    await page.locator('select[name="tipo"]').selectOption("interlocutoria");
    await page.getByRole("button", { name: "Filtrar" }).click();
    await expect(page.getByText(/de 1 que coinciden/)).toBeVisible();
    await expect(page.getByRole("link", { name: /Sent\. interloc\. 10\/2025/ })).toBeVisible();
    await checkA11y(page, "sentencias filtradas por tema");
  });

  test("F07-H7 sede escrita de otra forma toma el nombre existente; página de unificar", async ({ page }) => {
    await cargar(page, { sede: "Tribunal Apelaciones Penal 2º Tº", numero: "20/2025", fecha: "2025-06-01", texto: "Texto veinte." });
    await cargar(page, { sede: "TAP 2°", numero: "21/2025", fecha: "2025-06-02", texto: "Texto veintiuno." });
    await expect(page.getByRole("heading", { level: 1 })).toContainText("Tribunal Apelaciones Penal 2º Tº");
    await page.goto("/sentencias/tribunales");
    await expect(page.getByText("No hay tribunales con más de un nombre.")).toBeVisible();
    await checkA11y(page, "unificar tribunales");
  });

  test("F07-H8 desde el artículo, las sentencias que lo citan", async ({ page }) => {
    await cargar(page, { sede: "TAP 3º", numero: "30/2026", fecha: "2026-04-01", texto: "Se aplica el art. 266 del CPP al caso." });
    await page.getByRole("link", { name: "art. 266 del CPP" }).first().click();
    await expect(page).toHaveURL(/#art-266$/);
    const cita = page.locator("#art-266").getByRole("link", { name: /1 sentencia lo cita/ });
    await expect(cita).toBeVisible();
    await cita.click();
    await expect(page.getByText(/Sentencias que citan/)).toBeVisible();
    await expect(page.getByText(/de 1 que coinciden/)).toBeVisible();
    await expect(page.getByRole("link", { name: /30\/2026/ })).toBeVisible();
    await checkA11y(page, "sentencias que citan un artículo");
  });
});
