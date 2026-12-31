import { checkA11y, docHref, expect, hydrated, noHorizontalOverflow, test } from "./fixtures";

// Todas las pantallas, vacías y con datos, en escritorio y teléfono.
const SCREENS = ["/", "/buscar?q=pena", "/buscar?q=art%C3%ADculo&vista=normas", "/buscar?q=zzxqw", "/explorar", "/explorar?orden=anio", "/sentencias", "/sentencias/nueva", "/favoritos", "/notas", "/calcular/plazos", "/calcular/plazos/inhabiles"];

for (const [name, viewport] of [
  ["escritorio", { width: 1440, height: 900 }],
  ["teléfono", { width: 390, height: 844 }],
] as const) {
  test.describe(`A11Y ${name}`, () => {
    test.use({ viewport });

    // una prueba por pantalla: juntas rozaban los 30 segundos y fallaban por tiempo, no por accesibilidad
    for (const url of SCREENS) {
      test(`${url} cumple WCAG A/AA y no desborda`, async ({ page }) => {
        await page.goto(url);
        await checkA11y(page, `${name} ${url}`);
        await noHorizontalOverflow(page);
      });
    }

    test("norma e índice cumplen WCAG A/AA y no desbordan", async ({ page }) => {
      const cpp = await docHref(page, "CPP");
      await page.goto(cpp);
      await checkA11y(page, `${name} documento`);
      await page.goto(`${cpp}/indice`);
      await checkA11y(page, `${name} índice`);
      await noHorizontalOverflow(page);
    });
  });
}

test.describe("A11Y menú móvil", () => {
  test.use({ viewport: { width: 390, height: 844 } });
  test("se abre con teclado y cumple", async ({ page }) => {
    await page.goto("/");
    await hydrated(page);
    const menu = page.getByText("Menú", { exact: true });
    await menu.focus();
    await page.keyboard.press("Enter");
    await expect(page.getByRole("link", { name: "Sentencias", exact: true })).toBeVisible();
    await checkA11y(page, "menú abierto");
  });
});

test("A11Y índice: desplegar con teclado sin entrar al enlace", async ({ page }) => {
  await page.goto(`${await docHref(page, "CPP")}/indice`);
  await hydrated(page);
  const toggle = page.getByRole("button", { name: "Plegar Libro I", exact: true });
  await toggle.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("button", { name: "Desplegar Libro I", exact: true })).toHaveAttribute("aria-expanded", "false");
  await expect(page.getByRole("link", { name: /Título I · DE LOS PRINCIPIOS/ })).toBeHidden();
  await expect(page).toHaveURL(/\/indice$/);
  await page.keyboard.press("Enter");
  await expect(page.getByRole("link", { name: /Título I · DE LOS PRINCIPIOS/ })).toBeVisible();
});
