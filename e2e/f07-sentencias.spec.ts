import { checkA11y, counts, expect, hydrated, test } from "./fixtures";
import type { Page } from "@playwright/test";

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
    await expect(page.getByText(/3 por revisar/)).toBeVisible();
    await expect(page.getByText("la norma no está cargada")).toBeVisible();
    await page.getByRole("button", { name: "Descartar CP, art. 310" }).click();
    await page.getByRole("button", { name: "Vincular las 2" }).click();
    // el panel sigue abierto aunque ya no quede nada por revisar
    await expect(page.getByRole("heading", { name: "Ya vinculadas" })).toBeVisible();
    await expect(page.getByText(/por revisar/)).toHaveCount(0);
    const c = await counts(request);
    expect(c.links).toBe(2);
    expect(c.dismissed).toBe(1);

    await page.getByRole("link", { name: "arts. 266 y 81 bis del CPP" }).click();
    await expect(page).toHaveURL(/#art-266$/);
    await page.locator("#art-266").getByText(/^Vínculos/).click();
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
