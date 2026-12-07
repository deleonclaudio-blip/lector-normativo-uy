import { checkA11y, counts, expect, hydrated, test } from "./fixtures";

test.describe("F04 seguir la cadena normativa", () => {
  test("F04-H1 vincular, seguir el vínculo y volver al punto de lectura", async ({ page, request }) => {
    await page.goto("/buscar?q=cpp 266");
    await hydrated(page);
    const art = page.locator("#art-266");
    await art.getByText(/^Vínculos/).click();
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
    await target.getByText(/^Vínculos/).click();
    await expect(target.getByRole("link", { name: "CPP, art. 266" })).toBeVisible();

    await page.getByRole("button", { name: "← Volver a CPP, art. 266" }).click();
    await expect(page).toHaveURL(/#art-266$/);
    await expect(page.locator("#art-266")).toBeInViewport();
  });

  test("F04-N1 destino que no está cargado", async ({ page, request }) => {
    await page.goto("/buscar?q=cp 2");
    await hydrated(page);
    const art = page.locator("#art-2");
    await art.getByText(/^Vínculos/).click();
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
    await art.getByText(/^Vínculos/).click();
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
});
