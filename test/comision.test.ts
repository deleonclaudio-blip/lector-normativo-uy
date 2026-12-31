import { describe, it, expect } from "vitest";
import { comisionInmobiliaria } from "@/lib/comision";

describe("comisión inmobiliaria", () => {
  it("compraventa: el porcentaje es por parte, y el total suma las dos", () => {
    const r = comisionInmobiliaria({ precio: "100000", tipo: "venta", pct: "3" })!;
    expect(r.porParte).toBeCloseTo(3000, 6);
    expect(r.comisionTotal).toBeCloseTo(6000, 6);
    expect(r.iva).toBeCloseTo(1320, 6);
    expect(r.totalConIva).toBeCloseTo(7320, 6);
  });
  it("arrendamiento: el porcentaje es sobre los doce meses del primer año", () => {
    const r = comisionInmobiliaria({ precio: "20000", tipo: "arrendamiento", pct: "5" })!;
    expect(r.comisionTotal).toBeCloseTo(12000, 6);
    expect(r.porParte).toBeCloseTo(6000, 6);
  });
  it("0% es cero y no el porcentaje habitual", () => {
    expect(comisionInmobiliaria({ precio: "100000", tipo: "venta", pct: "0" })?.comisionTotal).toBe(0);
  });
});
