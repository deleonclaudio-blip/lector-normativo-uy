import { describe, expect, it } from "vitest";
import { irpfCat2, tasaDeducciones, deduccionHijosMensual } from "@/lib/calc";

// BPS, Comunicado R 5/2026 «IRPF ejercicio 2026: valores mensuales» (BPC $ 6.864)
const BPC = 6864;

describe("IRPF dependientes según el Comunicado R 5/2026 del BPS", () => {
  it("límites de la escala mensual", () => {
    expect(irpfCat2(48048, BPC)).toBe(0); // MNIG
    expect(irpfCat2(68640, BPC)).toBeCloseTo((68640 - 48048) * 0.1, 2);
    const hasta15 = (68640 - 48048) * 0.1 + (102960 - 68640) * 0.15;
    expect(irpfCat2(102960, BPC)).toBeCloseTo(hasta15, 2);
    expect(irpfCat2(205920, BPC)).toBeCloseTo(hasta15 + (205920 - 102960) * 0.24, 2);
    expect(irpfCat2(900000, BPC) - irpfCat2(890000, BPC)).toBeCloseTo(3600, 2); // tramo del 36% desde 789.361
  });
  it("tasa de deducciones 14% hasta $ 102.960 y 8% por encima", () => {
    expect(tasaDeducciones(102960, BPC)).toBe(0.14);
    expect(tasaDeducciones(102961, BPC)).toBe(0.08);
  });
  it("deducción mensual por hijo $ 11.440 y con discapacidad $ 22.880", () => {
    expect(deduccionHijosMensual(1, 0, BPC)).toBe(11440);
    expect(deduccionHijosMensual(0, 1, BPC)).toBe(22880);
  });
});
