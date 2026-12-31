import { describe, expect, it } from "vitest";
import { antiguedad, calcLiquidacion, diasLicenciaAnual, mesesDespido } from "@/lib/liquidacion";

const d = (iso: string) => new Date(`${iso}T00:00:00Z`);
const ant = (a: string, b: string) => antiguedad(d(a), d(b));

describe("despido: un mes por año o fracción, tope seis (Ley 10.489 art. 4)", () => {
  it.each([
    ["2024-01-01", "2024-12-31", 1],
    ["2024-01-01", "2025-01-01", 2],
    ["2021-01-01", "2025-12-31", 5],
    ["2019-01-01", "2025-12-31", 6],
    ["2023-01-01", "2023-12-31", 1], // sin bisiesto da lo mismo
    ["2025-03-10", "2025-03-10", 1], // un solo día es fracción
  ])("%s a %s = %i", (a, b, meses) => expect(mesesDespido(ant(a, b))).toBe(meses));
});

describe("licencia: más de cinco años (Ley 12.590 arts. 1 y 2)", () => {
  it.each([
    ["5 años exactos", "2020-12-31", 20],
    ["5 años y 1 día", "2021-01-01", 21],
    ["8 años menos 1 día", "2023-12-30", 21],
    ["8 años", "2023-12-31", 22],
    ["12 años", "2027-12-31", 23],
  ])("%s", (_n, egreso, dias) => expect(diasLicenciaAnual(ant("2016-01-01", egreso))).toBe(dias));
});

describe("aniversarios de calendario", () => {
  it("cuenta el día del egreso", () => {
    expect(ant("2024-05-15", "2025-05-14")).toEqual({ anios: 1, diasRestantes: 0 });
    expect(ant("2024-05-15", "2025-05-13")).toEqual({ anios: 0, diasRestantes: 364 });
  });
  it("ingreso el 29 de febrero", () => {
    expect(ant("2020-02-29", "2021-02-27")).toEqual({ anios: 0, diasRestantes: 365 });
    expect(ant("2020-02-29", "2021-02-28")).toEqual({ anios: 1, diasRestantes: 0 });
    expect(ant("2020-02-29", "2024-02-28")).toEqual({ anios: 4, diasRestantes: 0 });
  });
});

it("la liquidación usa esas cuentas", () => {
  const base = { tipo: "despido" as const, salario: "30000", ingreso: "2021-01-01", egreso: "2025-12-31", licAnterior: "0", descuentos: "0" };
  expect(calcLiquidacion(base)).toMatchObject({ indemnizacion: 150000, diasAnuales: 20, licGenerada: 20, licencia: 20000 });
  expect(calcLiquidacion({ ...base, tipo: "malaconducta" })).toMatchObject({ indemnizacion: 0, aguinaldo: 0 });
  expect(calcLiquidacion({ ...base, egreso: "2020-12-31" })).toBeNull();
});
