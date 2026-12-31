import { deflateRawSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { factorIpc, indiceIpc, interes, IPC, nombreMes } from "@/lib/ipc";
import { parseIpcSheet, unzipEntry, validarIpc } from "@/lib/ineXlsx";

const siguiente = (mes: string, n: number) => {
  const d = new Date(`${mes}-01T00:00:00Z`);
  d.setUTCMonth(d.getUTCMonth() + n);
  return `${d.toISOString().slice(0, 7)}-10`;
};

describe("serie del INE", () => {
  it("control: diciembre de 2023 a diciembre de 2024 da 5,49%", () => {
    expect(((indiceIpc("2024-12")! / indiceIpc("2023-12")! - 1) * 100).toFixed(2)).toBe("5.49");
    // la misma variación por la regla del art. 2: se paga en enero de 2025
    expect(((factorIpc("2023-12-15", "2025-01-20")!.factor - 1) * 100).toFixed(2)).toBe("5.49");
  });
  it("valores publicados y extremos de la serie", () => {
    expect(indiceIpc("2022-10")).toBeCloseTo(100, 6); // base
    expect(indiceIpc("2026-11")).toBeCloseTo(120.19, 2);
    expect(IPC.primerMes).toBe("1937-07");
    expect(indiceIpc(IPC.ultimoMes)).not.toBeNull();
    expect(indiceIpc(siguiente(IPC.ultimoMes, 1))).toBeNull();
    expect(indiceIpc("1937-06")).toBeNull();
    expect(nombreMes("2026-11")).toBe("noviembre de 2026");
  });
});

describe("regla del Decreto-Ley 14.500 art. 2", () => {
  it("mes de nacimiento contra mes anterior al pago", () => {
    expect(factorIpc("2020-03-31", "2024-01-01")).toMatchObject({ mesInicial: "2020-03", mesFinal: "2023-12", mesFaltante: null, sinVariacion: false });
  });
  it("si el índice no está publicado, el último y lo dice", () => {
    const justo = factorIpc("2020-03-01", siguiente(IPC.ultimoMes, 1))!;
    expect(justo).toMatchObject({ mesFinal: IPC.ultimoMes, mesFaltante: null });
    const pago = siguiente(IPC.ultimoMes, 2);
    expect(factorIpc("2020-03-01", pago)).toMatchObject({ mesFinal: IPC.ultimoMes, factor: justo.factor, mesFaltante: siguiente(IPC.ultimoMes, 1).slice(0, 7) });
  });
  it("pago en el mismo mes o en el siguiente: no hay variación, y nunca baja el monto", () => {
    expect(factorIpc("2024-05-02", "2024-05-30")).toMatchObject({ factor: 1, sinVariacion: true });
    expect(factorIpc("2024-05-02", "2024-06-30")).toMatchObject({ factor: 1, sinVariacion: true });
    expect(factorIpc("2099-05-02", "2099-06-30")).toMatchObject({ factor: 1, sinVariacion: true, indiceInicial: null });
  });
  it("fechas que no sirven", () => {
    expect(factorIpc("2024-05-02", "2024-05-01")).toBeNull();
    expect(factorIpc("", "2024-05-01")).toBeNull();
    expect(factorIpc("1930-01-01", "2024-05-01")).toBeNull();
  });
});

describe("intereses (Decreto-Ley 14.500 art. 4)", () => {
  it("6% anual sobre el valor actualizado, no sobre el original", () => {
    const { factor } = factorIpc("2023-12-15", "2025-01-20")!;
    const r = interes(100000 * factor, 6, "2024-01-20", "2025-01-19", "simple")!;
    expect(r.dias).toBe(365);
    expect(r.interes).toBeCloseTo(6000 * factor, 6);
    expect(r.interes).toBeGreaterThan(6300);
  });
  it("compuesto y fechas invertidas", () => {
    expect(interes(1000, 10, "2022-01-01", "2024-01-01", "compuesto")!.interes).toBeCloseTo(210, 6);
    expect(interes(1000, 6, "2024-01-02", "2024-01-01", "simple")).toBeNull();
    expect(interes(1000, NaN, "2024-01-01", "2024-01-02", "simple")).toBeNull();
  });
});

describe("planilla del INE", () => {
  it("lee fecha e índice, y saltea títulos y pie", () => {
    const xml = `<row r="8"><c r="A8" t="s"><v>5</v></c><c r="B8" t="s"><v>6</v></c></row><row r="11"><c r="A11" s="3"><v>13697</v></c><c r="B11"><f>x</f><v>1.5E-7</v></c></row><row r="12"><c r="A12"><v>13728</v></c><c r="B12"/><c r="C12"><v>9</v></c></row><row r="99"><c r="A99" t="s"><v>7</v></c></row>`;
    expect(parseIpcSheet(xml)).toEqual([{ mes: "1937-07", indice: 1.5e-7 }]);
  });
  it("frena si faltan meses, no empieza donde debe o no da el control", () => {
    expect(() => validarIpc([])).toThrow(/julio de 1937/);
    expect(() => validarIpc([{ mes: "1937-07", indice: 1 }, { mes: "1937-09", indice: 1 }])).toThrow(/se esperaba 1937-08/);
    expect(() => validarIpc([{ mes: "1937-07", indice: 1 }])).toThrow(/5\.49/);
  });
  it("abre un archivo del ZIP", () => {
    const name = Buffer.from("xl/a.xml");
    const data = deflateRawSync(Buffer.from("<a>ñ</a>"));
    const local = Buffer.alloc(30);
    local.writeUInt16LE(name.length, 26);
    const central = Buffer.alloc(46);
    central.writeUInt16LE(8, 10);
    central.writeUInt32LE(data.length, 20);
    central.writeUInt16LE(name.length, 28);
    const end = Buffer.alloc(22);
    end.write("PK\x05\x06", 0, "latin1");
    end.writeUInt16LE(1, 10);
    end.writeUInt32LE(local.length + name.length + data.length, 16);
    const zip = Buffer.concat([local, name, data, central, name, end]);
    expect(unzipEntry(zip, "xl/a.xml")).toBe("<a>ñ</a>");
    expect(() => unzipEntry(zip, "otro")).toThrow(/Falta otro/);
    expect(() => unzipEntry(Buffer.from("hola"), "x")).toThrow(/no es un \.xlsx/);
  });
});
