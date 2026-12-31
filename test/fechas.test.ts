import { describe, it, expect } from "vitest";
import { sumarPlazo } from "@/lib/fechas";
import { ACCIONES, vencimiento } from "@/lib/prescripcion";
import { calcularVencimiento, fecha } from "@/lib/plazos";

const iso = (d: Date | null) => d && `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const mas = (desde: string, anios = 0, meses = 0, dias = 0) => iso(sumarPlazo(new Date(desde + "T12:00:00"), { anios, meses, dias }));

describe("fin de mes: si el mes de vencimiento no tiene ese día, vale el último", () => {
  it("plazos en meses", () => {
    expect(mas("2026-08-31", 0, 6)).toBe("2027-02-28");
    expect(mas("2027-08-31", 0, 6)).toBe("2028-02-29");
    expect(mas("2026-03-31", 0, 1)).toBe("2026-04-30");
    expect(mas("2026-08-15", 0, 6)).toBe("2027-02-15");
    expect(mas("2026-12-31", 0, 2)).toBe("2027-02-28");
  });
  it("plazos en años, con el 29 de febrero", () => {
    expect(mas("2024-02-29", 1)).toBe("2025-02-28");
    expect(mas("2024-02-29", 4)).toBe("2028-02-29");
  });
  it("suma años y meses de una sola vez y ajusta solo si el mes final no tiene ese día", () => {
    expect(mas("2024-02-29", 1, 1)).toBe("2025-03-29");
    expect(mas("2024-02-29", 0, 13)).toBe("2025-03-29");
    expect(mas("2024-02-29", 1)).toBe("2025-02-28");
    expect(mas("2025-01-31", 0, 1)).toBe("2025-02-28");
  });
  it("suma años y meses juntos y al final los días", () => {
    expect(mas("2024-02-29", 1, 1)).toBe("2025-03-29");
    expect(mas("2026-01-31", 0, 1, 1)).toBe("2026-03-01");
  });
  it("se aplica a todas las filas de prescripción en meses o años", () => {
    for (const a of ACCIONES.filter((x) => !x.dias)) {
      const [desde, espera] = a.meses ? ["2026-08-31", "2027-02-28"] : ["2024-02-29", iso(new Date(2024 + a.anios!, 2, 0))];
      expect([a.id, iso(vencimiento(a, desde!, { causa: "violencia" }).fecha)]).toEqual([a.id, espera]);
    }
  });
  it("se aplica al tope de dos años del TCA", () => {
    // recursos del 29/2/2024: los dos años se cumplen el 28/2/2026, antes de la notificación
    expect(iso(vencimiento(ACCIONES.find((a) => a.id === "tca")!, "2026-03-02", { recursos: "2024-02-29" }).fecha)).toBe("2026-02-28");
  });
  it("los plazos procesales en años ya lo aplicaban", () => {
    // 28/2/2025, viernes
    expect(calcularVencimiento(fecha(2024, 2, 29), 1, "anios").vence.toISOString().slice(0, 10)).toBe("2025-02-28");
  });
});
