import { checkA11y, counts, expect, hydrated, test } from "./fixtures";

test.describe("F04 seguir la cadena normativa", () => {
  test("F04-H1 vincular, seguir el vínculo y volver al punto de lectura", async ({ page, request }) => {
    await page.goto("/buscar?q=cpp 266");
    await hydrated(page);
    const art = page.locator("#art-266");
    await art.getByText(/^(Vínculos|\+ Vínculo)/).click();
    await art.getByRole("button", { name: "+ Vincular" }).click();
    await checkA11y(page, "formulario de vínculo");
    await art.getByLabel("Destino").fill("cp 310");
    await art.getByLabel("Comentario").fill("para clase: tipicidad");
    await art.getByRole("button", { name: "Guardar vínculo" }).dblclick();
    await expect(art.getByRole("link", { name: "CP, art. 310" })).toBeVisible();
    expect((await counts(request)).links, "doble clic: un solo vínculo").toBe(1);

    await art.getByRole("link", { name: "CP, art. 310" }).click();
    await expect(page).toHaveURL(/#art-310$/);
    await hydrated(page);
    const target = page.locator("#art-310");
    await target.getByText(/^(Vínculos|\+ Vínculo)/).click();
    await expect(target.getByRole("link", { name: "CPP, art. 266" })).toBeVisible();

    await page.getByRole("button", { name: "← Volver a CPP, art. 266" }).click();
    await expect(page).toHaveURL(/#art-266$/);
    await expect(page.locator("#art-266")).toBeInViewport();
  });

  test("F04-N1 destino que no está cargado", async ({ page, request }) => {
    await page.goto("/buscar?q=cp 2");
    await hydrated(page);
    const art = page.locator("#art-2");
    await art.getByText(/^(Vínculos|\+ Vínculo)/).click();
    await art.getByRole("button", { name: "+ Vincular" }).click();
    await art.getByLabel("Destino").fill("ley 19.580 art. 5");
    await art.getByRole("button", { name: "Guardar vínculo" }).click();
    await expect(art.getByRole("alert")).toContainText("No encontré ese destino");
    await expect(art.getByLabel("Destino"), "lo escrito no se pierde").toHaveValue("ley 19.580 art. 5");
    expect((await counts(request)).links).toBe(0);
  });

  test("F04-N2 vincular un artículo consigo mismo y quitar", async ({ page, request }) => {
    await page.goto("/buscar?q=cp 2");
    await hydrated(page);
    const art = page.locator("#art-2");
    await art.getByText(/^(Vínculos|\+ Vínculo)/).click();
    await art.getByRole("button", { name: "+ Vincular" }).click();
    await art.getByLabel("Destino").fill("cp 2");
    await art.getByRole("button", { name: "Guardar vínculo" }).click();
    await expect(art.getByRole("alert")).toContainText("consigo mismo");
    await art.getByLabel("Destino").fill("cp 1");
    await art.getByRole("button", { name: "Guardar vínculo" }).click();
    await art.getByRole("button", { name: "Quitar vínculo con CP, art. 1" }).click();
    await expect(art.getByText("Sin vínculos todavía.")).toBeVisible();
    expect((await counts(request)).links).toBe(0);
  });

  test("F04-H2 citas del texto de la norma: enlace, volver y «citado en el texto de»", async ({ page }) => {
    await page.goto("/buscar?q=cpp 266");
    await hydrated(page);
    const art = page.locator("#art-266");
    // una cita a la propia norma lleva al artículo en la misma página
    await art.getByRole("link", { name: "artículo 81.2" }).click();
    await expect(page).toHaveURL(/#art-81$/);
    const target = page.locator("#art-81");
    await expect(target).toBeInViewport();
    await target.getByText(/^(Vínculos|\+ Vínculo)/).click();
    // IMPO ya registra esta remisión en sus notas: se muestra una sola vez
    await expect(target.getByRole("link", { name: /art\. 266$/ })).toHaveCount(1);
    await page.getByRole("button", { name: "← Volver a CPP, art. 266" }).click();
    await expect(page).toHaveURL(/#art-266$/);
    // una norma que no está cargada no es un enlace, pero lo dice
    await expect(art.getByText("artículo 80 de la Constitución de la República")).toHaveAttribute("title", "Constitución: no está cargada");
    await checkA11y(page, "artículo con citas en el texto");
    // a otra norma cargada: CPP 81 bis cita el Código Penal
    const bis = page.locator("#art-81-bis");
    await bis.getByRole("link", { name: /^Código Penal artículos 277 BIS/ }).click();
    await expect(page).toHaveURL(/\/doc\/[^#]+$/);
    await expect(page.getByRole("heading", { level: 1, name: /Código Penal/ })).toBeVisible();
  });
  test("F04-H3 un artículo derogado lo dice y muestra por qué norma", async ({ page }) => {
    await page.goto("/buscar?q=cp 310 bis");
    const art = page.locator("#art-310-bis");
    await expect(art.getByText("derogado", { exact: true })).toBeVisible();
    const note = art.getByRole("note");
    await expect(note).toContainText("Este artículo no tiene texto vigente.");
    await expect(note).toContainText(/Derogado\/s por: Ley Nº 19\.645/);
    // la ley que deroga no está cargada: el enlace va a IMPO
    await expect(note.getByRole("link")).toHaveAttribute("href", /^https:\/\/www\.impo\.com\.uy\/bases\/leyes\/19645-2018\//);
    await checkA11y(page, "artículo derogado");
    // el artículo vigente de al lado no lleva marca
    await expect(page.locator("#art-310").getByRole("note")).toHaveCount(0);
  });
});
