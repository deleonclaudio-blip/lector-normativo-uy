import { checkA11y, expect, hydrated, test } from "./fixtures";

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

test("F09-H1 liquidación: antigüedad de calendario y aviso de a quién se aplica", async ({ page }) => {
  await page.goto("/calcular/liquidacion");
  await hydrated(page);
  await expect(page.getByRole("region", { name: "A quién se aplica" })).toContainText("No contempla otros regímenes");
  await page.getByLabel("Salario mensual ($)").fill("30000");
  await page.getByLabel("Fecha de ingreso").fill("2021-01-01");
  await page.getByLabel("Fecha de egreso").fill("2025-12-31");
  const main = page.locator("main");
  await expect(main).toContainText("Indemnización por despido (5 meses)");
  await expect(main).toContainText("20 días/año");
  await page.getByLabel("Fecha de egreso").fill("2026-01-01");
  await expect(main).toContainText("5 años y 1 día");
  await expect(main).toContainText("Indemnización por despido (6 meses)");
  await expect(main).toContainText("21 días/año");
  await checkA11y(page, "liquidación");
});

test("F09-H2 reajuste por el IPC mensual del INE", async ({ page }) => {
  await page.goto("/calcular/reajuste");
  await hydrated(page);
  await page.getByLabel("Monto original ($)").fill("100000");
  await page.getByLabel("Nacimiento o exigibilidad").fill("2023-12-15");
  await page.getByLabel("Fecha de pago").fill("2025-01-20");
  const main = page.locator("main");
  await expect(main).toContainText("IPC de diciembre de 2023");
  await expect(main).toContainText("IPC de diciembre de 2024");
  await expect(main).toContainText("5,49% de variación");
  await expect(main).toContainText(/105\.49\d/);
  await expect(main).toContainText("Último mes disponible:");
  await checkA11y(page, "reajuste");
  await expect(page.getByRole("status")).toHaveCount(0);
  await page.getByLabel("Nacimiento o exigibilidad").fill("1985-05-10");
  await expect(page.getByRole("status")).toContainText("N$ 1.000 = $ 1");
  await page.getByLabel("Nacimiento o exigibilidad").fill("2023-12-15");
  await page.getByLabel("Fecha de pago").fill("2099-01-20");
  await expect(page.getByRole("status")).toContainText("La serie de la app no tiene el índice de diciembre de 2098");
});

test("F09-H2b reajuste por UI: sin valores precargados, no calcula hasta completarlos", async ({ page }) => {
  await page.goto("/calcular/reajuste");
  await hydrated(page);
  await page.getByRole("button", { name: "Por UI" }).click();
  const original = page.getByLabel("UI a la fecha original ($)");
  const actual = page.getByLabel("UI actual ($)");
  await expect(original).toHaveValue("");
  await expect(actual).toHaveValue("");
  const main = page.locator("main");
  await page.getByLabel("Monto original ($)").fill("100000");
  await original.fill("5");
  await expect(main).toContainText("Completá el monto y los dos valores de la UI");
  await expect(main).not.toContainText("Monto reajustado");
  await actual.fill("6");
  await expect(main).toContainText("Monto reajustado");
  await expect(main).toContainText("120.000");
  await actual.fill("");
  await expect(main).not.toContainText("Monto reajustado");
  await checkA11y(page, "reajuste por UI");
});

test("F09-H3 intereses: 6% sobre el valor actualizado, u otra tasa", async ({ page }) => {
  await page.goto("/calcular/intereses");
  await hydrated(page);
  await page.getByLabel("Capital ($)").fill("100000");
  await page.getByLabel("Nacimiento o exigibilidad").fill("2023-12-15");
  await page.getByLabel("Intereses desde").fill("2024-01-20");
  await page.getByLabel("Fecha de pago").fill("2025-01-19");
  const main = page.locator("main");
  await expect(main).toContainText("6%");
  await expect(main).toContainText(/6\.3(29|3\d)/); // 6% de 105.49x, no de 100.000
  await checkA11y(page, "intereses");
  await page.getByLabel("Tasa", { exact: true }).selectOption("otra");
  await page.getByLabel("Tasa anual (%)").fill("12");
  await expect(main).toContainText(/12\.6(5|6)\d/);
  await page.getByLabel("Valor sobre el que corre el interés").selectOption("no");
  await expect(main).toContainText("12.000");
  await expect(main).not.toContainText("120%");
  await expect(main).not.toContainText("48%");
});

