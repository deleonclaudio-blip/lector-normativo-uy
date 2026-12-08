import { checkA11y, counts, expect, hydrated, test } from "./fixtures";

test.describe("F05 guardar y retomar", () => {
  test("F05-H1 favorito de artículo y de norma", async ({ page, request }) => {
    await page.goto("/favoritos");
    await expect(page.getByText("Todavía no guardaste nada.")).toBeVisible();
    await checkA11y(page, "favoritos vacío");
    await page.goto("/buscar?q=cpp 266");
    const star = page.locator("#art-266").getByRole("button", { name: "Marcar el artículo 266 como favorito" });
    await expect(star).toHaveAttribute("aria-pressed", "false");
    await star.click();
    // Mismo botón, mismo nombre: solo cambia el estado.
    await expect(star).toHaveAttribute("aria-pressed", "true");
    expect((await counts(request)).favorites).toBe(1);
    await page.goto("/favoritos");
    await checkA11y(page, "favoritos");
    await expect(page.getByRole("button", { name: "Marcar el artículo 266 como favorito" })).toHaveAttribute("aria-pressed", "true");
    await page.getByRole("link", { name: /266/ }).first().click();
    await expect(page).toHaveURL(/#art-266$/);
  });

  test("F05-H2 nota con tildes, emoji y texto largo; doble guardado deja una", async ({ page, request }) => {
    await page.goto("/buscar?q=cp 310");
    await hydrated(page);
    const art = page.locator("#art-310");
    await art.getByRole("button", { name: "+ Agregar nota" }).click();
    const body = `Criterio: dolo eventual — «ñandú» 🧑‍⚖️ ${"párrafo largo ".repeat(200)}`;
    await art.getByLabel("Texto de la nota").fill(body);
    await art.getByLabel("Tipo").selectOption({ label: "Docencia" });
    await checkA11y(page, "editor de nota");
    await art.getByRole("button", { name: "Guardar", exact: true }).dblclick();
    await expect(art.getByText(/Criterio: dolo eventual — «ñandú» 🧑‍⚖️/)).toBeVisible();
    expect((await counts(request)).notes).toBe(1);

    await page.goto("/notas");
    await expect(page.getByText(/ñandú/)).toBeVisible();
    await checkA11y(page, "mis notas");
    await page.goto("/buscar?q=ñandú");
    await expect(page.getByRole("heading", { name: /En tus notas/ })).toBeVisible();
  });

  test("F05-N1 nota vacía no se guarda", async ({ page, request }) => {
    await page.goto("/buscar?q=cp 1");
    await hydrated(page);
    const art = page.locator("#art-1");
    await art.getByRole("button", { name: "+ Agregar nota" }).click();
    await art.getByLabel("Texto de la nota").fill("   ");
    await art.getByRole("button", { name: "Guardar", exact: true }).click();
    expect((await counts(request)).notes).toBe(0);
  });
});
