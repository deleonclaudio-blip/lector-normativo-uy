import { describe, it, expect } from "vitest";
import { irpfCat2, tasaDeducciones, tasaFonasaPersonal, irpfDependienteMensual, iassTramos, deduccionHijosMensual } from "@/lib/calc";
import { APORTES } from "@/lib/valores";

const T = APORTES[0].valor.fonasa;
const BPC = 6864; // BPC 2026 (Decreto 11/026)

describe("IRPF categoría II (T.O. 2023 T7 arts. 48-49)", () => {
  it("escala mensual progresiva", () => {
    expect(irpfCat2(7 * BPC, BPC)).toBe(0);
    expect(irpfCat2(100000, BPC)).toBeCloseTo(6763.2, 2);
  });
  it("tasa de deducciones 14% / 8% según 15 BPC", () => {
    expect(tasaDeducciones(15 * BPC, BPC)).toBe(0.14);
    expect(tasaDeducciones(15 * BPC + 1, BPC)).toBe(0.08);
  });
  it("deducción por hijos 20 BPC anuales (40 con discapacidad)", () => {
    expect(deduccionHijosMensual(1, 0, BPC)).toBeCloseTo((20 * BPC) / 12, 6);
    expect(deduccionHijosMensual(0, 1, BPC)).toBeCloseTo((40 * BPC) / 12, 6);
  });
  it("dependiente: incremento 6% sobre 10 BPC y deducciones al 14%", () => {
    const aportes = 100000 * 0.196;
    const r = irpfDependienteMensual({ nominal: 100000, bpc: BPC, aportesPersonales: aportes });
    expect(r.base).toBeCloseTo(106000, 6);
    expect(r.impuestoEscala).toBeCloseTo(7936.8, 2);
    expect(r.tasaDeduccion).toBe(0.14);
    expect(r.irpf).toBeCloseTo(7936.8 - aportes * 0.14, 2);
  });
  it("salario bajo no paga IRPF", () => {
    expect(irpfDependienteMensual({ nominal: 40000, bpc: BPC, aportesPersonales: 7840 }).irpf).toBe(0);
  });
});

describe("FONASA personal (tasas BPS)", () => {
  it("hasta 2,5 BPC", () => {
    expect(tasaFonasaPersonal(2 * BPC, BPC, false, true, T)).toBe(0.03);
    expect(tasaFonasaPersonal(2 * BPC, BPC, true, false, T)).toBe(0.05);
  });
  it("más de 2,5 BPC", () => {
    expect(tasaFonasaPersonal(3 * BPC, BPC, false, false, T)).toBe(0.045);
    expect(tasaFonasaPersonal(3 * BPC, BPC, false, true, T)).toBe(0.06);
    expect(tasaFonasaPersonal(3 * BPC, BPC, true, false, T)).toBe(0.065);
    expect(tasaFonasaPersonal(3 * BPC, BPC, true, true, T)).toBe(0.08);
  });
});

describe("IASS (T.O. 2023 T12 art. 8)", () => {
  it("mínimo no imponible 9 BPC y tramos 6% / 24%", () => {
    expect(iassTramos(9 * BPC, BPC)).toBe(0);
    expect(iassTramos(200000, BPC)).toBeCloseTo(25760.64, 2);
  });
});
