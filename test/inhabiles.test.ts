import { readFileSync } from "node:fs";
import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import { openDb, type DB } from "@/db/client";
import { migrateDb } from "@/db/migrate";
import { nonworkingDays } from "@/db/schema";
import { listDeclaraciones, saveDeclaracion, setEstado, type DatosDeclaracion } from "@/lib/declaraciones";
import { OTRA, aDMA, calcularConDeclarados, leerFechas, localidades, sedesDe, type Declaracion } from "@/lib/inhabiles";
import { calcularVencimiento, fecha, parseISO } from "@/lib/plazos";
import { ACCIONES, vencimiento } from "@/lib/prescripcion";

let db: DB;
beforeEach(() => {
  db = openDb(":memory:"); // las confirmaciones quedan solo acá
  migrateDb(db);
});

const datos = (d: Declaracion): DatosDeclaracion => ({
  id: d.id, fechas: d.fechas.map(aDMA).join(", "), alcance: d.alcance, localidad: d.localidad ?? "", sedes: d.sedes.join("\n"), organo: d.organo,
  resolucion: d.resolucion ?? "", fechaResolucion: d.fechaResolucion ?? "", enlace: d.enlace ?? "", adjunto: d.adjunto ?? "", publicado: d.publicado ?? "", nota: d.nota ?? "", leida: true,
});
const una = (id: string) => listDeclaraciones(db).find((d) => d.id === id)!;
const confirmar = (id: string, cambios: Partial<DatosDeclaracion> = {}) => saveDeclaracion(db, { ...datos(una(id)), ...cambios }, true);
function confirmarTodas() {
  for (const d of listDeclaraciones(db)) confirmar(d.id, d.alcance === "a_confirmar" ? { alcance: "pais" } : {});
}
const calc = (notif: string, dias: number, localidad = "", sede = "") => calcularConDeclarados(parseISO(notif)!, dias, "dias", listDeclaraciones(db), { localidad, sede });
const iso = (d: Date) => d.toISOString().slice(0, 10);
const vence = (...a: Parameters<typeof calc>) => iso(calc(...a).con.vence);

const PAYSANDU = (turno: number) => `Juzgado Letrado de Paysandú de ${turno}º Turno`;
/** notificado, días, localidad, sede, con declaraciones, sin declaraciones */
const CASOS: Array<[string, number, string, string, string, string]> = [
  ["2026-09-07", 3, "Paysandú", PAYSANDU(1), "2026-09-16", "2026-09-10"],
  ["2026-09-07", 3, "Paysandú", PAYSANDU(3), "2026-09-16", "2026-09-10"], // resoluciones 1064 y 1101: 1º, 3º y 7º
  ["2026-09-07", 3, "Paysandú", PAYSANDU(7), "2026-09-16", "2026-09-10"],
  ["2026-09-07", 3, "Paysandú", PAYSANDU(2), "2026-09-10", "2026-09-10"], // la noticia lo nombra, las resoluciones no
  ["2026-10-20", 3, OTRA, "", "2026-10-26", "2026-10-23"],
  ["2026-10-01", 15, OTRA, "", "2026-10-26", "2026-10-23"],
  ["2026-10-20", 17, "Montevideo", "", "2026-11-09", "2026-11-06"],
  ["2026-10-20", 17, "Canelones", "", "2026-11-06", "2026-11-06"],
  ["2026-12-21", 3, OTRA, "", "2027-02-01", "2026-12-24"],
];

describe("declaraciones de 2026", () => {
  it("entran siete, todas pendientes, con su enlace", () => {
    const ds = listDeclaraciones(db);
    expect(ds.map((d) => d.resolucion)).toEqual(["1598/2026", "1356/2026", null, "1101/2026", "1064/2026", "939/2026", "8/2026"]);
    expect(ds.every((d) => d.estado === "pendiente" && d.enlace?.startsWith("https://www.poderjudicial.gub.uy/"))).toBe(true);
    expect(una("dgsa-2026-10-22").alcance).toBe("a_confirmar");
    expect(una("scj-2026-1064").nota).toMatch(/no coinciden/);
  });

  it.each(CASOS)("confirmadas: %s, %i días, %s %s → %s", (notif, dias, loc, sede, con, sin) => {
    confirmarTodas();
    const r = calc(notif, dias, loc, sede);
    expect([iso(r.con.vence), iso(r.sin.vence)]).toEqual([con, sin]);
    expect(r.cambia).toBe(con !== sin);
  });

  it.each(CASOS)("pendientes, ningún resultado cambia: %s, %i días, %s %s", (notif, dias, loc, sede, _con, sin) => {
    const r = calc(notif, dias, loc, sede);
    expect(iso(r.con.vence)).toBe(sin);
    expect(r.con).toEqual(calcularVencimiento(parseISO(notif)!, dias, "dias"));
    expect(r.aplicadas).toEqual([]);
  });

  it("descartadas: no se aplican ni se avisan", () => {
    setEstado(db, "scj-2026-1598", "descartado");
    expect(calc("2026-12-21", 3).posibles).toEqual([]);
    expect(vence("2026-12-21", 3)).toBe("2026-12-24");
  });
});

