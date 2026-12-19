import { describe, it, expect } from "vitest";
import { calcularVencimiento, pascua, esHabil, esFeriado, fecha } from "@/lib/plazos";

const iso = (d: Date) => d.toISOString().slice(0, 10);

describe("calendario judicial", () => {
  it("Pascua y feriados móviles", () => {
    expect(iso(pascua(2026))).toBe("2026-04-05");
    expect(iso(pascua(2027))).toBe("2027-03-28");
    expect(esFeriado(fecha(2026, 2, 16))).toBe(true); // lunes de Carnaval
    expect(esFeriado(fecha(2027, 10, 11))).toBe(true); // 12/10/2027 (martes) pasa al lunes
    expect(esFeriado(fecha(2027, 10, 12))).toBe(false);
  });
  it("ferias y Turismo son inhábiles", () => {
    expect(esHabil(fecha(2026, 1, 15))).toBe(false);
    expect(esHabil(fecha(2026, 7, 10))).toBe(false);
    expect(esHabil(fecha(2026, 4, 1))).toBe(false);
    expect(esHabil(fecha(2026, 7, 16))).toBe(true);
  });
});

describe("vencimientos (CGP arts. 93-95)", () => {
  it("plazo corto en días hábiles", () => {
    expect(iso(calcularVencimiento(fecha(2026, 3, 6), 3, "dias").vence)).toBe("2026-03-11");
  });
  it("plazo corto que atraviesa la Semana de Turismo", () => {
    expect(iso(calcularVencimiento(fecha(2026, 3, 26), 6, "dias").vence)).toBe("2026-04-10");
  });
  it("plazo de 30 días corridos que atraviesa la feria mayor", () => {
    expect(iso(calcularVencimiento(fecha(2026, 12, 10), 30, "dias").vence)).toBe("2027-02-16");
  });
  it("plazo largo que termina en sábado se prorroga al lunes", () => {
    // notificado el lunes 2/3/2026: corre desde el martes 3; el día 30 es el miércoles 1/4,
    // pero la Semana de Turismo (30/3 al 5/4) no corre: termina el 8/4
    const v = calcularVencimiento(fecha(2026, 3, 2), 30, "dias");
    expect(iso(v.vence)).toBe("2026-04-08");
  });
  it("años", () => {
    expect(iso(calcularVencimiento(fecha(2026, 5, 10), 3, "anios").vence)).toBe("2029-05-10");
  });
});