test("F09-H4 donación inoficiosa: $0 es un dato, vacío no", async ({ page }) => {
  await page.goto("/calcular/donacion-inoficiosa");
  await hydrated(page);
  const main = page.locator("main");
  await page.getByLabel("Valor de la donación ($)").fill("900000");
  await page.getByLabel("Número de hijos / descendientes").fill("2");
  await expect(main).toContainText("Completá el líquido hereditario");
  await page.getByLabel("Líquido hereditario, sin la donación ($)").fill("0");
  await expect(main).toContainText(/Porción inoficiosa.*\s*\$\s*600\.000/);
  await checkA11y(page, "donación inoficiosa");
  await page.getByLabel("Número de hijos / descendientes").fill("");
  await expect(main).toContainText("Completá el líquido hereditario");
});

// Valores con vigencia: 2026 está revisado; para una fecha lejana no hay nada cargado (sirve también cuando se carguen los de 2027)
const FIN_2026 = "2026-12-31";
const SIN_VALORES = "2099-01-01";

test("F09-H5 salario: usa la BPC y los aportes de la fecha; si faltan, avisa y los pide", async ({ page }) => {
  await page.clock.setFixedTime(new Date(2026, 11, 31, 12));
  await page.goto("/calcular/salario");
  await hydrated(page);
  const main = page.locator("main");
  const bpc = page.getByLabel("BPC a esa fecha ($)");
  await expect(page.getByLabel("Fecha del cálculo")).toHaveValue(FIN_2026); // la de hoy
  await expect(bpc).toHaveValue("6864");
  await expect(main).toContainText("Decreto 11/026");
  await expect(page.getByRole("status")).toHaveCount(0);
  await page.getByLabel("Salario nominal mensual ($)").fill("100000");
  await expect(main).toContainText("BPS jubilación (15%)");
  await expect(main).toContainText("BPS FONASA (4,5%)");

  await page.getByLabel("Fecha del cálculo").fill(SIN_VALORES);
  await expect(bpc).toHaveValue("");
  await expect(main).toContainText("Falta la BPC para el 01/01/2099");
  await expect(main).toContainText("Tasas de aportes fijadas por ley: Leyes 16.713 art. 181"); // no vencen
  await expect(main).toContainText(/última revisión: \d{2}\/\d{2}\/\d{4}/);
  await expect(page.getByLabel("Jubilatorio personal")).toHaveCount(0);
  await expect(page.getByLabel("Fondo de garantía")).toHaveCount(0);
  await expect(main).toContainText(/Fondo de Garantía de Créditos Laborales, 0,025% patronal: Ley 19\.690 art\. 10, desde el 01\/01\/2019 \(última revisión: \d{2}\/\d{2}\/\d{4}\)/);
  await expect(main).toContainText("Corresponde a los empleadores del ámbito del BPS, no a los afiliados a la Caja Bancaria o a la Caja Notarial (sentencia TCA 348/022)");
  await expect(main).toContainText("El Poder Ejecutivo puede reducirlo o suspenderlo");
  await expect(main).toContainText("puede subir el FRL hasta 0,125%");
  await expect(main).not.toContainText("BPS jubilación (");
  await checkA11y(page, "salario sin valores revisados");
  await bpc.fill("7000");
  await expect(main).toContainText("Falta el tope jubilatorio para el 01/01/2099");
  await expect(main).not.toContainText("BPS jubilación (");
  await page.getByLabel("Tope de los aportes jubilatorios ($)").fill("300000");
  await expect(main).toContainText("BPS jubilación (15%)");
  await expect(main).toContainText("BPS FONASA (4,5%)");

  // antes de 2019 no hay ninguna revisada: se piden todas
  await page.getByLabel("Fecha del cálculo").fill("2018-12-31");
  await expect(main).toContainText("Faltan las tasas de aportes para el 31/12/2018");
  await bpc.fill("3848");
  await page.getByLabel("Tope de los aportes jubilatorios ($)").fill("150000");
  for (const [campo, x] of [["Jubilatorio personal", "15"], ["FONASA personal", "4.5"], ["FRL personal", "0.1"], ["Jubilatorio patronal", "7.5"], ["FONASA patronal", "5"], ["FRL patronal", "0.1"]])
    await page.getByLabel(campo).fill(x);
  await expect(main).not.toContainText("BPS jubilación ("); // falta una: todavía no
  await page.getByLabel("Fondo de garantía").fill("0.025");
  await expect(main).toContainText("BPS jubilación (15%)");

  await page.getByLabel("Fecha del cálculo").fill(FIN_2026);
  await expect(bpc).toHaveValue("6864"); // lo escrito para la otra fecha no se arrastra
});

