import { expect, test } from "./fixtures";

const go = async (page: import("@playwright/test").Page, q: string) => {
  await page.goto("/");
  await page.getByRole("searchbox", { name: "Buscar en las normas" }).first().fill(q);
  await page.keyboard.press("Enter");
};

test.describe("F02 ir directo por número", () => {
  test("F02-H1 «cpp 266» abre el artículo", async ({ page }) => {
    await go(page, "cpp 266");
    await expect(page).toHaveURL(/\/doc\/[^/]+#art-266$/);
    await expect(page.locator("#art-266")).toBeInViewport();
  });

  test("F02-H2 variantes de escritura", async ({ page }) => {
    for (const [q, anchor] of [
      ["CP art. 310 bis", "art-310-bis"],
      ["cp artículo 310-bis", "art-310-bis"],
      ["Ley 19.293 art. 81", "art-81"],
    ]) {
      await go(page, q);
      await expect(page, q).toHaveURL(new RegExp(`#${anchor}$`));
    }
    await go(page, "ley 19293");
    await expect(page.getByRole("heading", { level: 1, name: /Código del Proceso Penal/ })).toBeVisible();
    await go(page, "19.293");
    await expect(page.getByRole("heading", { level: 1, name: /Código del Proceso Penal/ })).toBeVisible();
  });

  test("F02-N1 artículo o norma que no están cargados", async ({ page }) => {
    await go(page, "cpp 999");
    await expect(page.getByText("No encontré esa norma o artículo entre las normas cargadas.")).toBeVisible();
    await go(page, "ley 19.580");
    await expect(page.getByText("No encontré esa norma o artículo entre las normas cargadas.")).toBeVisible();
  });

  test("F02-N2 documento borrado o inexistente da 404", async ({ page, problems }) => {
    const r = await page.goto("/doc/no-existe");
    expect(r?.status()).toBe(404);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await page.waitForLoadState("networkidle");
    // el 404 es lo esperado: el navegador lo informa en consola
    for (let i = problems.length - 1; i >= 0; i--) if (/status of 404/.test(problems[i])) problems.splice(i, 1);
  });
});
