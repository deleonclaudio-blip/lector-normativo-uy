import { describe, it, expect } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import PrescripcionPage from "@/app/calcular/prescripcion/page";
import { ACCIONES, vencimiento, type DatosExtra } from "@/lib/prescripcion";

const accion = (id: string) => {
  const a = ACCIONES.find((x) => x.id === id);
  if (!a) throw new Error(`falta la fila ${id}`);
  return a;
};
const vence = (id: string, desde: string, extra: DatosExtra = {}) => {
  const f = vencimiento(accion(id), desde, extra).fecha;
  return f && `${f.getFullYear()}-${String(f.getMonth() + 1).padStart(2, "0")}-${String(f.getDate()).padStart(2, "0")}`;
};

// una prueba por fila: [id, inicio, vencimiento, norma, naturaleza]
const FILAS: Array<[string, string, string, RegExp, string]> = [
  ["personal", "2021-03-10", "2031-03-10", /CC art\. 1216/, "prescripcion"],
  ["extracontractual", "2024-03-10", "2028-03-10", /CC art\. 1332/, "prescripcion"],
  ["letra", "2024-03-10", "2027-03-10", /14\.701 art\. 116/, "prescripcion"],
  ["cheque-tenedor", "2026-03-10", "2026-09-10", /14\.412 art\. 68/, "prescripcion"],
  ["cheque-endosante", "2026-03-10", "2026-09-10", /14\.412 art\. 68/, "prescripcion"],
  ["laboral-cese", "2025-06-28", "2026-06-28", /18\.091 art\. 1/, "prescripcion"],
  ["laboral-credito", "2024-03-10", "2029-03-10", /18\.091 art\. 2/, "prescripcion"],
  ["accidente", "2024-03-10", "2034-03-10", /16\.074 art\. 66/, "prescripcion"],
  ["penal-20", "2024-03-10", "2044-03-10", /CP art\. 117 num\. 1 lit\. a/, "prescripcion"],
  ["penal-15", "2024-03-10", "2039-03-10", /CP art\. 117 num\. 1 lit\. b/, "prescripcion"],
  ["penal-10", "2024-03-10", "2034-03-10", /CP art\. 117 num\. 1 lit\. c/, "prescripcion"],
  ["penal-4", "2024-03-10", "2028-03-10", /CP art\. 117 num\. 2/, "prescripcion"],
  ["penal-2", "2024-03-10", "2026-03-10", /CP art\. 117 num\. 3/, "prescripcion"],
  ["faltas", "2026-03-10", "2026-09-10", /CP art\. 118/, "prescripcion"],
  ["nulidad-relativa", "2024-03-10", "2028-03-10", /CC art\. 1568/, "sin-calificar"],
  ["redhibitoria", "2026-03-10", "2026-09-10", /CC art\. 1726/, "sin-calificar"],
  ["quanti-minoris", "2026-03-10", "2026-09-10", /CC art\. 1726/, "sin-calificar"],
  // 90 corridos desde el 3/3/2026, sin la Semana de Turismo (30/3 al 5/4)
  ["tca", "2026-03-02", "2026-06-08", /20\.333 arts\. 55 a 57/, "caducidad"],
];

