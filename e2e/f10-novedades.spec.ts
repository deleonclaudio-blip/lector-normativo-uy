import { checkA11y, expect, test } from "./fixtures";

test.describe("F10 novedades normativas", () => {
  test("F10-H1 revisar ahora en IMPO: sin cambios, nada se toca", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("link", { name: "Novedades" }).click();
    await expect(page.getByRole("heading", { name: "Novedades normativas" })).toBeVisible();
    await expect(page.getByText("Todavía no se hizo ninguna revisión automática.")).toBeVisible();
    await page.getByRole("button", { name: "Revisar ahora en IMPO" }).click();
    await expect(page.getByText(/2 norma\(s\) leídas en IMPO · sin cambios/)).toBeVisible();
    await expect(page.getByText("Ningún artículo cambió en este período.")).toBeVisible();
    await checkA11y(page, "novedades normativas");
  });
});

test("F10-H2 nota de origen de IMPO en la norma, el texto exportado y la impresión", async ({ page }) => {
  await page.goto("/explorar");
  await page.getByRole("link", { name: /Código Penal/ }).first().click();
  const fuente = page.getByRole("complementary", { name: "Fuente y vigencia" });
  await expect(fuente.getByRole("link", { name: "Licencia de Datos Abiertos – Uruguay" })).toHaveAttribute("href", /licencia-de-datos-abiertos\.pdf$/);
  await expect(fuente).toContainText("CADEF reorganizó el texto por artículos");
  const id = new URL(page.url()).pathname.split("/")[2];
  for (const path of [`/doc/${id}/exportar`, `/doc/${id}/imprimir`]) {
    const body = await (await page.request.get(path)).text();
    expect(body, path).toContain("bajo la Licencia de Datos Abiertos – Uruguay");
    expect(body, path).toContain("CADEF reorganizó el texto");
  }
});
