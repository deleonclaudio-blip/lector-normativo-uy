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
