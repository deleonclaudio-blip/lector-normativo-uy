import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { calcLiquidacion } from "@/lib/liquidacion";
import { APORTES, BPC, GARANTIA, MORA_BPS, moraBpsAnual, SENTENCIA_GARANTIA, SMN, TOPE_JUB, UNIPERSONAL, VALORES, fuenteOficial, serieDe, uiEn, validarValores, valorEn, type Valores, type Vigente } from "@/lib/valores";

const SERIES: Record<string, Vigente<unknown>[]> = { BPC, SMN, APORTES, GARANTIA, UNIPERSONAL, TOPE_JUB, MORA_BPS };
const CON_PLAZO = Object.entries(SERIES).filter(([n]) => n !== "APORTES" && n !== "GARANTIA"); // las tasas fijadas por ley no vencen

describe("valores con vigencia, en un solo lugar", () => {
  it("31/12/2026: rige el valor revisado", () => {
    expect(valorEn(BPC, "2026-12-31")).toMatchObject({ valor: 6864, norma: "Decreto 11/026 art. 1" });
    expect(valorEn(SMN, "2026-12-31")?.valor).toBe(25383);
    expect(valorEn(APORTES, "2026-12-31")?.valor).toMatchObject({ jubilatorio: 15, frl: 0.1, jubilatorioPatronal: 7.5, fonasaPatronal: 5, frlPatronal: 0.1 });
    expect(valorEn(GARANTIA, "2026-12-31")?.valor).toBe(0.025);
    expect(valorEn(UNIPERSONAL, "2026-12-31")?.valor[0]).toMatchObject({ gravado: 20328, totales: [9502, 8833, 10394, 9725, 5143, 4594] });
  });
  it("después de la última vigencia cargada no devuelve la anterior", () => {
    for (const [n, s] of CON_PLAZO) expect(valorEn(s, new Date(Date.parse(s.at(-1)!.hasta) + 86_400_000).toISOString().slice(0, 10)), n).toBeNull();
  });
  it("1/1/2027: los valores de 2026 ya no rigen, esté o no cargado el nuevo", () => {
    for (const [n, s] of Object.entries(SERIES)) expect(valorEn(s, "2026-12-31"), n).not.toBeNull();
    for (const [n, s] of Object.entries({ BPC, SMN, TOPE_JUB })) expect(valorEn(s, "2027-01-01")?.desde ?? "2027-01-01", n).toBe("2027-01-01");
  });
  it("las tasas fijadas por ley siguen en 2027, con norma y fecha de última revisión", () => {
    for (const f of ["2026-12-31", "2027-01-01", "2027-12-31"]) {
      const v = valorEn(APORTES, f)!;
      expect(v.valor).toEqual({ jubilatorio: 15, frl: 0.1, jubilatorioPatronal: 7.5, fonasaPatronal: 5, frlPatronal: 0.1, fonasa: { hasta25Bpc: { sinConyuge: 3, conConyuge: 5 }, mas25Bpc: { solo: 4.5, hijos: 6, conyuge: 6.5, conyugeHijos: 8 } } });
      expect(v.revisado).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(v.norma).toMatch(/16\.713 art\. 181.*18\.083 art\. 87.*18\.211 arts\. 61 y 66.*19\.689 art\. 17/);
      expect(valorEn(GARANTIA, f)).toMatchObject({ valor: 0.025, norma: "Ley 19.690 art. 10", revisado: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/) });
    }
  });
  it("ninguna pantalla cita el art. 6 del Decreto 77/019, anulado por la sentencia TCA 348/022", () => {
    const con = readdirSync("src", { recursive: true, encoding: "utf8" }).filter((f) => /\.tsx$/.test(f) && /77\/0?19\b/.test(readFileSync(join("src", f), "utf8")));
    expect(con).toEqual([]);
    expect(SENTENCIA_GARANTIA.norma).toBe("sentencia TCA 348/022");
    expect(fuenteOficial(SENTENCIA_GARANTIA.fuente)).toBe(true);
  });
  it("antes de la primera vigencia y sin fecha, tampoco", () => {
    for (const s of Object.values(SERIES)) {
      expect(valorEn(s, "")).toBeNull();
      expect(valorEn(s, "2018-12-31")).toBeNull();
    }
  });
  it("el salario mínimo cambia el 1/7/2026", () => {
    expect(valorEn(SMN, "2026-06-30")?.valor).toBe(24572);
    expect(valorEn(SMN, "2026-07-01")?.valor).toBe(25383);
  });
  it.each([
    ["2026-12-31", 25383, "Decreto 319/025 art. 2"],
    ["2027-01-01", 26300, "Decreto 333/026 art. 1"],
    ["2027-06-30", 26300, "Decreto 333/026 art. 1"],
    ["2027-07-01", 27150, "Decreto 333/026 art. 2"],
  ])("salario mínimo al %s: $ %i", (fecha, valor, norma) => {
    expect(valorEn(SMN, fecha)).toMatchObject({ valor, norma });
  });
  it("cada valor tiene norma y fuente oficial, y las vigencias no se pisan", () => {
    for (const s of Object.values(SERIES)) {
      s.forEach((v, i) => {
        expect(v.norma).not.toBe("");
        expect(v.fuente).toMatch(/^https:\/\/www\.(impo\.com|bps\.gub)\.uy\//);
        expect(v.desde <= v.hasta).toBe(true);
        if (i) expect(v.desde > s[i - 1].hasta).toBe(true);
      });
    }
  });
  it("ningún otro archivo tiene estos valores escritos, ni la UR o la UI", () => {
    const con = readdirSync("src", { recursive: true, encoding: "utf8" })
      .filter((f) => /\.tsx?$/.test(f))
      .filter((f) => /\b6\.?864\b|48\.048|61\.776|25\.?383\b|24\.?572\b|26\.?300\b|27\.?150\b|20\.?328\b|1\.?948[.,]97|6[.,]7337/.test(readFileSync(join("src", f), "utf8")));
    expect(con.map((f) => f.replace(/\\/g, "/"))).toEqual(["lib/valores.ts"]);
  });
});

