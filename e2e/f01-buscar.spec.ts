import { checkA11y, expect, noHorizontalOverflow, test } from "./fixtures";

test.describe("F01 buscar por texto y leer el artículo", () => {
  test("F01-H1 de la búsqueda al artículo", async ({ page }) => {
    await page.goto("/");
    await checkA11y(page, "inicio");
    await page.getByRole("searchbox", { name: "Buscar en las normas" }).first().fill("imparciales");
    await page.keyboard.press("Enter");
    await expect(page.getByRole("heading", { name: "1 artículo" })).toBeVisible();
    await checkA11y(page, "resultados");
    await page.getByRole("link", { name: /Juez natural/ }).click();
    await expect(page).toHaveURL(/#art-2$/);
    await expect(page.locator("#art-2")).toBeInViewport();
    await expect(page.locator("#art-2").getByText("imparciales", { exact: false }).first()).toBeVisible();
    await checkA11y(page, "documento");
  });

  test("F01-E1 sin tildes encuentra con tildes", async ({ page }) => {
    await page.goto("/buscar?q=victima");
    await expect(page.getByRole("link", { name: /Derechos y facultades de la víctima/ })).toBeVisible();
  });

  test("F01-E2 ningún resultado", async ({ page }) => {
    await page.goto("/buscar?q=zzxqw");
    await expect(page.getByRole("heading", { name: "Ningún artículo contiene todas esas palabras." })).toBeVisible();
    await checkA11y(page, "sin resultados");
  });

  test("F01-E3 consulta vacía, de símbolos o muy larga", async ({ page }) => {
    await page.goto("/buscar?q=");
    await expect(page.getByText("Escribí una o más palabras")).toBeVisible();
    await page.goto(`/buscar?q=${encodeURIComponent('"*() OR NEAR')}`);
    await expect(page.getByRole("heading", { name: "Buscar" })).toBeVisible();
    await page.goto(`/buscar?q=${encodeURIComponent("pena ".repeat(400))}`);
    await expect(page.getByRole("heading", { name: "Buscar" })).toBeVisible();
  });

  test("F01-E4 buscar dentro del documento resalta y cuenta", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("link", { name: /^CPP / }).click();
    await page.getByRole("searchbox", { name: /Buscar en esta norma/ }).fill("víctima");
    await page.keyboard.press("Enter");
    await expect(page.locator("mark[data-hit]").first()).toBeVisible();
  });

  test.describe("F01-E5 ancho de teléfono", () => {
    test.use({ viewport: { width: 390, height: 844 } });
    test("sin desborde en inicio, resultados y documento", async ({ page }) => {
      for (const url of ["/", "/buscar?q=pena", "/explorar", "/sentencias", "/favoritos", "/notas"]) {
        await page.goto(url);
        await noHorizontalOverflow(page);
      }
      await page.goto("/");
      await page.getByRole("link", { name: /^CPP / }).click();
      await noHorizontalOverflow(page);
      await checkA11y(page, "documento en teléfono");
    });
  });
});
