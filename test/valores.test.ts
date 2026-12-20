import { describe, it, expect } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { VALORES, validarValores, vigente, fuenteOficial, type Valores } from "@/lib/valores";

const copia = (): Valores => JSON.parse(JSON.stringify(VALORES));

describe("valores de las calculadoras (src/data/valores.json)", () => {
  it("el archivo pasa el control: si falla, la tarea de los lunes cargó algo mal y no se publica", () => {
    expect(validarValores(VALORES)).toEqual([]);
  });

  it("rechaza valores fuera de rango, con decimales de más o sin fuente oficial", () => {
    const v = copia();
    v.bpc.valor = 68640;
    v.ui.valor = 6.73891;
    v.ur.fuente = "https://www.diario.com.uy/ur";
    const e = validarValores(v).join("\n");
    expect(e).toMatch(/bpc: 68640 fuera de rango/);
    expect(e).toMatch(/ui: más de 4 decimales/);
    expect(e).toMatch(/ur: la fuente no es un sitio oficial/);
  });

  it("rechaza fechas viejas o con formato malo", () => {
    const v = copia();
    v.ui.fecha = "2020-01-01";
    v.ur.mes = "2026-13";
    v.bpc.desde = "01/01/2026";
    const e = validarValores(v).join("\n");
    expect(e).toMatch(/ui: la fecha/);
    expect(e).toMatch(/ur: falta el mes/);
    expect(e).toMatch(/bpc: falta la fecha desde/);
  });

  it("un valor que rige más adelante va en «proximo» y entra solo cuando llega su fecha", () => {
    const v = copia();
    v.bpc.desde = "2099-01-01";
    expect(validarValores(v).join()).toMatch(/va en "proximo"/);
    const smn = { valor: 100, desde: "2026-07-01", norma: "x", fuente: "https://www.impo.com.uy/a", proximo: { valor: 110, desde: "2027-01-01", norma: "y", fuente: "https://www.impo.com.uy/b" } };
    expect(vigente(smn, "2026-12-31").valor).toBe(100);
    expect(vigente(smn, "2027-01-01").valor).toBe(110);
  });

  it("rechaza un próximo con un salto exagerado", () => {
    const v = copia();
    v.smn.proximo = { ...v.smn.proximo!, valor: Math.round(v.smn.valor * 1.5) };
    expect(validarValores(v).join()).toMatch(/demasiado/);
  });

  it("solo acepta sitios oficiales por https", () => {
    expect(fuenteOficial("https://www5.ine.gub.uy/x.pdf")).toBe(true);
    expect(fuenteOficial("https://www.impo.com.uy/valores")).toBe(true);
    expect(fuenteOficial("http://www.impo.com.uy/valores")).toBe(false);
    expect(fuenteOficial("https://impo.com.uy.ejemplo.com/")).toBe(false);
    expect(fuenteOficial("https://gub.uy.ejemplo.com/")).toBe(false);
  });

  it("ninguna calculadora tiene BPC, UI o UR escritos a mano", () => {
    const dir = join(process.cwd(), "src/app/calcular");
    const viejos = [/\b6864\b/, /6[.,]7337/, /1948[.,]97/, /"6\.26"/];
    for (const d of readdirSync(dir, { withFileTypes: true })) {
      if (!d.isDirectory()) continue;
      const f = join(dir, d.name, "page.tsx");
      let s: string;
      try { s = readFileSync(f, "utf8"); } catch { continue; }
      for (const r of viejos) expect(s, `${d.name} tiene ${r}`).not.toMatch(r);
    }
  });
});
