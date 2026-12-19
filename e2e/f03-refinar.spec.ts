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
    for (const label of await page.locator("section[aria-labelledby='res'] li [data-hit-doc]").allInnerTexts()) expect(label).toMatch(/^CP\b/);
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

  test("F03-H3 ver los resultados agrupados por norma", async ({ page }) => {
    await page.goto("/buscar?q=pena");
    const total = Number((await page.getByRole("heading", { name: /\d+ artículos?/ }).innerText()).match(/\d+/)![0]);
    const vista = page.getByRole("navigation", { name: "Vista de los resultados" });
    await expect(vista.getByRole("link", { name: "artículo" })).toHaveAttribute("aria-current", "page");
    await vista.getByRole("link", { name: "norma" }).click();
    await expect(page).toHaveURL(/vista=normas/);
    // mismo total de artículos, repartido en normas
    await expect(page.getByRole("heading", { name: new RegExp(`^${total} artículos en 2 normas$`) })).toBeVisible();
    await checkA11y(page, "resultados por norma");
    const grupo = page.getByRole("region", { name: /^CP \d+ artículos?/ });
    const n = Number((await grupo.getByRole("heading").innerText()).match(/(\d+) artículos?/)![1]);
    await expect(grupo.getByRole("link", { name: /^Artículo \d+/ })).toHaveCount(Math.min(3, n));
    // la vista se conserva al refinar
    await page.getByRole("searchbox", { name: "Palabras que también deben aparecer" }).fill("homicidio");
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/vista=normas/);
    await expect(page.getByRole("heading", { name: /artículos? en 1 norma$/ })).toBeVisible();
    // «Ver los N artículos de esta norma» pasa a la vista por artículo filtrada
    await page.goto("/buscar?q=art%C3%ADculo&vista=normas");
    const ver = page.getByRole("link", { name: /^Ver los \d+ artículos de esta norma$/ });
    await expect(ver).toHaveCount(1); // solo la norma con más de 3 coincidencias
    const cuantos = Number((await ver.innerText()).match(/\d+/)![0]);
    await ver.click();
    await expect(page.getByRole("heading", { name: `${cuantos} artículos` })).toBeVisible();
    await expect(page).toHaveURL(/norma=/);
    await expect(page).not.toHaveURL(/vista=normas/);
    await expect(page.getByRole("navigation", { name: "Vista de los resultados" })).toHaveCount(0);
  });
});
