import type { Page } from "@playwright/test";
import { checkA11y, expect, hydrated, noHorizontalOverflow, test } from "./fixtures";

const REGISTRO = "/calcular/plazos/inhabiles";
const ficha = (page: Page, id: string) => page.locator(`#d-${id}`);

async function calcular(page: Page, notificado: string, plazo: RegExp, localidad?: string) {
  await page.goto("/calcular/plazos");
  await hydrated(page);
  await page.getByLabel("Fecha de notificación").fill(notificado);
  const opcion = await page.locator("#plazos-2 option").filter({ hasText: plazo }).first().getAttribute("value");
  await page.locator("#plazos-2").selectOption(opcion!);
  if (localidad) await page.getByLabel("Localidad de la sede").selectOption(localidad);
}

async function confirmar(page: Page, id: string) {
  await page.goto(REGISTRO);
  await hydrated(page);
  const f = ficha(page, id);
  await f.getByText("Revisar y confirmar").click();
  await f.getByLabel(/Leí la resolución/).check();
  await f.getByRole("button", { name: "Confirmar", exact: true }).click();
}

test("F10-E1 una pendiente solo avisa; confirmada, muestra las dos fechas", async ({ page }) => {
  const main = page.locator("main");
  await calcular(page, "2026-12-21", /^\s*Reposición/, "Montevideo");
  await expect(main).toContainText("Jueves, 24 de diciembre de 2026");
  await expect(main).toContainText("pendiente de confirmar");
  await expect(main).not.toContainText("la más prudente");

  await confirmar(page, "scj-2026-1598");
  await expect(ficha(page, "scj-2026-1598").getByRole("button", { name: /Volver a pendiente/ })).toBeVisible();

  await calcular(page, "2026-12-21", /^\s*Reposición/, "Montevideo");
  await expect(main).toContainText("Lunes, 1 de febrero de 2027");
  await expect(main).toContainText("Jueves, 24 de diciembre de 2026");
  await expect(main).toContainText("Es la fecha más temprana y la más prudente.");
  await checkA11y(page, "resultado con dos fechas");
  await noHorizontalOverflow(page);

  // al volver atrás, el cálculo también vuelve
  await page.goto(REGISTRO);
  await ficha(page, "scj-2026-1598").getByRole("button", { name: /Volver a pendiente/ }).click();
  await expect(ficha(page, "scj-2026-1598").getByText("Revisar y confirmar")).toBeVisible();
  await calcular(page, "2026-12-21", /^\s*Reposición/, "Montevideo");
  await expect(main).not.toContainText("febrero de 2027");
});

test("F10-E2 no se confirma sin revisar ni sin alcance, y no se pierde lo escrito", async ({ page }) => {
  await page.goto(REGISTRO);
  await hydrated(page);
  const f = ficha(page, "dgsa-2026-10-22");
  await f.getByText("Revisar y confirmar").click();
  await f.getByLabel("Nota").fill("Consultado el alcance.");
  await f.getByRole("button", { name: "Confirmar", exact: true }).click();
  await expect(f.getByRole("alert")).toContainText("marcá que leíste la resolución");
  await f.getByLabel(/Leí la resolución/).check();
  await f.getByRole("button", { name: "Confirmar", exact: true }).click();
  await expect(f.getByRole("alert")).toContainText("sin definir el alcance");
  await expect(f.getByLabel("Nota")).toHaveValue("Consultado el alcance.");
  await checkA11y(page, "formulario abierto");
  await f.getByRole("combobox", { name: "Alcance" }).selectOption("pais");
  await f.getByRole("button", { name: "Confirmar", exact: true }).click();
  await expect(ficha(page, "dgsa-2026-10-22").getByRole("button", { name: /Volver a pendiente/ })).toBeVisible();
});

test("F10-E3 Paysandú: el resultado depende de la sede elegida", async ({ page }) => {
  for (const id of ["scj-2026-1064", "scj-2026-1101"]) {
    await confirmar(page, id);
    await expect(ficha(page, id).getByRole("button", { name: /Volver a pendiente/ })).toBeVisible();
  }
  const main = page.locator("main");
  await calcular(page, "2026-09-07", /^\s*Reposición/, "Paysandú");
  await expect(main).toContainText("confirmada: elegí la localidad y la sede");
  await page.getByLabel("Sede", { exact: true }).selectOption("Juzgado Letrado de Paysandú de 1º Turno");
  await expect(main).toContainText("Miércoles, 16 de setiembre de 2026");
  await page.getByLabel("Sede", { exact: true }).selectOption("otra");
  await expect(main).toContainText("Jueves, 10 de setiembre de 2026");
  await expect(main).not.toContainText("16 de setiembre");
});

test("F10-E4 cargar y descartar una declaración", async ({ page }) => {
  await page.goto(REGISTRO);
  await hydrated(page);
  await page.getByText("Cargar otra declaración").click();
  const form = page.locator("form").filter({ has: page.getByLabel("Quién lo resolvió") }).last();
  await form.getByLabel(/^Fechas/).fill("30/11/2026");
  await form.getByLabel("Alcance").selectOption("ciudad");
  await form.getByLabel(/Localidad/).fill("Salto");
  await form.getByRole("button", { name: "Guardar como pendiente" }).click();
  const nueva = page.locator("li").filter({ hasText: "Ciudad de Salto" });
  await expect(nueva).toBeVisible();
  await nueva.getByRole("button", { name: /Descartar/ }).click();
  await expect(nueva.getByRole("button", { name: /Volver a pendiente/ })).toBeVisible();
});

test("F10-E5 «Revisar ahora» con las copias guardadas: nada duplicado, y avisa lo que falta", async ({ page }) => {
  await page.goto(REGISTRO);
  await hydrated(page);
  const estado = page.getByRole("region", { name: "Revisión del portal" });
  await expect(estado).toContainText("revisadas a mano hasta el 30/12/2026");
  await estado.getByRole("button", { name: "Revisar ahora" }).click();
  await expect(estado).toContainText("Noticias judiciales: 30 leídas, 0 pendientes nuevas, 0 con cambios.");
  await expect(estado).toContainText("No se pudo revisar la circular 72/2026");
  await expect(estado).toContainText("última revisión");
  await expect(page.getByRole("heading", { name: /^Pendientes/ })).toContainText("[7]");
  await expect(ficha(page, "scj-2026-1356")).toContainText("La noticia no tiene la resolución adjunta.");
  await ficha(page, "scj-2026-1064").getByText("Qué dice la noticia").click();
  await expect(ficha(page, "scj-2026-1064")).toContainText("1º, 2º y 7º Turnos");
  await checkA11y(page, "registro después de revisar");
  await noHorizontalOverflow(page);
  await page.goto("/calcular/plazos");
  await expect(page.locator("main")).toContainText("Circulares: última revisión");
});