test("F09-H6 BPC según la fecha en todas las calculadoras que la usan", async ({ page }) => {
  for (const [href, fecha] of [
    ["/calcular/salario", "Fecha del cálculo"],
    ["/calcular/aportes-patronales", "Fecha del cálculo"],
    ["/calcular/desempleo", "Fecha de la causal"],
    ["/calcular/iass", "Fecha del cálculo"],
    ["/calcular/irpf-independiente", "Fecha del cálculo"],
    ["/calcular/valores", "Fecha"],
  ]) {
    await page.goto(href);
    await hydrated(page);
    const bpc = page.getByLabel("BPC a esa fecha ($)");
    const main = page.locator("main");
    for (const el of await page.$$("main input[type=number]")) if ((await el.inputValue()) === "") await el.fill("90000");
    await page.getByLabel(fecha, { exact: true }).fill(FIN_2026);
    await expect(bpc, href).toHaveValue("6864");
    await expect(main).not.toContainText("Falta la BPC");
    await page.getByLabel(fecha, { exact: true }).fill(SIN_VALORES);
    await expect(bpc, href).toHaveValue("");
    await expect(main).toContainText("Falta la BPC para el 01/01/2099");
    await expect(main).not.toContainText(/6\.864|48\.048|61\.776/);
    if (href !== "/calcular/valores") await expect(main).toContainText("Falta la BPC: completala");
    await bpc.fill("7000");
    await expect(main).not.toContainText("Falta la BPC: completala");
  }
});

test("F09-H7 tabla del BPS y Valores tributarios según la fecha", async ({ page }) => {
  await page.goto("/calcular/bps-autonomo");
  await hydrated(page);
  const main = page.locator("main");
  const mes = page.getByLabel("Mes de cargo (cualquier día)");
  await mes.fill(FIN_2026);
  await expect(main).toContainText(/Total a pagar\s*\$\s*10\.504/);
  await mes.fill(SIN_VALORES);
  await expect(main).toContainText("Falta la tabla del BPS para el 01/01/2099");
  await expect(main).not.toContainText("Total a pagar");
  await checkA11y(page, "BPS sin tabla");
  await page.getByLabel("Total según la tabla del BPS ($)").fill("11000");
  await expect(main).toContainText(/Total a pagar\s*\$\s*11\.000/);

  await page.goto("/calcular/valores");
  await hydrated(page);
  await page.getByLabel("Fecha", { exact: true }).fill("2026-06-30");
  await expect(main).toContainText("$ 24.572");
  await page.getByLabel("Fecha", { exact: true }).fill(FIN_2026);
  await expect(main).toContainText("$ 25.383");
  await expect(main).toContainText("7 BPC / mes ($ 48.048)");
  await checkA11y(page, "valores tributarios");
  await page.getByLabel("Fecha", { exact: true }).fill("2027-01-01");
  await expect(main).not.toContainText("$ 25.383");
  await expect(main).toContainText("$ 26.300");
  await expect(main).toContainText("Decreto 333/026 art. 1");
  await expect(main).not.toContainText("6.864"); // la BPC de 2026 no pasa a 2027
  await page.getByLabel("Fecha", { exact: true }).fill("2027-06-30");
  await expect(main).toContainText("$ 26.300");
  await page.getByLabel("Fecha", { exact: true }).fill("2027-07-01");
  await expect(main).toContainText("$ 27.150");
  await page.getByLabel("Fecha", { exact: true }).fill(SIN_VALORES);
  await expect(main).not.toContainText("$ 27.150");
  await expect(main).toContainText("sin valor revisado a esa fecha: ver IMPO");
  await page.getByLabel("BPC a esa fecha ($)").fill("7000");
  await expect(main).toContainText("7 BPC / mes ($ 49.000)");
});