it("liquidación: sin porcentaje de descuentos no calcula; 0 es un dato", () => {
  const i = { tipo: "despido" as const, salario: "30000", ingreso: "2021-01-01", egreso: "2026-12-31", licAnterior: "0" };
  expect(calcLiquidacion({ ...i, descuentos: "" })).toBeNull();
  expect(calcLiquidacion({ ...i, descuentos: "0" })?.desc).toBe(0);
});

// ---- control del archivo que actualiza la tarea de los lunes ----
const copia = (): Valores => JSON.parse(JSON.stringify(VALORES));

describe("valores de las calculadoras (src/data/valores.json)", () => {
  it("el archivo pasa el control: si falla, la tarea de los lunes cargó algo mal y no se publica", () => {
    expect(validarValores(VALORES)).toEqual([]);
  });

  it("rechaza valores fuera de rango, con decimales de más o sin fuente oficial", () => {
    const v = copia();
    v.bpc.valor = 68640;
    v.ui.valor = 6.73891;
    v.ur.fuente = "https://www.diario.com.uy/ur";
    const e = validarValores(v).join("\n");
    expect(e).toMatch(/bpc: 68640 fuera de rango/);
    expect(e).toMatch(/ui: más de 4 decimales/);
    expect(e).toMatch(/ur: la fuente no es un sitio oficial/);
  });

  it("rechaza fechas viejas o con formato malo", () => {
    const v = copia();
    v.ui.fecha = "2020-01-01";
    v.ur.mes = "2026-13";
    v.bpc.desde = "01/01/2026";
    const e = validarValores(v).join("\n");
    expect(e).toMatch(/ui: la fecha/);
    expect(e).toMatch(/ur: falta el mes/);
    expect(e).toMatch(/bpc: falta la fecha desde/);
  });

  it("un valor que rige más adelante va en «proximos» y entra solo cuando llega su fecha", () => {
    const v = copia();
    v.bpc.desde = "2099-01-01";
    expect(validarValores(v).join()).toMatch(/va en "proximos"/);
    const smn = { valor: 100, desde: "2026-07-01", norma: "x", fuente: "https://www.impo.com.uy/a", proximos: [{ valor: 110, desde: "2027-01-01", norma: "y", fuente: "https://www.impo.com.uy/b" }, { valor: 120, desde: "2027-07-01", norma: "z", fuente: "https://www.impo.com.uy/c" }] };
    const s = serieDe(smn);
    expect(valorEn(s, "2026-12-31")?.valor).toBe(100);
    expect(valorEn(s, "2027-01-01")?.valor).toBe(110);
    expect(valorEn(s, "2027-07-02")?.valor).toBe(120);
    expect(valorEn(s, "2028-01-01")).toBeNull(); // sin valor para esa fecha no se usa el último
    expect(valorEn(serieDe({ ...smn, proximos: [{ ...smn, valor: 130, desde: "2028-01-01", proximos: undefined }] }), "2027-06-01")).toBeNull(); // ni si falta un año del medio
  });

  it("rechaza un próximo con un salto exagerado", () => {
    const v = copia();
    v.smn.proximos![0] = { ...v.smn.proximos![0], valor: Math.round(v.smn.valor * 1.5) };
    expect(validarValores(v).join()).toMatch(/demasiado/);
  });

  it("la UI es la de ese día exacto de la serie del INE; una serie con saltos se rechaza", () => {
    const ui = { valor: 6.7389, fecha: "2026-12-20", norma: "INE", fuente: "https://www5.ine.gub.uy/x.xls", serie: { "2026-12-21": 6.7395, "2026-12-22": 6.7402 } };
    expect(uiEn("2026-12-21", ui)).toEqual({ valor: 6.7395, fecha: "2026-12-21" });
    expect(uiEn("2026-12-30", ui)).toBeNull(); // antes devolvía la última: ahora avisa que falta
    expect(uiEn("2026-12-20", ui)?.valor).toBe(6.7389);
    const v = copia();
    v.ui = { ...ui, serie: { "2026-12-21": 7.5 } };
    expect(validarValores(v).join()).toMatch(/salto raro/);
  });

  it("solo acepta sitios oficiales por https", () => {
    expect(fuenteOficial("https://www5.ine.gub.uy/x.pdf")).toBe(true);
    expect(fuenteOficial("https://www.impo.com.uy/valores")).toBe(true);
    expect(fuenteOficial("http://www.impo.com.uy/valores")).toBe(false);
    expect(fuenteOficial("https://impo.com.uy.ejemplo.com/")).toBe(false);
    expect(fuenteOficial("https://gub.uy.ejemplo.com/")).toBe(false);
  });

  it("ninguna calculadora tiene BPC, UI o UR escritos a mano", () => {
    const dir = join(process.cwd(), "src/app/calcular");
    const viejos = [/\b6864\b/, /6[.,]7337/, /1948[.,]97/, /"6\.26"/];
    for (const d of readdirSync(dir, { withFileTypes: true })) {
      if (!d.isDirectory()) continue;
      const f = join(dir, d.name, "page.tsx");
      let s: string;
      try { s = readFileSync(f, "utf8"); } catch { continue; }
      for (const r of viejos) expect(s, `${d.name} tiene ${r}`).not.toMatch(r);
    }
  });
});

