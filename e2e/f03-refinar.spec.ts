import { checkA11y, expect, test } from "./fixtures";

test.describe("F03 refinar resultados", () => {
  test("F03-H1 filtrar por norma y ordenar", async ({ page }) => {
    await page.goto("/buscar?q=pena");
    const total = page.getByRole("heading", { name: /\d+ artículos?/ });
    const before = Number((await total.innerText()).match(/\d+/)![0]);
    await page.getByText("Filtros y orden").click();
    await checkA11y(page, "filtros abiertos");
    await page.getByLabel("Norma", { exact: true }).selectOption({ label: "CP – Código Penal" });
    await page.getByRole("button", { name: "Aplicar" }).click();
    await expect(page).toHaveURL(/norma=/);
    const after = Number((await total.innerText()).match(/\d+/)![0]);
    expect(after).toBeLessThanOrEqual(before);
    for (const label of await page.locator("section[aria-labelledby='res'] li p.text-xs").allInnerTexts()) expect(label).toMatch(/^CP\b/);
    await expect(page.getByRole("link", { name: "Quitar filtros" })).toBeVisible();
  });

  test("F03-H2 buscar dentro de los resultados suma palabras", async ({ page }) => {
    await page.goto("/buscar?q=pena");
    await page.getByRole("searchbox", { name: "Palabras que también deben aparecer" }).fill("homicidio");
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/q=pena(\+|%20)homicidio/);
    await expect(page.getByRole("link", { name: /Homicidio/ })).toBeVisible();
  });

  test("F03-E1 filtros que dejan cero resultados", async ({ page }) => {
    await page.goto("/buscar?q=pena&desde=2030");
    await expect(page.getByRole("heading", { name: "Ningún artículo contiene todas esas palabras." })).toBeVisible();
    await expect(page.getByRole("link", { name: "Quitar filtros" })).toBeVisible();
  });

  test("F03-N1 parámetros inválidos no rompen", async ({ page }) => {
    const r = await page.goto("/buscar?q=pena&desde=abc&hasta=-1&orden=x&tipo=%27&page=999999");
    expect(r?.status()).toBeLessThan(500);
  });
});
