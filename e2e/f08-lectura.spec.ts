import type { Page } from "@playwright/test";
import { expect, hydrated, test } from "./fixtures";

/** El artículo guardado como posición de lectura en este navegador. */
const guardada = (page: Page) =>
  page.evaluate(() => {
    const k = Object.keys(localStorage).find((x) => x.startsWith("lector:posicion:"));
    return k ? (JSON.parse(localStorage.getItem(k)!) as { anchor: string }).anchor : null;
  });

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

  test("F08-E2 moverse antes de que la página termine de cargar también guarda la posición", async ({ page }) => {
    // el código de la app se retiene hasta después del movimiento: es lo que pasa en un equipo o una red lentos
    let soltar = () => {};
    const retenido = new Promise<void>((r) => (soltar = r));
    await page.route(/\/_next\/static\/.*\.js/, async (route) => {
      await retenido;
      await route.continue();
    });
    await page.goto("/buscar?q=cpp 266", { waitUntil: "commit" });
    await expect(page.locator("#art-266")).toBeInViewport();
    const antes = await page.evaluate(() => scrollY);
    await page.mouse.wheel(0, 40);
    await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(antes);
    soltar();
    await expect.poll(() => guardada(page)).toBe("art-266");
  });

  test("F08-E3 salir enseguida después de moverse no pierde la posición", async ({ page }) => {
    await page.goto("/buscar?q=cpp 266");
    await hydrated(page);
    const antes = await page.evaluate(() => scrollY);
    await page.mouse.wheel(0, 40);
    await expect.poll(() => page.evaluate(() => scrollY), { intervals: [10] }).toBeGreaterThan(antes);
    await page.goto("/");
    expect(await guardada(page)).toBe("art-266");
  });

  test("F08-E4 abrir un artículo sin moverse no pisa la posición guardada", async ({ page }) => {
    await page.goto("/buscar?q=cpp 266");
    await hydrated(page);
    await page.mouse.wheel(0, 40);
    await expect.poll(() => guardada(page)).toBe("art-266");
    await page.goto("/buscar?q=cpp 81");
    await hydrated(page);
    await expect(page.locator("#art-81")).toBeInViewport();
    await page.goto("/");
    expect(await guardada(page)).toBe("art-266");
  });
});