it("un valor anterior desordenado o posterior al vigente se rechaza", () => {
  const v = copia();
  v.smn.anteriores = [{ ...v.smn.anteriores![0], desde: v.smn.desde }];
  expect(validarValores(v).join()).toMatch(/anterior al vigente/);
});

it("la UI de los días pasados y las UR anteriores se guardan y pasan el control", () => {
  const v = copia();
  v.revisado = "2027-01-04";
  v.ui = { ...v.ui, valor: 6.7486, fecha: "2027-01-04", serie: { "2026-12-28": 6.7441, "2026-12-29": 6.7447, "2027-01-05": 6.7493 } };
  v.ur = { ...v.ur, mes: "2026-12", valor: 1950, anteriores: [{ valor: 1800, mes: "2025-01", norma: "Decreto 1/025", fuente: v.ur.fuente }, { valor: 1948.97, mes: "2026-11", norma: "Decreto 299/026", fuente: v.ur.fuente }] };
  expect(validarValores(v).filter((e) => /^u[ir]/.test(e))).toEqual([]);
  expect(uiEn("2026-12-28", v.ui)?.valor).toBe(6.7441);
  expect(uiEn("2027-01-05", v.ui)?.valor).toBe(6.7493);
  v.ur.anteriores!.reverse();
  expect(validarValores(v).join()).toMatch(/ur.anteriores\[1\]: están desordenados/);
});

it("recargo del BPS: 0,80% mensual capitalizado cada cuatro meses es 9,91% anual", () => {
  expect(moraBpsAnual(MORA_BPS[0].valor)).toBe(9.91);
});