test("F09-H8 UR y UI sin precargar: vacío no calcula", async ({ page }) => {
  const main = page.locator("main");
  await page.goto("/calcular/actualizacion-ur");
  await hydrated(page);
  const [capital, origen, actual] = await page.locator("main input").all();
  await expect(origen).toHaveValue("");
  await expect(actual).toHaveValue("");
  await capital.fill("100000");
  await origen.fill("1000");
  await expect(main).not.toContainText("120.000");
  await actual.fill("1200");
  await expect(main).toContainText("120.000");

  await page.goto("/calcular/honorarios");
  await hydrated(page);
  await expect(page.locator("main input[value='1948.97']")).toHaveCount(0);
  await expect(page.getByLabel(/UR/).first()).toHaveValue("");

  await page.goto("/calcular/irpf-fraccionamiento");
  await hydrated(page);
  const venta = page.getByLabel("UI a la fecha de venta ($)");
  await expect(venta).toHaveValue("");
  const campos = await page.locator("main input").all();
  for (const [i, x] of ["100000", "100", "50", "90000"].entries()) await campos[i].fill(x);
  await page.getByLabel("UI a la fecha de adquisición ($)").fill("5");
  await expect(main).toContainText("Completá los dos valores de la UI");
  await venta.fill("6");
  await expect(main).not.toContainText("Completá los dos valores de la UI");
  await expect(main).toContainText("30.000"); // 90.000 − 50.000 × 6/5
});

test("F09-H9 liquidación: descuentos según la fecha de egreso", async ({ page }) => {
  await page.goto("/calcular/liquidacion");
  await hydrated(page);
  const main = page.locator("main");
  await page.getByLabel("Salario mensual ($)").fill("30000");
  await page.getByLabel("Fecha de ingreso").fill("2021-01-01");
  await page.getByLabel("Fecha de egreso").fill(FIN_2026);
  await expect(main).toContainText("Salario vacacional (líquido, 80.4%)");
  await expect(main).toContainText("última revisión");
  await page.getByLabel("Fecha de egreso").fill("2027-01-01"); // las tasas fijadas por ley no vencen
  await expect(main).toContainText("Salario vacacional (líquido, 80.4%)");
  await page.getByLabel("Fecha de ingreso").fill("2015-01-01");
  await page.getByLabel("Fecha de egreso").fill("2018-12-31");
  await expect(page.getByRole("status")).toContainText("No hay tasas de aportes revisadas para el 31/12/2018");
  await expect(main).not.toContainText("Salario vacacional (líquido");
  await page.getByLabel("Descuentos personales (%)").fill("20");
  await expect(main).toContainText("Salario vacacional (líquido, 80.0%)");
});

test("F09-E2 aportes: los jubilatorios (7,5% y 15%) hasta el tope por defecto; los demás, sobre el sueldo entero", async ({ page }) => {
  await page.clock.setFixedTime(new Date(2026, 11, 30, 12));
  await page.goto("/calcular/aportes-patronales");
  await hydrated(page);
  await page.getByLabel("Tasa del seguro de accidentes, BSE (%)").fill("0");
  await page.getByLabel("Salario nominal mensual ($)").fill("400000");
  await expect(page.getByLabel("Tope de los aportes jubilatorios ($)")).toHaveValue("288836");
  await expect(page.getByLabel(/Régimen de transición/)).not.toBeChecked();
  await page.getByRole("button", { name: /ver detalle/ }).click();
  const main = page.locator("main");
  await expect(main).toContainText("Jubilación (15% sobre el tope de $ 288.836)");
  await expect(main).toContainText("43.325"); // 288.836 × 15%
  await expect(main).toContainText("Jubilación (7,5% sobre el tope de $ 288.836)");
  await expect(main).toContainText("21.663"); // 288.836 × 7,5% = 21.662,70
  await expect(main).toContainText("20.000"); // FONASA patronal: 400.000 × 5%, sin tope
  await expect(main).toContainText("FRL patronal (0,1%)");
  await expect(main).toContainText("19.689 art. 17 (FRL)");
  await expect(main).toContainText("FONASA, FRL y Fondo de Garantía se calculan sobre el total del sueldo");
  await expect(main).not.toContainText("60.000"); // 400.000 × 15% sin tope: el error de antes
});

