import { describe, expect, it } from "vitest";
import { calcularDonacion } from "@/lib/donacion";

const D = { patrimonio: "0", donacion: "900000", hijos: "2", ascendientes: false };

describe("donación inoficiosa (CC arts. 887, 889 y 1639)", () => {
  it("patrimonio restante de $0: donó todo lo que tenía, con dos hijos", () => {
    expect(calcularDonacion(D)).toMatchObject({ acervo: 900000, disponible: 300000, legitima: 600000, inoficiosa: 600000 });
  });
  it("vacío no es cero: si falta un dato no calcula", () => {
    for (const falta of [{ patrimonio: "" }, { donacion: "" }, { hijos: "" }]) expect(calcularDonacion({ ...D, ...falta })).toBeNull();
    for (const malo of [{ patrimonio: "-1" }, { donacion: "-1" }, { donacion: "0" }, { hijos: "-1" }, { hijos: "1.5" }]) expect(calcularDonacion({ ...D, ...malo })).toBeNull();
  });
  it("porción disponible según los legitimarios", () => {
    const disp = (hijos: string, ascendientes = false) => calcularDonacion({ patrimonio: "600000", donacion: "600000", hijos, ascendientes })!;
    expect([disp("1"), disp("2"), disp("3"), disp("5"), disp("0", true), disp("0")].map((r) => r.disponible)).toEqual([600000, 400000, 300000, 300000, 600000, 1200000]);
    expect([disp("1"), disp("2"), disp("3"), disp("0")].map((r) => r.inoficiosa)).toEqual([0, 200000, 300000, 0]);
    expect(disp("1", true).disponible).toBe(600000); // con hijos, los ascendientes no cuentan
  });
});
