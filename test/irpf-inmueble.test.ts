import { describe, it, expect } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import IrpfInmueblePage from "@/app/calcular/irpf-inmueble/page";
import { ResultadoIrpf } from "@/app/calcular/irpf-inmueble/Resultado";
import { fechasUI, irpfInmueble, motivoSinFicto, motivoSinReal, type DatosIrpfInmueble } from "@/lib/irpfInmueble";

const real: DatosIrpfInmueble = {
  precioVenta: "5000000", valorCatastro: "4000000", fechaAdquisicion: "2007-06-30", fechaVenta: "2026-11-10", itp: "0", costoYaActualizado: "", esRural: false, heredadoODonado: false, costoAdquisicion: "3000000", uiAdquisicion: "", uiActual: "6.7337",
  esViviendaPermanente: false, porcentaje: "100", mitadReinvertida: false, dentroDe12Meses: false, nuevaHasta1800000: false, criterio: "real",
};
const confirmadas = { esViviendaPermanente: true, mitadReinvertida: true, dentroDe12Meses: true, nuevaHasta1800000: true };

describe("IRPF por venta de inmueble", () => {
  it("criterio real sin la UI de adquisición: no calcula, en vez de dar impuesto cero", () => {
    expect(irpfInmueble(real)).toBeNull();
    expect(irpfInmueble({ ...real, uiAdquisicion: "0" })).toBeNull();
  });
  it("criterio real sin la UI actual: tampoco calcula", () => {
    expect(irpfInmueble({ ...real, uiAdquisicion: "5", uiActual: "" })).toBeNull();
  });
  it("criterio real con las dos UI", () => {
    // costo 3.000.000 × 6/5 = 3.600.000; renta 1.400.000; 12% = 168.000
    expect(irpfInmueble({ ...real, uiAdquisicion: "5", uiActual: "6" })?.impFinal).toBeCloseTo(168000, 2);
  });
  it("el ficto no necesita la UI", () => {
    expect(irpfInmueble({ ...real, criterio: "ficto", uiActual: "" })?.impFinal).toBeCloseTo(90000, 2);
    // invocar la exoneración sin confirmar las condiciones ya no da cero
    expect(irpfInmueble({ ...real, criterio: "ficto", esViviendaPermanente: true })?.impFinal).toBeCloseTo(90000, 2);
  });
});

describe("ficto y valor de Catastro (T.O. 2023, Título 7, art. 29)", () => {
  const ficto: DatosIrpfInmueble = { ...real, criterio: "ficto" };
  it("no rural adquirido el 30/6/2007: permite el ficto", () => {
    expect(motivoSinFicto(ficto)).toBeNull();
    expect(irpfInmueble(ficto)?.impFinal).toBeCloseTo(90000, 2);
  });
  it.each<[string, Partial<DatosIrpfInmueble>, RegExp]>([
    ["adquirido el 1/7/2007", { fechaAdquisicion: "2007-07-01" }, /Solo corresponde el criterio real.*antes del 1\/7\/2007/],
    ["rural adquirido el 1/7/2007", { fechaAdquisicion: "2007-07-01", esRural: true }, /Solo corresponde el criterio real/],
    ["rural de 2005", { fechaAdquisicion: "2005-03-10", esRural: true }, /IMIPVIR.*simulador de la DGI/],
    ["sin fecha", { fechaAdquisicion: "" }, /Ingresá la fecha de adquisición/],
    ["con el año a medio escribir", { fechaAdquisicion: "0020-03-10" }, /Ingresá la fecha de adquisición/],
    ["sin indicar si es rural", { esRural: null }, /Indicá si el inmueble es rural/],
  ])("%s: no calcula el ficto y dice por qué", (_, d, motivo) => {
    expect(irpfInmueble({ ...ficto, ...d })).toBeNull();
    const html = renderToStaticMarkup(createElement(ResultadoIrpf, { s: { ...ficto, ...d } }));
    expect(html).toMatch(motivo);
    expect(html).not.toMatch(/\$|Retención/);
    // el criterio real sigue disponible si hay fecha, sin exponer un ficto
    if (/fecha/.test(String(motivo))) return;
    expect(irpfInmueble({ ...real, uiAdquisicion: "5", uiActual: "6", ...d })).toMatchObject({ baseFicto: 0, impFicto: 0, gananciaReal: 1400000 });
  });
  it("valor de Catastro mayor que el precio: es la base en los dos criterios", () => {
    const c = { valorCatastro: "6000000" };
    expect(irpfInmueble({ ...ficto, ...c })?.impFinal).toBeCloseTo(108000, 2); // 6.000.000 × 15% × 12%
    // 6.000.000 − 3.600.000 = 2.400.000; 12% = 288.000
    const r = { ...real, ...c, uiAdquisicion: "5", uiActual: "6" };
    expect(irpfInmueble(r)?.impFinal).toBeCloseTo(288000, 2);
    expect(renderToStaticMarkup(createElement(ResultadoIrpf, { s: r }))).toContain("El precio es menor que el valor real de Catastro");
  });
  it("sin el valor de Catastro avisa que no se comprobó el mínimo", () => {
    expect(renderToStaticMarkup(createElement(ResultadoIrpf, { s: { ...ficto, valorCatastro: "" } }))).toContain("Falta el valor real de Catastro");
    expect(renderToStaticMarkup(createElement(ResultadoIrpf, { s: ficto }))).not.toContain("Falta el valor real");
  });
  it("heredado o donado: avisa en los dos criterios, también sin resultado", () => {
    for (const d of [ficto, real, { ...ficto, fechaAdquisicion: "" }]) {
      const html = (heredadoODonado: boolean) => renderToStaticMarkup(createElement(ResultadoIrpf, { s: { ...d, heredadoODonado } }));
      expect(html(true)).toContain("la fecha y el valor de adquisición requieren verificación");
      expect(html(false)).not.toContain("requieren verificación");
    }
  });
  it("la pantalla pide la fecha, si es rural y el valor de Catastro", () => {
    const html = renderToStaticMarkup(createElement(IrpfInmueblePage));
    for (const t of ["Fecha de adquisición", "¿Es rural?", "Valor real de Catastro", "heredado o donado"]) expect(html).toContain(t);
  });
});

