import { describe, it, expect } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import ComputoPenaPage from "@/app/calcular/computo-pena/page";
import { computoPena, type DatosPena, type Hito } from "@/lib/computoPena";

const iso = (d: Date | null) => d && `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

// 6 años por calendario (2192 días) desde el 16/1/2024, con 730 días de preventiva hasta la sentencia
const base: DatosPena = {
  regimen: "1980", especie: "penitenciaria", anios: 6, meses: 0,
  fechaDetencion: "2024-01-16", fechaSentencia: "2026-01-15",
  dias: 0, continua: true, fechaCumplimiento: "", diasPreventiva: 0, periodos: null,
  delito: "", tentativa: false, reiteracion: false, fechaPrimerHecho: "", fechaHecho: "", eliminativas: false, hoy: "2026-01-20",
};
const calc = (x: Partial<DatosPena> = {}) => computoPena({ ...base, ...x })!;
const hito = (r: { hitos: Hito[] }, id: string) => r.hitos.find((h) => h.id === id);

describe("fracciones sobre la pena impuesta, con la preventiva como tiempo cumplido", () => {
  it("la mitad y los dos tercios se cuentan sobre la pena, no sobre el saldo", () => {
    const r = calc();
    expect(r.preventiva.total).toBe(730);
    expect(iso(hito(r, "mitad")!.fecha)).toBe("2027-01-16");
    expect(iso(hito(r, "dos-tercios")!.fecha)).toBe("2028-01-17");
    expect(iso(r.fin.fecha)).toBe("2030-01-16");
  });
  it("sin preventiva cuenta desde que se cumple la pena", () => {
    expect(iso(hito(calc({ continua: false, fechaDetencion: "", fechaCumplimiento: "2026-01-15" }), "mitad")!.fecha)).toBe("2029-01-15");
  });
  it("fracción alcanzada antes de la sentencia: ya cumplida, con la fecha real", () => {
    const h = hito(calc({ anios: 3 }), "mitad")!; // mitad de 1096 días: 548
    expect(h.cumplida).toBe(true);
    expect(iso(h.fecha)).toBe("2025-07-17");
    expect(hito(calc(), "mitad")!.cumplida).toBe(false);
  });
  it("fracción alcanzada después de la sentencia pero antes de hoy: también ya cumplida", () => {
    expect(hito(calc({ hoy: "2027-01-16" }), "mitad")!.cumplida).toBe(true);
    expect(hito(calc({ hoy: "2027-01-15" }), "mitad")!.cumplida).toBe(false);
  });
  it("preventiva mayor que la pena: pena ya cumplida", () => {
    const r = calc({ especie: "prision", anios: 1 });
    expect(r.fin.cumplida).toBe(true);
    expect(iso(r.fin.fecha)).toBe("2025-01-16");
  });
  it("no hay hito de un tercio: ninguna norma lo respalda", () => {
    for (const regimen of ["1980", "2017"] as const) expect(hito(calc({ regimen }), "tercio")).toBeUndefined();
  });
});

describe("CPP 1980, art. 328", () => {
  it("prisión: en cualquier tiempo (num. 2) y también los dos tercios (num. 3), sin la mitad", () => {
    const r = calc({ especie: "prision", anios: 1, meses: 6 });
    expect(hito(r, "dos-tercios")!.norma).toContain("num. 3");
    expect(hito(r, "cualquier-tiempo")!.norma).toContain("num. 2");
    expect(hito(r, "mitad")).toBeUndefined();
  });
  it("penitenciaría: mitad (num. 1) y dos tercios (num. 3)", () => {
    const r = calc();
    expect(hito(r, "mitad")!.norma).toContain("num. 1");
    expect(hito(r, "dos-tercios")!.norma).toContain("num. 3");
    expect(hito(r, "cualquier-tiempo")).toBeUndefined();
  });
});

describe("CPP 2017, arts. 298 y 301 bis", () => {
  const c17 = (x: Partial<DatosPena> = {}) => calc({ regimen: "2017", ...x });
  it("prisión: en cualquier tiempo (298.4 a)", () => {
    expect(c17({ especie: "prision", anios: 1 }).hitos.map((h) => h.id)).toEqual(["cualquier-tiempo"]);
  });
  it("penitenciaría: solo la mitad (298.4 b)", () => {
    expect(c17().hitos.map((h) => h.id)).toEqual(["mitad"]);
  });
  const CONTRADICCION = "El art. 298.4 c) prevé el beneficio en este caso, pero el art. 301 bis i) lo excluye. Su aplicación es discutible";
  it("medidas eliminativas en penitenciaría: 2/3 con la contradicción al lado, sin decir que puede pedirse", () => {
    for (const fechaHecho of ["2018-09-06", "2018-09-07"]) {
      const r = c17({ eliminativas: true, fechaHecho });
      expect(r.hitos.map((h) => h.id)).toEqual(["dos-tercios"]);
      expect(r.hitos[0].label).toBe("2/3 de la pena");
      expect(iso(r.hitos[0].fecha)).toBe("2028-01-17");
      expect(r.hitos[0].nota).toBe(CONTRADICCION);
      expect(r.avisos).toEqual([]);
      expect(JSON.stringify(r)).not.toMatch(/puede pedir/);
    }
  });
  it("medidas eliminativas y hecho anterior al literal i): suma el aviso de aplicación temporal", () => {
    const r = c17({ eliminativas: true, fechaHecho: "2018-09-05" });
    expect(r.hitos[0].nota).toBe(CONTRADICCION);
    expect(r.avisos.join(" ")).toMatch(/301 bis i\).*discutible/);
  });
  it("medidas eliminativas sin fecha del hecho: la pide", () => {
    expect(c17({ eliminativas: true }).avisos.join(" ")).toMatch(/fecha del hecho.*301 bis i\)/);
  });
  it("medidas eliminativas y delito excluido por otro literal o por el 301 ter: muestra las dos cosas", () => {
    const bis = c17({ eliminativas: true, delito: "homicidio-agravado", fechaHecho: "2022-01-01" });
    expect(bis.hitos[0].nota).toBe(CONTRADICCION);
    expect(bis.avisos.join(" ")).toMatch(/excluido por CPP 2017 art\. 301 bis g\)/);
    const ter = c17({ eliminativas: true, delito: "homicidio", reiteracion: true, fechaPrimerHecho: "2020-01-01", fechaHecho: "2022-01-01" });
    expect(ter.hitos[0].nota).toBe(CONTRADICCION);
    expect(ter.avisos.join(" ")).toMatch(/301 ter g\)/);
  });
  it("las medidas eliminativas no se deducen del delito", () => {
    const r = c17({ delito: "homicidio-agravado", fechaHecho: "2018-01-01" });
    expect(r.hitos.map((h) => h.id)).toEqual(["mitad"]);
    expect(JSON.stringify(r)).not.toMatch(/301 bis i\)/);
  });
  it("prisión con medidas eliminativas: el 298.4 c) no la contempla, rige la exclusión del literal i)", () => {
    const r = c17({ especie: "prision", anios: 1, eliminativas: true, fechaHecho: "2018-09-06" });
    expect(r.excluido).toBe(true);
    expect(r.hitos).toEqual([]);
    expect(c17({ especie: "prision", anios: 1, eliminativas: true, fechaHecho: "2018-09-05" }).hitos.map((h) => h.id)).toEqual(["cualquier-tiempo"]);
  });
  // [delito, vigencia, día anterior, día siguiente]
  const VIGENCIAS_BIS = [
    ...["violacion", "abuso-sexual", "abuso-sexual-agravado", "atentado-pudor", "abuso-sin-contacto", "secuestro", "homicidio-agravado", "ley-18026"]
      .map((d) => [d, "2018-09-06", "2018-09-05", "2018-09-07"]),
    ...["rapina", "copamiento", "extorsion"].map((d) => [d, "2020-07-24", "2020-07-23", "2020-07-25"]),
    ...["ley-17815", "estupefacientes"].map((d) => [d, "2021-01-01", "2020-12-31", "2021-01-02"]),
  ];
  it.each(VIGENCIAS_BIS)("301 bis, %s: rige desde el %s", (delito, dia, antes, despues) => {
    for (const fechaHecho of [dia, despues]) {
      const r = c17({ delito, fechaHecho });
      expect(r.excluido).toBe(true);
      expect(r.hitos).toEqual([]);
      expect(r.avisos.join(" ")).toMatch(/301 bis/);
    }
    const r = c17({ delito, fechaHecho: antes });
    expect(r.excluido).toBe(false);
    expect(r.hitos.map((h) => h.id)).toEqual(["mitad"]);
    expect(r.avisos.join(" ")).toMatch(/discutible.*CPP 2017 art\. 16.*CP art\. 15.*investigación o el proceso/);
  });
  it("delito excluido sin fecha del hecho: la pide y no muestra fracciones", () => {
    const r = c17({ delito: "rapina" });
    expect(r.hitos).toEqual([]);
    expect(r.avisos.join(" ")).toMatch(/fecha del hecho/);
  });
  it("tentativa: no dice «excluido», avisa que se discute", () => {
    const r = c17({ delito: "rapina", fechaHecho: "2022-01-01", tentativa: true });
    expect(r.excluido).toBe(false);
    expect(r.hitos.map((h) => h.id)).toEqual(["mitad"]);
    expect(r.avisos.join(" ")).toMatch(/tentativa.*se discute/i);
    expect(r.avisos.join(" ")).not.toMatch(/excluido/i);
  });

  const SOLO_TER = ["lesiones-graves", "lesiones-gravisimas", "hurto-agravado", "homicidio", "ley-19574"];
  it.each([...SOLO_TER, "rapina", "copamiento", "extorsion", "estupefacientes"])("301 ter, %s: con reiteración o reincidencia rige desde el 6/9/2018", (delito) => {
    const ter = (fecha: string) => c17({ delito, reiteracion: true, fechaPrimerHecho: fecha, fechaHecho: fecha });
    for (const f of ["2018-09-06", "2018-09-07"]) {
      expect(ter(f).excluido).toBe(true);
      expect(ter(f).avisos.join(" ")).toMatch(/301 ter/);
    }
    expect(ter("2018-09-05").excluido).toBe(false);
    expect(ter("2018-09-05").avisos.join(" ")).toMatch(/301 ter.*discutible/);
  });
  it("301 ter: hechos a ambos lados de la vigencia, aviso específico sin excluir", () => {
    const r = c17({ delito: "hurto-agravado", reiteracion: true, fechaPrimerHecho: "2018-09-05", fechaHecho: "2018-09-06" });
    expect(r.excluido).toBe(false);
    expect(r.hitos.map((h) => h.id)).toEqual(["mitad"]);
    expect(r.avisos.join(" ")).toMatch(/hechos anteriores y posteriores.*301 ter/i);
  });
  it("301 ter: pide las dos fechas", () => {
    const r = c17({ delito: "hurto-agravado", reiteracion: true, fechaHecho: "2022-01-01" });
    expect(r.hitos).toEqual([]);
    expect(r.avisos.join(" ")).toMatch(/primer y del último hecho/);
  });
  it("301 ter: no se aplica sin reiteración, ni a delitos que no enumera", () => {
    for (const delito of SOLO_TER) {
      const r = c17({ delito, fechaHecho: "2022-01-01" });
      expect(r.excluido).toBe(false);
      expect(r.avisos).toEqual([]);
    }
    expect(c17({ delito: "secuestro", reiteracion: true, fechaPrimerHecho: "2018-01-01", fechaHecho: "2018-02-01" }).avisos.join(" ")).not.toMatch(/301 ter/);
  });
  it("301 ter en tentativa: también se discute", () => {
    const r = c17({ delito: "homicidio", tentativa: true, reiteracion: true, fechaPrimerHecho: "2020-01-01", fechaHecho: "2022-01-01" });
    expect(r.excluido).toBe(false);
    expect(r.avisos.join(" ")).toMatch(/se discute/);
  });
  it("los arts. 301 bis y 301 ter no se aplican a causas del CPP 1980", () => {
    expect(calc({ delito: "rapina", reiteracion: true, fechaPrimerHecho: "2022-01-01", fechaHecho: "2022-01-01" }).avisos).toEqual([]);
  });
});

describe("prisión o penitenciaría (CP art. 68)", () => {
  it("avisa si la duración no corresponde a la especie elegida", () => {
    expect(calc({ especie: "prision" }).avisos.join(" ")).toMatch(/art\. 68/);
    expect(calc({ anios: 1 }).avisos.join(" ")).toMatch(/art\. 68/);
    expect(calc({ anios: 2 }).avisos).toEqual([]);
    expect(calc({ anios: 2, especie: "prision" }).avisos).toEqual([]);
    expect(calc({ anios: 1, meses: 11, especie: "prision" }).avisos).toEqual([]);
  });
});

describe("pantalla", () => {
  it("el texto fijo no afirma desde cuándo puede pedirse la libertad", () => {
    expect(renderToStaticMarkup(createElement(ComputoPenaPage))).not.toMatch(/puede pedir/);
  });
});