test("F09-E2b aportes: en 2027 el Fondo de Garantía sigue en 0,025% sin pedirlo", async ({ page }) => {
  await page.clock.setFixedTime(new Date(2027, 0, 4, 12));
  await page.goto("/calcular/aportes-patronales");
  await hydrated(page);
  const main = page.locator("main");
  await page.getByLabel("BPC a esa fecha ($)").fill("7000");
  await page.getByLabel("Tope de los aportes jubilatorios ($)").fill("300000");
  await page.getByLabel("Tasa del seguro de accidentes, BSE (%)").fill("0");
  await page.getByLabel("Salario nominal mensual ($)").fill("100000");
  await page.getByRole("button", { name: /ver detalle/ }).click();
  await expect(page.getByLabel("Fondo de garantía")).toHaveCount(0);
  await expect(main).toContainText(/Fondo garantía \(0,025%\)\s*\$\s*25/);
  await expect(main).toContainText("sentencia TCA 348/022");
  await expect(main).toContainText(/112\.625/); // 100.000 + 12,625%
});

test("F09-E3 aportes: en el régimen de transición los jubilatorios van sin tope", async ({ page }) => {
  await page.clock.setFixedTime(new Date(2026, 11, 30, 12));
  await page.goto("/calcular/aportes-patronales");
  await hydrated(page);
  await page.getByLabel("Tasa del seguro de accidentes, BSE (%)").fill("0");
  await page.getByLabel("Salario nominal mensual ($)").fill("400000");
  await page.getByLabel(/Régimen de transición/).check();
  await page.getByRole("button", { name: /ver detalle/ }).click();
  const main = page.locator("main");
  await expect(main).toContainText("30.000"); // 400.000 × 7,5%
  await expect(main).toContainText("60.000"); // 400.000 × 15%
});

test("F09-E3b salario: con tope por defecto y sin tope en el régimen de transición", async ({ page }) => {
  await page.clock.setFixedTime(new Date(2026, 11, 30, 12));
  await page.goto("/calcular/salario");
  await hydrated(page);
  const main = page.locator("main");
  await page.getByLabel("Salario nominal mensual ($)").fill("400000");
  await expect(main).toContainText("BPS jubilación (15% sobre el tope de $ 288.836)");
  await expect(main).toContainText("255.159");
  await page.getByLabel(/Régimen de transición/).check();
  await expect(main).toContainText("239.818");
});

test("F09-E4 intereses: el recargo por mora del BPS es 0,80% mensual capitalizable (≈9,91% anual, compuesto)", async ({ page }) => {
  await page.goto("/calcular/intereses");
  await hydrated(page);
  await page.getByLabel("Capital ($)").fill("100000");
  await page.getByLabel("Tasa", { exact: true }).selectOption("bps");
  await page.getByLabel("Intereses desde").fill("2025-01-01");
  await page.getByLabel("Fecha de pago").fill("2026-01-01");
  await expect(page.getByLabel("Modalidad")).toHaveValue("compuesto");
  await expect(page.locator("main")).toContainText("9.910");
  await expect(page.locator("main")).toContainText("Usalo solo para deudas con el BPS");
  await expect(page.locator("main")).toContainText("Para otros meses puede ser distinto");
  await expect(page.getByRole("status")).toHaveCount(0);
  await page.getByLabel("Fecha de pago").fill("2099-01-01");
  await expect(page.getByRole("status")).toContainText("El recargo del BPS no está revisado para el 01/01/2099");
  await page.getByLabel("Tasa", { exact: true }).selectOption("legal"); // vuelve al D.L. 14.500 completo
  await expect(page.getByLabel("Modalidad")).toHaveValue("simple");
  await expect(page.getByLabel("Valor sobre el que corre el interés")).toHaveValue("ipc");
});

test("F09-E6 UI y UR: el valor oficial se ofrece con su fecha y se usa solo si se pide", async ({ page }) => {
  await page.clock.setFixedTime(new Date(2026, 11, 30, 12));
  await page.goto("/calcular/irpf-fraccionamiento");
  await hydrated(page);
  const venta = page.getByLabel("UI a la fecha de venta ($)");
  await expect(venta).toHaveValue("");
  await page.getByRole("button", { name: /^Usar 6,\d{4} \(INE, 30\/12\/2026\)/ }).click();
  await expect(venta).toHaveValue(/^6\.\d+$/);
  await page.goto("/calcular/actualizacion-ur");
  await hydrated(page);
  await page.getByRole("button", { name: /^Usar .*la última cargada/ }).click();
  await expect(page.getByLabel("UR actual ($)")).not.toHaveValue("");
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