describe("tabla de plazos (textos de IMPO)", () => {
  it.each(FILAS)("%s", (id, desde, esperado, norma, naturaleza) => {
    expect(vence(id, desde, { causa: "error-dolo" })).toBe(esperado);
    expect(accion(id).fuente).toMatch(norma);
    expect(accion(id).naturaleza).toBe(naturaleza);
  });
  it("cada fila tiene prueba, inicio del cómputo, enlace a IMPO y fecha de verificación", () => {
    expect(ACCIONES.map((a) => a.id).sort()).toEqual(FILAS.map((f) => f[0]).sort());
    for (const a of ACCIONES) {
      expect(a.desde.length).toBeGreaterThan(5);
      expect(a.url).toMatch(/^https:\/\/www\.impo\.com\.uy\/bases\//);
      expect(a.verificado).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    }
  });
});

describe("acción personal: transición de la Ley 19.889 art. 467", () => {
  it("si los diez años vencían antes, se consuma recién el 24/7/2022", () => {
    expect(vence("personal", "2010-05-01")).toBe("2022-07-24");
  });
  it("si los diez años vencen después del 24/7/2022, rigen los diez años", () => {
    expect(vence("personal", "2015-05-01")).toBe("2025-05-01");
  });
  it("nunca más allá de los veinte años anteriores", () => {
    expect(vence("personal", "2001-05-01")).toBe("2021-05-01");
    expect(vence("personal", "1995-05-01")).toBe("2015-05-01");
  });
  it("casos de control: 1/1/2001, 1/3/2005 y 1/9/2015", () => {
    expect(vence("personal", "2001-01-01")).toBe("2021-01-01");
    expect(vence("personal", "2005-03-01")).toBe("2022-07-24");
    expect(vence("personal", "2015-09-01")).toBe("2025-09-01");
  });
  it("aclara que el tope de 20 años es una interpretación", () => {
    expect(vencimiento(accion("personal"), "2005-03-01").avisos.join(" ")).toMatch(/20 años.*interpretación/);
  });
  it("Ley 20.061 (MVOT, BHU, ANV): la fecha pasa al 24/7/2026, con el tope de 20 años", () => {
    const publico = { acreedorPublico: true };
    expect(vence("personal", "2010-05-01", publico)).toBe("2026-07-24");
    expect(vence("personal", "2015-09-01", publico)).toBe("2026-07-24");
    expect(vence("personal", "2018-05-01", publico)).toBe("2028-05-01");
    expect(vence("personal", "2005-03-01", publico)).toBe("2025-03-01");
    expect(vencimiento(accion("personal"), "2005-03-01", publico).avisos.join(" ")).toMatch(/sin ese tope.*24\/7\/2026/i);
    expect(vence("personal", "2020-07-24", publico)).toBe("2030-07-24");
  });
  it("avisa la transición solo en deudas anteriores a la ley", () => {
    expect(vencimiento(accion("personal"), "2015-05-01").avisos.join(" ")).toMatch(/467[\s\S]*20\.061/);
    expect(vencimiento(accion("personal"), "2020-07-24").avisos).toEqual([]);
  });
});

describe("nulidad ante el TCA", () => {
  it("se suspende en las ferias y pasa al día hábil siguiente", () => {
    // 1/12 al 24/12: 24 días; feria hasta el 31/1; faltan 66 desde el 1/2/2026 → 14/4, corrido por Turismo (30/3 al 5/4)
    expect(vence("tca", "2025-11-30")).toBe("2026-04-14");
    // notificado en la feria: los 90 corren del 1/2 al 8/5/2026, sin la Semana de Turismo
    expect(vence("tca", "2026-01-26")).toBe("2026-05-08");
  });
  it("notificación del 23/12/2024: sin vencimiento, con el art. 206 y los dos plazos posibles", () => {
    const r = vencimiento(accion("tca"), "2024-12-23", { recursos: "2024-06-01" });
    expect(r.fecha).toBeNull();
    const t = r.avisos.join(" ");
    expect(t).toMatch(/206.*Las normas procesales se aplicarán a los procesos iniciados a partir de su vigencia/);
    expect(t).toMatch(/60 días \(Ley 15\.869 art\. 9\)/);
    expect(t).toMatch(/90 días \(CCA art\. 55\)/);
  });
  it("notificación del 24/12/2024: rige el Código", () => {
    // la feria corre hasta el 31/1: los 90 van del 1/2 al 8/5/2025, sin la Semana de Turismo (14 al 20/4)
    expect(vence("tca", "2024-12-24")).toBe("2025-05-08");
  });
  it("sin la fecha de los recursos: la pide para controlar el tope de dos años", () => {
    expect(vencimiento(accion("tca"), "2026-03-02").avisos.join(" ")).toMatch(/recursos.*dos años/);
  });
  it("tope de dos años (art. 56)", () => {
    // no llega a operar: valen los 90 días
    expect(vence("tca", "2026-03-02", { recursos: "2025-01-10" })).toBe("2026-06-08");
    // se cumple con los 90 días corriendo: se extiende hasta que terminen
    expect(vence("tca", "2026-03-02", { recursos: "2024-04-01" })).toBe("2026-06-08");
    expect(vencimiento(accion("tca"), "2026-03-02", { recursos: "2024-04-01" }).avisos.join(" ")).toMatch(/se extiende/);
    // se cumplió antes de la notificación: caducó a los dos años
    expect(vence("tca", "2026-03-02", { recursos: "2024-02-15" })).toBe("2026-02-15");
  });
  it("tope de dos años cumplido el día anterior, el mismo día y el siguiente a la notificación", () => {
    const con = (recursos: string) => vencimiento(accion("tca"), "2026-03-02", { recursos });
    // día anterior: caducada
    expect(vence("tca", "2026-03-02", { recursos: "2024-03-01" })).toBe("2026-03-01");
    // mismo día: ni vigente ni caducada
    expect(con("2024-03-02").fecha).toBeNull();
    expect(con("2024-03-02").avisos.join(" ")).toMatch(/mismo día.*arts\. 55 y 56 del CCA.*discutible/);
    // día siguiente: los 90 días ya corren y el plazo se extiende
    expect(vence("tca", "2026-03-02", { recursos: "2024-03-03" })).toBe("2026-06-08");
    expect(con("2024-03-03").avisos.join(" ")).toMatch(/se extiende/);
  });
  it("recursos posteriores al acto que agota la vía: pide revisar las fechas", () => {
    expect(vencimiento(accion("tca"), "2026-03-02", { recursos: "2026-03-03" }).fecha).toBeNull();
  });
  it("avisa las reglas propias del art. 55", () => {
    expect(accion("tca").avisos!.join(" ")).toMatch(/denegatoria ficta.*falta de notificación.*actos posteriores/);
  });
});

describe("accidentes de trabajo (Ley 16.074 art. 66)", () => {
  const a = accion("accidente");
  it("nombre, plazo e inicio desde la exigibilidad", () => {
    expect(a.label).toBe("Accidente de trabajo: obligaciones de la Ley 16.074 (art. 66)");
    expect(a.anios).toBe(10);
    expect(a.desde).toMatch(/exigible.*puede no coincidir con el accidente/);
    expect(JSON.stringify(a)).not.toMatch(/art\. 55/);
  });
  it("advierte lo que no incluye y la suspensión por recursos", () => {
    expect(a.avisos).toContain("No incluye la acción contra el empleador por dolo o culpa grave (art. 7) ni otros reclamos de daños. Su plazo puede ser menor: verificalo aparte.");
    expect(a.avisos!.join(" ")).toMatch(/recursos administrativos o jurisdiccionales.*suspenden.*no lo contempla/);
  });
});

describe("plazos sin calificar (CC arts. 1568, 1569, 1726 y 1727)", () => {
  it("todas las filas explican que la ley no los califica", () => {
    const filas = ACCIONES.filter((a) => a.naturaleza === "sin-calificar");
    expect(filas.map((a) => a.id).sort()).toEqual(["nulidad-relativa", "quanti-minoris", "redhibitoria"]);
    for (const a of filas) expect(a.avisos).toContain("La ley no lo califica como prescripción ni caducidad. De eso puede depender si se interrumpe o se suspende.");
  });
  it("vicios ocultos: animales y ganados tienen ley especial", () => {
    for (const id of ["redhibitoria", "quanti-minoris"]) expect(accion(id).avisos!.join(" ")).toMatch(/animales y ganados.*ley especial.*1727/);
  });
  it("nulidad relativa: pide la causa, y de ella depende el inicio", () => {
    const a = accion("nulidad-relativa");
    expect(vencimiento(a, "2024-03-10").fecha).toBeNull();
    expect(vencimiento(a, "2024-03-10").avisos.join(" ")).toMatch(/causa/);
    const desde = Object.fromEntries(a.causas!.map((c) => [c.id, c.desde]));
    expect(desde.violencia).toMatch(/cesó la violencia/);
    expect(desde["error-dolo"]).toMatch(/celebración/);
    expect(desde.incapacidad).toMatch(/terminó la incapacidad/);
    for (const c of a.causas!) expect(vence("nulidad-relativa", "2024-03-10", { causa: c.id })).toBe("2028-03-10");
  });
  it("nulidad relativa: avisa personas jurídicas y herederos", () => {
    const t = accion("nulidad-relativa").avisos!.join(" ");
    expect(t).toMatch(/personas jurídicas.*1568/i);
    expect(t).toMatch(/herederos.*1569/i);
  });
});

describe("cheque y laboral", () => {
  it("cheque: el inicio depende de quién reclama", () => {
    expect(accion("cheque-tenedor").desde).toMatch(/vencimiento del plazo de presentación/);
    expect(accion("cheque-endosante").desde).toMatch(/reembolsó el importe/);
  });
  it("laboral: un año desde el día siguiente al cese y cinco por crédito, con las interrupciones", () => {
    expect(accion("laboral-cese").desde).toMatch(/día siguiente/);
    for (const id of ["laboral-cese", "laboral-credito"]) {
      expect(accion(id).avisos!.join(" ")).toMatch(/interrumpe.*audiencia de conciliación ante el MTSS \(art\. 3\).*demanda.*\(art\. 4\)/);
    }
    expect(accion("laboral-cese").avisos!.join(" ")).toMatch(/cinco años/);
    expect(accion("laboral-credito").avisos!.join(" ")).toMatch(/un año/);
  });
});

describe("pantalla", () => {
  it("muestra norma, verificación, inicio y el aviso general", () => {
    const html = renderToStaticMarkup(createElement(PrescripcionPage));
    expect(html).toContain("CC art. 1216");
    expect(html).toContain("Verificado en IMPO el 28/12/2026");
    expect(html).toContain("Se cuenta desde: día en que la deuda es exigible");
    expect(html).toContain("La fecha no contempla interrupciones ni suspensiones");
    expect(html).toContain("criterio prudente, por analogía del Decreto 500/991 art. 113");
    expect(html).toContain("solo para los plazos en meses; para los años la app la aplica por analogía");
  });
});

describe("TCA con fechas vacías o mal formadas", () => {
  it.each(["", "abc", "2025-", "2025-02-30", "2025-13-01", "0020-01-01"])("«%s»: pide una fecha válida", (desde) => {
    const r = vencimiento(accion("tca"), desde, { recursos: "2025-01-10" });
    expect(r).toEqual({ fecha: null, avisos: ["Ingresá una fecha válida de notificación o publicación del acto."] });
  });
  it("recursos mal formados: también", () => {
    const r = vencimiento(accion("tca"), "2026-03-02", { recursos: "2025-02-30" });
    expect(r).toEqual({ fecha: null, avisos: ["Ingresá una fecha válida de interposición de los recursos administrativos."] });
  });
});
