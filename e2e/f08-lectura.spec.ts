import { expect, hydrated, test } from "./fixtures";

test.describe("F08 punto de lectura", () => {
  test("F08-H1 seguir leyendo en el inicio y al reabrir", async ({ page }) => {
    await page.goto("/buscar?q=cpp 266");
    await hydrated(page);
    await page.mouse.wheel(0, 40);
    await page.waitForTimeout(700); // la posición se guarda con una pausa
    await page.goto("/");
    await page.getByRole("link", { name: "CPP, art. 266" }).waitFor();

    await page.getByRole("link", { name: /^CPP / }).click();
    await hydrated(page);
    const aviso = page.getByText("Seguías en art. 266.");
    await expect(aviso).toBeVisible();
    await page.getByRole("button", { name: "Ir ahí" }).click();
    await expect(page.locator("#art-266")).toBeInViewport();
    await expect(aviso).toBeHidden();
  });

  test("F08-E1 el aviso se alcanza con el teclado", async ({ page }) => {
    await page.goto("/buscar?q=cpp 266");
    await hydrated(page);
    await page.mouse.wheel(0, 40);
    await page.waitForTimeout(700);
    await page.goto("/");
    await page.getByRole("link", { name: /^CPP / }).click();
    await hydrated(page);
    let reached = false;
    for (let i = 0; i < 60 && !reached; i++) {
      await page.keyboard.press("Tab");
      reached = await page.evaluate(() => document.activeElement?.textContent === "Ir ahí");
    }
    expect(reached).toBe(true);
    await page.keyboard.press("Enter");
    await expect(page.locator("#art-266")).toBeInViewport();
  });
});
