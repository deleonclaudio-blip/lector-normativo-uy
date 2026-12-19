// Base común de las pruebas de punta a punta.
// - falla la prueba ante errores de consola, errores de página o respuestas 5xx (los junta y los lista todos);
// - reinicia la base (CPP y CP de muestra) antes de cada prueba;
// - revisa accesibilidad con axe (WCAG A y AA).
import AxeBuilder from "@axe-core/playwright";
import { test as base, expect, type APIRequestContext, type Page } from "@playwright/test";

export const test = base.extend<{ problems: string[] }>({
  problems: [
    async ({ page, request }, use) => {
      const res = await request.post("/api/test/reset");
      expect(res.ok(), "falta la ruta de reinicio: ¿el servidor corre con E2E=1 y DB_PATH aparte?").toBeTruthy();
      const problems: string[] = [];
      page.on("console", (m) => {
        if (m.type() === "error") problems.push(`consola: ${m.text()}`);
      });
      page.on("pageerror", (e) => problems.push(`página: ${e.message}`));
      page.on("response", (r) => {
        if (r.status() >= 500) problems.push(`${r.status()} en ${r.url()}`);
      });
      await use(problems);
      expect(problems, "errores de consola, de página o respuestas 5xx").toEqual([]);
    },
    { auto: true },
  ],
});
export { expect };

export async function checkA11y(page: Page, context = "") {
  // tras una acción del servidor la página se refresca y el <title> falta un instante
  await expect(page).toHaveTitle(/\S/);
  const r = await new AxeBuilder({ page: page as unknown as ConstructorParameters<typeof AxeBuilder>[0]["page"] }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
  const found = r.violations.map((v) => `${v.id} (${v.impact}): ${v.help} → ${v.nodes.map((n) => n.target.join(" ")).slice(0, 3).join(" | ")}`);
  expect(found, `accesibilidad ${context}`).toEqual([]);
}

export async function counts(request: APIRequestContext) {
  const r = await request.get("/api/test/counts");
  return (await r.json()) as Record<"documents" | "notes" | "favorites" | "links" | "judgments" | "dismissed", number>;
}

/** Id de un documento de muestra por su sigla, leyéndolo del inicio. */
export async function docHref(page: Page, sigla: "CPP" | "CP") {
  await page.goto("/");
  const link = page.getByRole("link", { name: new RegExp(`^${sigla} `) });
  return (await link.getAttribute("href"))!;
}

/** Espera a que React tome la página (los avisos y atajos dependen de eso). */
export async function hydrated(page: Page) {
  await page.waitForLoadState("networkidle");
}

export async function noHorizontalOverflow(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), "desborde horizontal").toBeLessThanOrEqual(0);
}