describe("criterio real: UI, costo e ITP (T.O. 2023, Título 7, art. 29)", () => {
  const con: DatosIrpfInmueble = { ...real, fechaAdquisicion: "2015-03-15", costoAdquisicion: "1000000", uiAdquisicion: "3", uiActual: "6" };
  const html = (d: Partial<DatosIrpfInmueble>) => renderToStaticMarkup(createElement(ResultadoIrpf, { s: { ...con, ...d } }));
  it.each([
    ["2015-03-15", "2026-11-10", "2015-04-01", "2026-10-31"],
    ["2015-12-20", "2026-01-15", "2016-01-01", "2025-12-31"],
    ["2015-04-01", "2024-03-01", "2015-05-01", "2024-02-29"],
  ])("compra %s y venta %s: UI del %s y del %s", (fechaAdquisicion, fechaVenta, compra, venta) => {
    expect(fechasUI({ fechaAdquisicion, fechaVenta })).toEqual({ compra, venta });
  });
  it("muestra las fechas exactas de cada UI", () => {
    expect(html({})).toMatch(/UI de la compra: 1\/4\/2015.*UI de la venta: 31\/10\/2026/);
  });
  it("costo 1.000.000 con UI 3 y 6: 2.000.000", () => {
    expect(irpfInmueble(con)).toMatchObject({ costoActualizado: 2000000, gananciaReal: 3000000 });
  });
  it.each(["", "0"])("costo «%s»: sin resultado, lo pide", (costoAdquisicion) => {
    expect(irpfInmueble({ ...con, costoAdquisicion })).toBeNull();
    expect(html({ costoAdquisicion })).toMatch(/Ingresá el costo de adquisición/);
    expect(html({ costoAdquisicion })).not.toMatch(/\$|Retención/);
  });
  it("compra y venta en el mismo mes o en meses seguidos: no calcula y avisa", () => {
    for (const fechaVenta of ["2015-03-20", "2015-04-30"]) {
      expect(irpfInmueble({ ...con, fechaVenta })).toBeNull();
      expect(html({ fechaVenta })).toMatch(/demasiado cercanas.*1\/4\/2015.*31\/3\/2015|demasiado cercanas.*1\/4\/2015.*28\/2\/2015/);
    }
    expect(irpfInmueble({ ...con, fechaVenta: "2015-05-01" })).not.toBeNull(); // UI del 1/4 y del 30/4
  });
  it("venta anterior a la compra: no calcula con ningún criterio", () => {
    for (const criterio of ["real", "ficto"] as const) {
      const d = { criterio, fechaAdquisicion: "2005-03-10", fechaVenta: "2004-01-01" };
      expect(irpfInmueble({ ...con, ...d })).toBeNull();
      expect(html(d)).toMatch(/venta es anterior a la de adquisición/);
    }
  });
  it("sin alguna fecha: no calcula y la pide", () => {
    expect(irpfInmueble({ ...con, fechaVenta: "" })).toBeNull();
    expect(motivoSinReal({ ...con, fechaVenta: "" })).toMatch(/fecha de venta/);
    expect(irpfInmueble({ ...con, fechaAdquisicion: "" })).toBeNull();
    expect(motivoSinReal({ ...con, fechaAdquisicion: "" })).toMatch(/fecha de adquisición/);
  });
  it("compra anterior al 1/6/2002: no usa la UI, explica por qué y acepta el costo ya actualizado", () => {
    const d = { fechaAdquisicion: "2002-05-31" };
    expect(irpfInmueble({ ...con, ...d })).toBeNull();
    expect(html(d)).toMatch(/Ingresá el costo de adquisición ya actualizado.*por IPC hasta esa fecha/);
    const r = { ...d, costoYaActualizado: "3000000", itp: "80000", uiAdquisicion: "", uiActual: "" };
    expect(irpfInmueble({ ...con, ...r })).toMatchObject({ costoActualizado: 3000000, gananciaReal: 1920000 });
    expect(html(r)).toMatch(/anterior al 1\/6\/2002/);
    expect(html(r)).not.toMatch(/UI de la compra/);
    // desde el 1/6/2002 se actualiza por UI y el costo ya actualizado no se mira
    expect(irpfInmueble({ ...con, fechaAdquisicion: "2002-06-01", costoYaActualizado: "9" })?.costoActualizado).toBe(2000000);
  });
  it("el ITP se resta solo en el criterio real; si falta, avisa", () => {
    expect(irpfInmueble({ ...con, itp: "80000" })?.impFinal).toBeCloseTo(350400, 2); // (5.000.000 − 2.000.000 − 80.000) × 12%
    const ficto = { criterio: "ficto" as const, fechaAdquisicion: "2005-03-10", itp: "80000" };
    expect(irpfInmueble({ ...con, ...ficto })?.impFinal).toBeCloseTo(90000, 2);
    expect(html({ itp: "" })).toMatch(/Falta el ITP/);
    expect(html({ itp: "0" })).not.toMatch(/Falta el ITP/);
    expect(html({ ...ficto, itp: "" })).not.toMatch(/ITP/);
  });
});

