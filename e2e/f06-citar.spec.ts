import { checkA11y, expect, hydrated, test } from "./fixtures";

test.describe("F06 citar", () => {
  test.use({ permissions: ["clipboard-read", "clipboard-write"] });

  test("F06-H1 copiar la cita de un artículo", async ({ page }) => {
    await page.goto("/buscar?q=cpp 266");
    await hydrated(page);
    const art = page.locator("#art-266");
    await art.getByRole("button", { name: "Citar" }).click();
    const dialog = page.getByRole("dialog", { name: "Copiar cita" });
    await expect(dialog).toBeVisible();
    await checkA11y(page, "diálogo de cita");
    await dialog.getByRole("button", { name: "Copiar" }).first().click();
    await expect(dialog.getByRole("button", { name: "Copiada ✓" })).toBeVisible();
    const copied = await page.evaluate(() => navigator.clipboard.readText());
    expect(copied).toMatch(/art(ículo|\.) 266/i);
    expect(copied).toMatch(/Proceso Penal|CPP/);
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
  });
});
