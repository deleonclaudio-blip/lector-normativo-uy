import { expect, test } from "./fixtures";

// Todas las calculadoras con valores límite: ninguna debe mostrar NaN, infinito,
// "undefined" ni montos negativos, ni romperse.
const VALORES = [
  { nombre: "negativo", num: "-5000", fecha: "2026-07-15" },
  { nombre: "enorme", num: "999999999999", fecha: "2099-12-31" },
  { nombre: "cero", num: "0", fecha: "2026-01-01" },
];

test("F09-E1 calculadoras sin resultados absurdos ante valores límite", async ({ page }) => {
  test.setTimeout(180_000);
  await page.goto("/calcular");
  const hrefs = [...new Set(await page.$$eval('a[href^="/calcular/"]', (as) => as.map((a) => a.getAttribute("href") ?? "")))];
  expect(hrefs.length).toBeGreaterThan(20);
  const malos: string[] = [];
  for (const href of hrefs) {
    for (const v of VALORES) {
      await page.goto(href);
      for (const el of await page.$$("main input[type=number], main input[type=text]")) await el.fill(v.num);
      for (const el of await page.$$("main input[type=date]")) await el.fill(v.fecha);
      const txt = await page.locator("main").innerText();
      const m = txt.match(/.{0,40}(NaN|Infinity|undefined|-\$\s?\d|\$\s?-\s?\d).{0,10}/);
      if (m) malos.push(`${href} (${v.nombre}): ${m[0].replace(/\s+/g, " ")}`);
    }
  }
  expect(malos).toEqual([]);
});

test("F09-E2 aportes: los jubilatorios (7,5% y 15%) hasta el tope; los demás, sobre el sueldo entero", async ({ page }) => {
  await page.goto("/calcular/aportes-patronales");
  await page.getByLabel("Salario nominal mensual ($)").fill("400000");
  await page.getByLabel("Tope de los aportes jubilatorios ($)").fill("288836");
  await page.getByRole("button", { name: /ver detalle/ }).click();
  const main = page.locator("main");
  await expect(main).toContainText("Jubilación (15% sobre el tope de $ 288.836)");
  await expect(main).toContainText("43.325"); // 288.836 × 15%
  await expect(main).toContainText("Jubilación (7,5% sobre el tope de $ 288.836)");
  await expect(main).toContainText("21.663"); // 288.836 × 7,5% = 21.662,70
  await expect(main).toContainText("20.000"); // FONASA patronal: 400.000 × 5%, sin tope
  await expect(main).toContainText("FRL patronal (0,10%)");
  await expect(main).not.toContainText("60.000"); // 400.000 × 15% sin tope: el error de antes
});

test("F09-E3 aportes: en el régimen de transición los jubilatorios van sin tope", async ({ page }) => {
  await page.goto("/calcular/aportes-patronales");
  await page.getByLabel("Salario nominal mensual ($)").fill("400000");
  await page.getByLabel(/Régimen de transición/).check();
  await page.getByRole("button", { name: /ver detalle/ }).click();
  const main = page.locator("main");
  await expect(main).toContainText("30.000"); // 400.000 × 7,5%
  await expect(main).toContainText("60.000"); // 400.000 × 15%
});

test("F09-E4 intereses: el recargo por mora del BPS es 0,80% mensual capitalizable (≈9,91% anual, compuesto)", async ({ page }) => {
  await page.goto("/calcular/intereses");
  await page.getByLabel("Capital ($)").fill("100000");
  await page.getByLabel("Desde").fill("2025-01-01");
  await page.getByLabel("Hasta").fill("2026-01-01");
  await page.getByLabel("Referencia de tasa").selectOption("9.91");
  await expect(page.getByLabel("Tasa anual nominal (%)")).toHaveValue("9.91");
  await expect(page.getByLabel("Modalidad")).toHaveValue("compuesto");
  await expect(page.locator("main")).toContainText("9.910");
});

test("F09-E5 el transcriptor está aparte, con el micrófono permitido para el propio sitio", async ({ page }) => {
  const r = await page.goto("/calcular/transcriptor");
  expect(new URL(page.url()).pathname).toBe("/transcriptor");
  expect(r?.headers()["permissions-policy"]).toContain("microphone=(self)");
  await expect(page.getByRole("heading", { level: 1 })).toContainText(/Transcriptor/i);
  await page.goto("/calcular");
  await expect(page.locator("main")).not.toContainText("Transcriptor");
  await expect(page.getByRole("navigation", { name: "Principal" }).getByRole("link", { name: "Transcriptor" })).toBeVisible();
});