describe("exoneración de vivienda permanente (T.O. 2023, Título 7, art. 38 lit. L)", () => {
  const con = (x: Partial<DatosIrpfInmueble>) => irpfInmueble({ ...real, ...confirmadas, ...x });
  it("con las cuatro condiciones da cero, sin exigir la UI de la compra", () => {
    for (const criterio of ["real", "ficto"] as const) expect(con({ criterio })).toMatchObject({ impFinal: 0, exonerado: true, pendientes: [] });
  });
  it.each(["mitadReinvertida", "dentroDe12Meses", "nuevaHasta1800000"] as const)("sin confirmar %s no exonera", (c) => {
    const r = con({ criterio: "ficto", [c]: false })!;
    expect(r).toMatchObject({ exonerado: false });
    expect(r.pendientes).toHaveLength(1);
    expect(r.impFinal).toBeCloseTo(90000, 2);
    expect(con({ [c]: false })).toBeNull(); // real sin la UI de la compra: tampoco hay monto
  });
  it("la UI de la venta es obligatoria para evaluarla", () => {
    expect(con({ uiActual: "" })).toBeNull();
    const r = con({ criterio: "ficto", uiActual: "" })!;
    expect(r.exonerado).toBe(false);
    expect(r.pendientes.join()).toMatch(/UI del último día del mes anterior a la venta/);
  });
  it("tope de 1.200.000 UI: inclusive", () => {
    expect(con({ criterio: "ficto", precioVenta: "7200000", uiActual: "6" })?.exonerado).toBe(true);
    const r = con({ criterio: "ficto", precioVenta: "7200001", uiActual: "6" })!;
    expect(r.exonerado).toBe(false);
    expect(r.pendientes.join()).toMatch(/supera 1\.200\.000 UI/);
  });
  it("precio por debajo del tope y Catastro por encima: no cumple", () => {
    const r = con({ criterio: "ficto", precioVenta: "5000000", valorCatastro: "7200001", uiActual: "6" })!;
    expect(r.exonerado).toBe(false);
    expect(r.pendientes).toEqual(["La operación supera 1.200.000 UI, según el mayor entre el precio y el valor real de Catastro."]);
    expect(con({ criterio: "ficto", precioVenta: "5000000", valorCatastro: "7200000", uiActual: "6" })?.exonerado).toBe(true);
  });
  it("compara la parte de quien pide la devolución, y dice que vale solo para ella", () => {
    const d = { criterio: "ficto" as const, precioVenta: "10000000", valorCatastro: "14400000", uiActual: "6" };
    expect(con(d)?.exonerado).toBe(false);
    expect(con({ ...d, porcentaje: "50" })?.exonerado).toBe(true); // 14.400.000 × 50% = 7.200.000
    expect(con({ ...d, porcentaje: "51" })?.exonerado).toBe(false);
    const html = (porcentaje: string) => renderToStaticMarkup(createElement(ResultadoIrpf, { s: { ...real, ...confirmadas, porcentaje } }));
    expect(html("50")).toContain("Vale solo para el 50%");
    expect(html("100")).not.toContain("Vale solo para");
  });
  it("sin el valor de Catastro o con un porcentaje inválido no la da por cumplida", () => {
    expect(con({ criterio: "ficto", valorCatastro: "" })?.pendientes.join()).toMatch(/Falta el valor real de Catastro/);
    for (const porcentaje of ["", "0", "-5", "101"]) expect(con({ criterio: "ficto", porcentaje })?.pendientes.join()).toMatch(/Indicá qué porcentaje/);
  });
});

