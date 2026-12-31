import { describe, it, expect } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import ComputoPenaPage from "@/app/calcular/computo-pena/page";
import { computoPena, errorDatos, type DatosPena, type Periodo } from "@/lib/computoPena";
import { diaFinalDePena, redondearFraccion, sumarPena, ultimoDiaDelPeriodo } from "@/lib/criteriosPena";

const iso = (d: Date | null | undefined) => d && `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const base: DatosPena = {
  regimen: "1980", especie: "penitenciaria", anios: 6, meses: 0, dias: 0,
  continua: true, fechaDetencion: "2024-01-15", fechaSentencia: "", fechaCumplimiento: "", diasPreventiva: 0, periodos: null,
  delito: "", tentativa: false, reiteracion: false, fechaPrimerHecho: "", fechaHecho: "", eliminativas: false, hoy: "2020-01-01",
};
const calc = (x: Partial<DatosPena> = {}) => computoPena({ ...base, ...x })!;
const fechas = (x: Partial<DatosPena>) => {
  const r = calc(x);
  const f = (id: string) => iso(r.hitos.find((h) => h.id === id)?.fecha);
  return { vence: iso(r.fin.fecha), mitad: f("mitad"), dosTercios: f("dos-tercios") };
};

describe("liquidación por calendario", () => {
  it("a) 15/1/2024, 6 años", () => {
    expect(fechas({})).toEqual({ vence: "2030-01-15", mitad: "2027-01-15", dosTercios: "2028-01-16" });
    expect(calc().diasTotales).toBe(2192);
  });
  it("b) 8/5/2021, 2 años y 1 mes", () => {
    expect(fechas({ fechaDetencion: "2021-05-08", anios: 2, meses: 1 })).toEqual({ vence: "2023-06-08", mitad: "2022-05-24", dosTercios: "2022-09-28" });
  });
  it("c) 12 meses y 1 año vencen el mismo día", () => {
    for (const fechaDetencion of ["2024-01-15", "2024-02-29", "2023-03-01"]) {
      const p = { especie: "prision" as const, fechaDetencion };
      expect(fechas({ ...p, anios: 0, meses: 12 })).toEqual(fechas({ ...p, anios: 1, meses: 0 }));
    }
  });
  it("suma años, meses y días, con la regla de fin de mes", () => {
    expect(fechas({ fechaDetencion: "2024-02-29", anios: 3, meses: 1, dias: 10 }).vence).toBe("2027-04-08");
    expect(fechas({ fechaDetencion: "2026-08-31", especie: "prision", anios: 0, meses: 6 }).vence).toBe("2027-02-28");
  });
  it("muestra la pena como fue impuesta", () => {
    expect(calc().pena).toBe("6 años");
    expect(calc({ anios: 2, meses: 1 }).pena).toBe("2 años y 1 mes");
    expect(calc({ anios: 0, meses: 12, especie: "prision" }).pena).toBe("12 meses");
    expect(calc({ anios: 1, meses: 2, dias: 3, especie: "prision" }).pena).toBe("1 año, 2 meses y 3 días");
  });
  it("con detención continua no resta además la preventiva", () => {
    const r = calc({ fechaSentencia: "2026-01-15" });
    expect(iso(r.inicio)).toBe("2024-01-15");
    expect(iso(r.fin.fecha)).toBe("2030-01-15");
    expect(r.preventiva).toEqual({ total: 731, incluida: true, periodos: [] });
  });
  it("sin continuidad: descuenta los días desde la fecha en que se cumple la pena", () => {
    const r = calc({ continua: false, fechaCumplimiento: "2026-01-15", diasPreventiva: 731 });
    expect(iso(r.inicio)).toBe("2024-01-15");
    expect(iso(r.fin.fecha)).toBe("2030-01-15");
    expect(r.preventiva).toEqual({ total: 731, incluida: false, periodos: [] });
  });
  it("rechaza números no enteros", () => {
    expect(errorDatos({ ...base, anios: 1.5 })).toMatch(/enteros/);
    expect(errorDatos({ ...base, continua: false, fechaCumplimiento: "2026-01-15", diasPreventiva: 2.5 })).toMatch(/enteros/);
  });
});

describe("períodos de preventiva: ambos extremos, sin contar dos veces ningún día", () => {
  const P = (...p: Array<[string, string]>): Periodo[] => p.map(([desde, hasta]) => ({ desde: `2026-03-${desde}`, hasta: `2026-03-${hasta}` }));
  const prev = (periodos: Periodo[], fechaCumplimiento: string) => {
    const [a, b] = (["1980", "2017"] as const).map((regimen) => calc({ regimen, continua: false, fechaCumplimiento, periodos }).preventiva);
    expect(a).toEqual(b); // igual en los dos códigos
    return { total: a!.total, dias: a!.periodos.map((x) => x.dias) };
  };
  it("a) 1/3 al 10/3 con la pena desde una fecha posterior: 10", () => {
    expect(prev(P(["01", "10"]), "2026-05-01")).toEqual({ total: 10, dias: [10] });
    expect(prev(P(["01", "10"]), "2026-03-11")).toEqual({ total: 10, dias: [10] });
  });
  it("b) 1/3 al 10/3 con la pena desde el 10/3: 9", () => {
    expect(prev(P(["01", "10"]), "2026-03-10")).toEqual({ total: 9, dias: [9] });
  });
  it("c) 1/3 al 10/3 y 10/3 al 15/3: 15", () => {
    expect(prev(P(["01", "10"], ["10", "15"]), "2026-05-01")).toEqual({ total: 15, dias: [10, 5] });
    expect(prev(P(["10", "15"], ["01", "10"]), "2026-05-01").total).toBe(15);
  });
  it("un período dentro de otro, o superpuestos: cada día una vez", () => {
    expect(prev(P(["01", "20"], ["05", "10"], ["18", "25"]), "2026-05-01")).toEqual({ total: 25, dias: [20, 0, 5] });
  });
  it("d) un solo día: 1", () => {
    expect(prev(P(["01", "01"]), "2026-05-01")).toEqual({ total: 1, dias: [1] });
  });
  it("e) detención continua o período hasta el inicio de la pena: mismo vencimiento", () => {
    const continua = calc({ fechaDetencion: "2026-03-01", fechaSentencia: "2026-03-10" });
    const periodo = calc({ continua: false, fechaCumplimiento: "2026-03-10", periodos: P(["01", "10"]) });
    expect(iso(periodo.inicio)).toBe("2026-03-01");
    expect(iso(periodo.fin.fecha)).toBe(iso(continua.fin.fecha));
    expect(periodo.hitos.map((h) => iso(h.fecha))).toEqual(continua.hitos.map((h) => iso(h.fecha)));
  });
  it("los días cruzan bien un cambio de mes y un 29 de febrero", () => {
    const r = calc({ continua: false, fechaCumplimiento: "2026-01-01", periodos: [{ desde: "2024-02-28", hasta: "2024-03-01" }] });
    expect(r.preventiva!.total).toBe(3);
  });
  it("error si un período termina antes de empezar o está incompleto", () => {
    const e = (periodos: Periodo[]) => errorDatos({ ...base, continua: false, fechaCumplimiento: "2026-05-01", periodos });
    expect(e(P(["10", "01"]))).toMatch(/termina antes de empezar/);
    expect(computoPena({ ...base, continua: false, fechaCumplimiento: "2026-05-01", periodos: P(["10", "01"]) })).toBeNull();
    expect(e([{ desde: "2026-03-01", hasta: "" }])).toMatch(/fecha de inicio y de fin/);
    expect(e(P(["01", "10"]))).toBeNull();
  });
});

describe("criterios por confirmar y avisos", () => {
  it("los cuatro criterios vigentes", () => {
    const d = new Date(2026, 2, 10, 12);
    expect(ultimoDiaDelPeriodo(d)).toEqual(d);
    expect(iso(sumarPena(new Date(2024, 1, 29, 12), { anios: 1, meses: 1 }))).toBe("2025-03-29");
    expect(diaFinalDePena(d)).toEqual(d);
    expect([redondearFraccion(380.5), redondearFraccion(1096)]).toEqual([381, 1096]);
  });
  it("nota del CP art. 69 solo en penitenciaría, y aviso de los otros descuentos", () => {
    const nota = "El CP art. 69 prevé otra proporción para penitenciaría, pero la SCJ, en la sentencia 174/2016, entendió que el CPP 1980 art. 321 derogó tácitamente esa parte. El CPP 2017 art. 291 a) también descuenta uno por uno.";
    for (const regimen of ["1980", "2017"] as const) {
      expect(calc({ regimen }).notas).toContain(nota);
      expect(calc({ regimen, especie: "prision", anios: 1 }).notas).not.toContain(nota);
      expect(calc({ regimen }).notas.join(" ")).toMatch(/291 b\), c\) y d\).*medidas cautelares, trabajo y estudio.*no incluye/);
    }
  });
  it("la preventiva cubre toda la pena: lo dice, con la fecha, sin cambiar el vencimiento", () => {
    const x = { especie: "prision" as const, anios: 0, meses: 3, continua: false, fechaCumplimiento: "2025-05-01" };
    const r = calc({ ...x, diasPreventiva: 120 });
    expect(iso(r.fin.fecha)).toBe("2025-04-01");
    expect(r.avisosPreventiva.join()).toMatch(/La preventiva \(120 días\) cubre toda la pena \(90 días\): la pena se cumplió el 1\/4\/2025\./);
    // justo la pena entera (del 1/2 al 1/5/2025 hay 89 días) y un día menos
    expect(calc({ ...x, diasPreventiva: 89 }).avisosPreventiva.join()).toMatch(/cubre toda la pena.*1\/5\/2025/);
    expect(calc({ ...x, diasPreventiva: 88 }).avisosPreventiva).toEqual([]);
    expect(calc({ fechaSentencia: "2030-01-15" }).avisosPreventiva.join()).toMatch(/cubre toda la pena.*se cumplió el 15\/1\/2030\.$/);
    expect(calc({ fechaSentencia: "2030-01-14" }).avisosPreventiva).toEqual([]);
  });
  it("sentencia anterior a la detención: fechas invertidas, mismo vencimiento", () => {
    const r = calc({ fechaSentencia: "2023-12-01" });
    expect(r.avisosPreventiva.join()).toMatch(/fechas están invertidas.*1\/12\/2023.*15\/1\/2024/);
    expect(r.fin.fecha).toEqual(calc().fin.fecha);
    expect(calc({ fechaSentencia: "2024-01-15" }).avisosPreventiva).toEqual([]);
  });
  it("período posterior al inicio del cumplimiento: explica los 0 días", () => {
    const con = (desde: string, hasta: string) => calc({ continua: false, fechaCumplimiento: "2025-01-20", periodos: [{ desde, hasta }] });
    const r = con("2025-02-01", "2025-02-10");
    expect(r.preventiva.total).toBe(0);
    expect(r.avisosPreventiva.join()).toMatch(/período del 1\/2\/2025 al 10\/2\/2025 cuenta 0 días.*desde el 20\/1\/2025/);
    expect(r.fin.fecha).toEqual(calc({ continua: false, fechaCumplimiento: "2025-01-20" }).fin.fecha);
    expect(con("2025-01-20", "2025-01-25").avisosPreventiva.join()).toMatch(/cuenta 0 días/);
    expect(con("2025-01-19", "2025-01-25").avisosPreventiva).toEqual([]);
  });
  it("la pantalla avisa que la fecha no es definitiva, que los criterios están por confirmar y que no sustituye la liquidación", () => {
    const html = renderToStaticMarkup(createElement(ComputoPenaPage));
    expect(html).toMatch(/La fecha no es definitiva: los criterios con que se calcula están por confirmar/);
    expect(html).toMatch(/puede variar en un día según el criterio de la sede/);
    expect(html).toMatch(/no sustituye la liquidación de la oficina/);
  });
});
