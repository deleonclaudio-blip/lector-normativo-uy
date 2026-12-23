import { checkA11y, expect, test } from "./fixtures";

test("F11-H1 carga en lote: el Pacto de San José se carga separado por artículos", async ({ page }) => {
  await page.goto("/importar");
  await page.getByRole("link", { name: "Carga en lote" }).click();
  await expect(page.getByRole("heading", { name: "Carga en lote" })).toBeVisible();
  await expect(page.getByText("Convención Americana sobre Derechos Humanos (Pacto de San José de Costa Rica) (falta)")).toBeVisible();
  await page.getByRole("button", { name: /Cargar lo que falta/ }).click();
  // en las pruebas «IMPO» solo tiene esa página: las demás quedan en la lista de las que no se cargaron
  await expect(page.getByText(/2 norma\(s\) cargadas/)).toBeVisible();
  await expect(page.getByText(/✗ Estatuto de Roma de la Corte Penal Internacional: IMPO respondió 404/)).toBeVisible();
  await checkA11y(page, "carga en lote");
  await page.getByRole("link", { name: "Convención Americana sobre Derechos Humanos (Pacto de San José de Costa Rica)" }).click();
  await expect(page.locator("#art-1")).toContainText("Obligación de Respetar los Derechos");
  await expect(page.getByText("Aprobado/a por: Ley Nº 15.737").first()).toBeVisible();
});