describe("pantalla del resultado", () => {
  const texto = (d: DatosIrpfInmueble) => renderToStaticMarkup(createElement(ResultadoIrpf, { s: d })).replace(/<[^>]*>/g, " ");
  const casos: Array<[string, Partial<DatosIrpfInmueble>]> = [
    ["sin la UI de adquisición", { uiAdquisicion: "", uiActual: "6" }],
    ["sin la UI actual", { uiAdquisicion: "5", uiActual: "" }],
    ["sin ninguna de las dos", { uiAdquisicion: "", uiActual: "" }],
    ["con una UI en cero", { uiAdquisicion: "0", uiActual: "6" }],
    ["sin UI y con vivienda permanente", { uiAdquisicion: "", esViviendaPermanente: true }],
  ];
  it.each(casos)("%s: «Completá la UI» y ningún monto", (_, d) => {
    const t = texto({ ...real, ...d });
    expect(t).toContain("Completá la UI");
    expect(t).not.toMatch(/\$|\d/);
    expect(t).not.toMatch(/ganancia|retención/i);
  });
  it("exonerada: $0 y aviso de devolución ante la DGI", () => {
    const t = texto({ ...real, ...confirmadas });
    expect(t).toMatch(/\$\s?0/);
    expect(t).toMatch(/devolución ante la DGI/);
  });
  it("con condiciones sin confirmar no muestra $0 y dice cuáles faltan", () => {
    const t = texto({ ...real, ...confirmadas, criterio: "ficto", dentroDe12Meses: false });
    expect(t).not.toMatch(/\$\s?0(?![\d.,])/);
    expect(t).toMatch(/12 meses/);
    expect(t).toMatch(/90[.,]000/);
  });
  it("aclara cómo se compara el tope si hay varios dueños", () => {
    const html = renderToStaticMarkup(createElement(IrpfInmueblePage));
    expect(html).toContain("el tope de 1.200.000 UI se compara con el monto que corresponde a quien pide la devolución, no con el precio total");
    expect(html).toMatch(/La ley dice «monto de la operación».*instructivos de la DGI de los formularios 1700 y 5700/);
  });
  it("con las dos UI muestra los montos", () => {
    const t = texto({ ...real, uiAdquisicion: "5", uiActual: "6" });
    expect(t).toMatch(/Retención IRPF\s+\$\s?168[.,]000/);
    expect(t).not.toContain("Completá la UI");
  });
});