describe("avisos", () => {
  const ids = (r: ReturnType<typeof calc>) => r.posibles.map((d) => d.id);
  it("una pendiente que cambiaría la fecha se avisa; dos seguidas, juntas", () => {
    expect(ids(calc("2026-12-21", 3))).toEqual(["scj-2026-1598"]);
    expect(ids(calc("2026-09-07", 3, "Paysandú", PAYSANDU(1)))).toEqual(["scj-2026-1101", "scj-2026-1064"]);
    expect(ids(calc("2026-09-07", 3, "Montevideo"))).toEqual([]);
  });
  it("confirmada para una ciudad o sede sin elegir: no se aplica y se avisa", () => {
    confirmarTodas();
    expect(vence("2026-09-07", 3, "Paysandú")).toBe("2026-09-10");
    expect(ids(calc("2026-09-07", 3, "Paysandú"))).toHaveLength(2);
    expect(ids(calc("2026-10-20", 17))).toEqual(["scj-2026-1356"]);
    expect(ids(calc("2026-10-20", 17, "Canelones"))).toEqual([]);
  });
  it("fechas anteriores a 2026: no revisadas", () => {
    expect(calc("2025-12-22", 3).sinRevisar).toBe(true);
    expect(calc("2025-12-24", 3).sinRevisar).toBe(false); // empieza el 2/2/2026
    expect(calc("2026-03-02", 3).sinRevisar).toBe(false);
  });
});

describe("más de 15 días: el día declarado no suspende (CGP art. 94)", () => {
  const v = (dia: string) => calcularVencimiento(fecha(2026, 10, 20), 17, "dias", new Set([dia]));
  it("en medio del plazo no pesa; en el comienzo y en el vencimiento, sí", () => {
    expect(iso(v("2026-10-28").vence)).toBe("2026-11-06");
    expect(v("2026-10-28").declarados).toEqual([]);
    expect(iso(v("2026-10-21").inicio)).toBe("2026-10-22");
    expect(iso(v("2026-11-06").vence)).toBe("2026-11-09");
  });
  it("con 15 días o menos, sí", () => {
    expect(iso(calcularVencimiento(fecha(2026, 10, 20), 15, "dias", new Set(["2026-10-28"])).vence)).toBe("2026-11-12");
  });
});

describe("confirmar", () => {
  it("sin alcance definido no se puede, tampoco por la base", () => {
    expect(() => confirmar("dgsa-2026-10-22")).toThrow(/sin definir el alcance/);
    expect(() => db.update(nonworkingDays).set({ status: "confirmado" }).where(eq(nonworkingDays.id, "dgsa-2026-10-22")).run()).toThrow();
    expect(una("dgsa-2026-10-22").estado).toBe("pendiente");
  });
  it("lo nuevo entra pendiente; una confirmada no se edita sin volver a pendiente", () => {
    const id = saveDeclaracion(db, { ...datos(una("scj-2026-1598")), id: undefined, fechas: "31/12/2026" });
    expect(una(id).estado).toBe("pendiente");
    confirmar(id);
    expect(() => saveDeclaracion(db, datos(una(id)))).toThrow(/ya no está pendiente/);
    setEstado(db, id, "descartado"); // solo desde pendiente
    expect(una(id).estado).toBe("confirmado");
    setEstado(db, id, "pendiente");
    expect(una(id).estado).toBe("pendiente");
  });
  it("datos que faltan o no valen", () => {
    const d = datos(una("scj-2026-1356"));
    const guardar = (c: Partial<DatosDeclaracion>, ok = false) => () => saveDeclaracion(db, { ...d, ...c }, ok);
    expect(guardar({ fechas: "31/02/2026" })).toThrow(/no es una fecha válida/);
    expect(guardar({ fechas: " " })).toThrow(/al menos una fecha/);
    expect(guardar({ localidad: " " })).toThrow(/localidad/);
    expect(guardar({ alcance: "sedes" })).toThrow(/sede/);
    expect(guardar({ alcance: "toString" })).toThrow(/alcance/);
    expect(guardar({ enlace: "javascript:alert(1)" })).toThrow(/https/);
    expect(guardar({ enlace: "", nota: "" }, true)).toThrow(/enlace o una nota/);
  });
  it("lee fechas en cualquier orden y sin repetir", () => {
    expect(leerFechas("9/9/2026, 08/09/2026\n9/9/2026")).toEqual(["2026-09-08", "2026-09-09"]);
  });
});

it("localidades y sedes para elegir: sin repetir y en orden", () => {
  const ds = listDeclaraciones(db);
  expect(localidades(ds).filter((l) => l === "Paysandú")).toHaveLength(1);
  expect(sedesDe(ds, "Paysandú")).toHaveLength(6);
  expect(sedesDe(ds, "Montevideo")).toEqual([]);
});

describe("lo que no cambia", () => {
  it("TCA: no aplica días declarados, y lo advierte", () => {
    confirmarTodas();
    const tca = ACCIONES.find((a) => a.id === "tca")!;
    // el día 90 es el 24/12/2026, declarado inhábil para el Poder Judicial
    expect(vencimiento(tca, "2026-09-25").fecha!.toISOString().slice(0, 10)).toBe("2026-12-24");
    expect(tca.avisos!.join(" ")).toMatch(/no se aplican los días que la Suprema Corte declara inhábiles/i);
  });
  it("cómputo de pena y prescripción no usan el registro", () => {
    for (const f of ["src/lib/computoPena.ts", "src/lib/criteriosPena.ts", "src/lib/prescripcion.ts", "src/lib/fechas.ts", "src/app/calcular/computo-pena/page.tsx", "src/app/calcular/prescripcion/page.tsx"]) {
      expect(readFileSync(f, "utf8"), f).not.toMatch(/lib\/(inhabiles|declaraciones)/);
    }
  });
});
