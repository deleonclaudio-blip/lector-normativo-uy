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
