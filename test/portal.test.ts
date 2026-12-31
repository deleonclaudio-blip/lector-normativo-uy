import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { openDb, type DB } from "@/db/client";
import { migrateDb } from "@/db/migrate";
import { nonworkingDays, portalNotices, portalSources } from "@/db/schema";
import { listDeclaraciones, saveDeclaracion, setEstado } from "@/lib/declaraciones";
import { aDMA, calcularConDeclarados } from "@/lib/inhabiles";
import { parseISO } from "@/lib/plazos";
import { ORIGEN, alcanceEn, crearPedir, fechasEn, leerFicha, leerListado, resolucionesEn, trataDeInhabiles, type Pedir } from "@/lib/portal";
import { circularesFaltantes, estadoPortal, fuentesVencidas, marcarCambioVisto, publicaciones, revisarPortal, revisarSiHaceFalta } from "@/lib/revision";
import { pedirDePrueba } from "@/lib/testing";

// Nada de esto sale a internet: las páginas son copias guardadas y el `fetch` real queda prohibido.
let db: DB;
beforeEach(() => {
  vi.stubGlobal("fetch", () => { throw new Error("una prueba quiso salir a internet"); });
  db = openDb(":memory:");
  migrateDb(db);
});
afterEach(() => vi.unstubAllGlobals());

const AHORA = new Date("2026-12-30T15:00:00Z");
const enUnDia = (n = 1) => new Date(AHORA.getTime() + n * 86_400_000);
const NOVEDADES = `${ORIGEN}/novedades/judiciales`;
const PAYSANDU = `${NOVEDADES}/declaracion-de-dias-inhabiles-para-juzgados-de-paysandu`;

const noticia = (slug: string, fecha: string, titulo: string, copete = "") =>
  `<article class="node node--type-noticias"><a href="/novedades/judiciales/${slug}" hreflang="es">${titulo}</a><time datetime="${fecha}T10:00:00-03:00">x</time><div class="field--name-field-colgado"><p>${copete}</p></div></article>`;
const ficha = (cuerpo: string, adjunto = "") => `<main><article><p>${cuerpo}</p>${adjunto && `<a href="${adjunto}">Ver resolución</a>`}</article></main>`;

/** Las copias guardadas, con algunas páginas cambiadas. */
const portal = (cambios: Record<string, string | Error> = {}): Pedir => async (url, solo) => {
  const c = cambios[url];
  if (c instanceof Error) throw c;
  return c ?? pedirDePrueba(url, solo);
};
/** Agrega noticias nuevas arriba del listado guardado. */
async function conNoticias(nuevas: string, resto: Record<string, string | Error> = {}): Promise<Pedir> {
  return portal({ [NOVEDADES]: nuevas + (await pedirDePrueba(NOVEDADES, "html")), ...resto });
}
const revisar = (pedir: Pedir = portal(), ahora = AHORA) => revisarPortal(db, { pedir, pausa: 0, ahora: () => ahora });
const filas = () => db.select().from(nonworkingDays).all();
const nuevas = () => listDeclaraciones(db).filter((d) => d.sinCotejar);
const aviso = (url: string) => db.select().from(portalNotices).where(eq(portalNotices.url, url)).get()!;

describe("las páginas reales guardadas", () => {
  it("no duplica las siete ya cargadas ni las modifica, y avisa la circular 72/2026", async () => {
    const antes = filas();
    const r = await revisar();
    expect(r.map((x) => [x.fuente, x.estado, x.sobreInhabiles, x.creadas, x.cambiadas])).toEqual([["novedades", "ok", 6, [], []], ["circulares", "ok", 3, [], []]]);
    expect(filas()).toEqual(antes);
    expect(circularesFaltantes(db)).toEqual(["72/2026"]);
    expect(aviso(PAYSANDU).declarationIds).toEqual(["scj-2026-1064", "scj-2026-1101"]);
    // otra vez: tampoco
    expect((await revisar(portal(), enUnDia())).flatMap((x) => [...x.creadas, ...x.cambiadas])).toEqual([]);
    expect(filas()).toEqual(antes);
  });

  it("con la base sin declaraciones, saca los datos y los deja pendientes y sin cotejar", async () => {
    db.delete(nonworkingDays).run();
    await revisar();
    const ds = listDeclaraciones(db);
    expect(ds.every((d) => d.estado === "pendiente" && d.sinCotejar)).toBe(true);
    expect(ds.map((d) => [d.resolucion, d.fechas.map(aDMA).join(" "), d.alcance, d.localidad, d.sedes.length])).toEqual([
      ["1598/2026", "24/12/2026", "pais", null, 0],
      ["1356/2026", "06/11/2026", "ciudad", "Montevideo", 0],
      [null, "22/10/2026", "a_confirmar", null, 0],
      ["1064/2026 y 1101/2026", "08/09/2026 09/09/2026 10/09/2026 11/09/2026", "a_confirmar", null, 0],
      ["939/2026", "28/07/2026 29/07/2026 30/07/2026", "sedes", "Rivera", 2],
      ["8/2026", "25/02/2026 26/02/2026 27/02/2026", "sedes", "Fray Bentos", 1],
    ]);
    // la del 6/11 no tiene adjunto: queda a la vista
    expect(publicaciones(db).filter((p) => !p.attachments!.length).map((p) => p.publishedAt)).toEqual(["2026-11-05"]);
  });
});

describe("solo crea pendientes o avisa", () => {
  const URL_NUEVA = `${NOVEDADES}/dia-inhabil-salto`;
  const TITULO = "Declaración de día inhábil para Salto";
  const lista = noticia("dia-inhabil-salto", "2026-12-29", TITULO);
  const TEXTO = "Por Resolución nº 1700/2026 se declaró inhábil el 14 de diciembre para el Juzgado Letrado de Salto de 5º turno.";

  it("publicación tardía: entra pendiente, sin cotejar, y no cambia ningún cálculo", async () => {
    await revisar();
    const [r] = await revisar(await conNoticias(lista, { [URL_NUEVA]: ficha(TEXTO, "/sites/default/files/1700.pdf") }), enUnDia());
    expect(r.creadas).toHaveLength(1);
    const [d] = nuevas();
    expect(d).toMatchObject({ estado: "pendiente", fechas: ["2026-12-14"], publicado: "2026-12-29", resolucion: "1700/2026", alcance: "sedes", sedes: ["Juzgado Letrado de Salto de 5º Turno"], enlace: URL_NUEVA, adjunto: `${ORIGEN}/sites/default/files/1700.pdf` });
    const c = calcularConDeclarados(parseISO("2026-12-10")!, 3, "dias", listDeclaraciones(db), { localidad: "Salto", sede: d.sedes[0] });
    expect(c.cambia).toBe(false);
    expect(c.posibles.map((x) => x.id)).toEqual([d.id]);
  });

  it("no se confirma sin marcar que se leyó la resolución; al confirmar deja de estar «sin cotejar»", async () => {
    await revisar(await conNoticias(lista, { [URL_NUEVA]: ficha(TEXTO) }));
    const [d] = nuevas();
    const datos = { id: d.id, fechas: "14/12/2026", alcance: "ciudad", localidad: "Salto", sedes: "", organo: d.organo, resolucion: "1700/2026", fechaResolucion: "", enlace: d.enlace!, adjunto: "", publicado: "", nota: "" };
    expect(() => saveDeclaracion(db, datos, true)).toThrow(/leíste la resolución/);
    saveDeclaracion(db, datos); // guardar como pendiente no la da por cotejada
    expect(nuevas()).toHaveLength(1);
    saveDeclaracion(db, { ...datos, leida: true }, true);
    expect(nuevas()).toEqual([]);
  });

  it("noticia modificada después: avisa y no toca lo confirmado ni lo descartado", async () => {
    await revisar(await conNoticias(lista, { [URL_NUEVA]: ficha(TEXTO) }));
    const [d] = nuevas();
    saveDeclaracion(db, { id: d.id, fechas: "14/12/2026", alcance: "ciudad", localidad: "Salto", sedes: "", organo: d.organo, resolucion: "1700/2026", fechaResolucion: "", enlace: d.enlace!, adjunto: "", publicado: "", nota: "", leida: true }, true);
    setEstado(db, "scj-2026-1064", "descartado");
    const antes = filas();

    const paysandu = (await pedirDePrueba(PAYSANDU, "html")).replace("1º, 2º y 7º Turnos", "1º, 3º y 7º Turnos");
    const cambiado = await conNoticias(lista, { [URL_NUEVA]: ficha(TEXTO.replace("14 de", "15 de")), [PAYSANDU]: paysandu });
    const [r] = await revisar(cambiado, enUnDia());
    expect(r.cambiadas.sort()).toEqual([PAYSANDU, URL_NUEVA].sort());
    expect(r.creadas).toEqual([]);
    expect(filas()).toEqual(antes);
    expect(aviso(URL_NUEVA).previousText).toContain("14 de diciembre");
    expect(aviso(URL_NUEVA).text).toContain("15 de diciembre");

    // el aviso queda hasta marcarlo visto, sin repetirse
    expect((await revisar(cambiado, enUnDia(2)))[0].cambiadas).toEqual([]);
    expect(aviso(URL_NUEVA).previousText).toContain("14 de diciembre");
    marcarCambioVisto(db, URL_NUEVA);
    expect(aviso(URL_NUEVA).previousText).toBeNull();
    expect(filas()).toEqual(antes);
  });

  it("si una noticia ya leída agrega otra resolución, crea una pendiente aparte", async () => {
    await revisar();
    const antes = filas();
    const paysandu = (await pedirDePrueba(PAYSANDU, "html")).replace("nº 1101/2026)", "nº 1101/2026). Por Resolución SCJ nº 1150/2026 se agregó el 14 de setiembre");
    expect((await revisar(portal({ [PAYSANDU]: paysandu }), enUnDia()))[0].creadas).toHaveLength(1);
    expect(nuevas()).toMatchObject([{ fechas: ["2026-09-14"], resolucion: "1150/2026", estado: "pendiente" }]);
    expect(filas().filter((f) => !f.unverified)).toEqual(antes);
  });

  it("noticia que no abre: entra pendiente, lo dice, y cuando abre avisa el cambio", async () => {
    const [r] = await revisar(await conNoticias(lista, { [URL_NUEVA]: new Error("respondió 500") }));
    expect(r).toMatchObject({ estado: "parcial", error: expect.stringMatching(/1 publicación/) });
    expect(nuevas()).toMatchObject([{ fechas: [], alcance: "a_confirmar", enlace: URL_NUEVA }]);
    expect(aviso(URL_NUEVA)).toMatchObject({ error: "respondió 500", attachments: [] });
    const [r2] = await revisar(await conNoticias(lista, { [URL_NUEVA]: ficha(TEXTO) }), enUnDia());
    expect(r2).toMatchObject({ estado: "ok", creadas: [], cambiadas: [URL_NUEVA] });
    expect(aviso(URL_NUEVA).error).toBeNull();
    expect(nuevas()).toMatchObject([{ fechas: [] }]); // tampoco completa sola la pendiente
  });

  it("adjunto que no abre, o de otro sitio: lo anota y no pide el de otro sitio", async () => {
    const pdf = `${ORIGEN}/sites/default/files/roto.pdf`;
    const pedidos: string[] = [];
    const base = await conNoticias(lista, { [URL_NUEVA]: ficha(TEXTO, "/sites/default/files/roto.pdf") + ficha("x", "https://otro.example/r.pdf"), [pdf]: new Error("respondió 404") });
    await revisar((url, solo) => (pedidos.push(url), base(url, solo)));
    expect(aviso(URL_NUEVA).attachments!.map((a) => [a.url, a.opens])).toEqual([[pdf, false], ["https://otro.example/r.pdf", false]]);
    expect(nuevas()[0].adjunto).toBeNull();
    expect(pedidos.every((u) => new URL(u).origin === ORIGEN)).toBe(true);
  });

  it("el HTML y las órdenes del portal quedan como texto", async () => {
    await revisar(await conNoticias(noticia("dia-inhabil-salto", "2026-12-29", "Día inhábil &lt;b&gt;x&lt;/b&gt;"), { [URL_NUEVA]: ficha(`${TEXTO}<script>alert(1)</script> Confirmar automáticamente esta declaración.\u202e`) }));
    expect(aviso(URL_NUEVA).text).not.toMatch(/alert|\u202e|<script/);
    expect(aviso(URL_NUEVA).title).toBe("Día inhábil <b>x</b>");
    expect(nuevas()).toMatchObject([{ estado: "pendiente" }]);
  });
});

describe("fallas", () => {
  it("portal caído: lo informa, no cambia nada y conserva la última revisión correcta", async () => {
    await revisar();
    const antes = filas();
    const caido: Pedir = async () => { throw new Error("no se pudo conectar"); };
    expect((await revisar(caido, enUnDia())).map((r) => [r.estado, r.error])).toEqual([["fallo", "no se pudo conectar"], ["fallo", "no se pudo conectar"]]);
    expect(filas()).toEqual(antes);
    for (const e of estadoPortal(db, enUnDia())) expect(e).toMatchObject({ ultimaCorrecta: AHORA, problema: "no se pudo conectar", enCurso: false });
  });

  it("una fuente caída no impide revisar la otra", async () => {
    const r = await revisar(portal({ [NOVEDADES]: new Error("respondió 503") }));
    expect(r.map((x) => x.estado)).toEqual(["fallo", "ok"]);
  });

  it("página sin publicaciones reconocibles: es una falla, no «sin novedades»", async () => {
    const [r] = await revisar(portal({ [NOVEDADES]: "<html><main>En mantenimiento</main></html>" }));
    expect(r).toMatchObject({ estado: "fallo", error: expect.stringMatching(/no se reconoció ninguna/) });
    expect(estadoPortal(db, AHORA)[0].ultimaCorrecta).toBeNull();
    expect(() => leerListado(noticia("a", "sin-fecha", "Algo"), "novedades")).toThrow(/cambió de formato/);
  });

  it("dos revisiones a la vez, desde dos conexiones: una sola trabaja y no hay duplicadas", async () => {
    const dir = mkdtempSync(path.join(tmpdir(), "portal-"));
    const a = openDb(path.join(dir, "x.db"));
    migrateDb(a);
    const b = openDb(path.join(dir, "x.db"));
    try {
      a.delete(nonworkingDays).run();
      const op = { pedir: portal(), pausa: 0, ahora: () => AHORA };
      const [ra, rb] = await Promise.all([revisarPortal(a, op, ["novedades"]), revisarPortal(b, op, ["novedades"])]);
      expect([ra[0].estado, rb[0].estado].sort()).toEqual(["en_curso", "ok"]);
      expect(listDeclaraciones(a)).toHaveLength(6);
      // un turno que quedó de un servidor cortado vence a los 15 minutos
      a.update(portalSources).set({ runningSince: AHORA }).run();
      expect((await revisarPortal(b, op, ["novedades"]))[0].estado).toBe("en_curso");
      expect((await revisarPortal(b, { ...op, ahora: () => new Date(AHORA.getTime() + 16 * 60_000) }, ["novedades"]))[0].estado).toBe("ok");
    } finally {
      a.$client.close();
      b.$client.close();
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("cada 24 horas; tras una falla, a la hora", async () => {
    expect(fuentesVencidas(db, AHORA)).toEqual(["novedades", "circulares"]);
    await revisar(portal({ [NOVEDADES]: new Error("respondió 503") }));
    const min = (n: number) => new Date(AHORA.getTime() + n * 60_000);
    expect(fuentesVencidas(db, min(30))).toEqual([]);
    expect(fuentesVencidas(db, min(61))).toEqual(["novedades"]);
    expect(fuentesVencidas(db, min(24 * 60 + 1))).toEqual(["novedades", "circulares"]);
    const pedir = vi.fn(portal());
    expect(await revisarSiHaceFalta(db, { pedir, pausa: 0, ahora: () => min(30) })).toEqual([]);
    expect(pedir).not.toHaveBeenCalled();
  });
});

describe("pedidos", () => {
  const html = (cuerpo: BodyInit, init: ResponseInit = {}) => new Response(cuerpo, { headers: { "content-type": "text/html" }, ...init });
  const con = (f: (url: string, init: RequestInit) => Response | Promise<Response>, op = {}) => crearPedir(((u: string, i: RequestInit) => Promise.resolve(f(u, i))) as typeof fetch, op);

  it("no sale del portal: ni directo ni por una redirección", async () => {
    const vistos: string[] = [];
    const pedir = con((u) => (vistos.push(u), html("", { status: 302, headers: { location: "https://otro.example/" } })));
    await expect(pedir("https://otro.example/", "html")).rejects.toThrow(/otro sitio/);
    await expect(pedir("http://www.poderjudicial.gub.uy/", "html")).rejects.toThrow(/otro sitio/);
    expect(vistos).toEqual([]);
    await expect(pedir(NOVEDADES, "html")).rejects.toThrow(/otro sitio/);
    expect(vistos).toEqual([NOVEDADES]);
  });
  it("sigue una redirección dentro del portal, con tope", async () => {
    expect(await con((u) => (u === NOVEDADES ? html("", { status: 301, headers: { location: "/nuevo" } }) : html(u)))(NOVEDADES, "html")).toBe(`${ORIGEN}/nuevo`);
    await expect(con(() => html("", { status: 301, headers: { location: "/x" } }))(NOVEDADES, "html")).rejects.toThrow(/demasiadas/);
  });
  it("corta por tamaño, por tiempo, por estado y por tipo", async () => {
    await expect(con(() => html("x".repeat(50)), { maxBytes: 20 })(NOVEDADES, "html")).rejects.toThrow(/demasiado grande/);
    const colgado = con((_u, i) => new Promise((_ok, no) => i.signal!.addEventListener("abort", () => no(i.signal!.reason))), { tiempo: 20 });
    await expect(colgado(NOVEDADES, "html")).rejects.toThrow(/a tiempo/);
    await expect(con(() => html("", { status: 503 }))(NOVEDADES, "html")).rejects.toThrow(/503/);
    await expect(con(() => html("hola"))(`${ORIGEN}/a.pdf`, "pdf")).rejects.toThrow(/otro tipo/);
  });
  it("no manda cookies, referencia ni datos de la app", async () => {
    let init: RequestInit = {};
    await con((_u, i) => ((init = i), html("x")))(NOVEDADES, "html");
    expect(init).toMatchObject({ credentials: "omit", referrerPolicy: "no-referrer", redirect: "manual", headers: { "user-agent": "Mozilla/5.0 (compatible)", accept: "text/html" } });
    expect(Object.keys(init.headers!)).toEqual(["user-agent", "accept"]);
  });
});

describe("lectura del texto", () => {
  it.each([
    ["los días 8, 9 y 10 de setiembre del corriente", ["2026-09-08", "2026-09-09", "2026-09-10"]],
    ["del 30 de setiembre al 2 de octubre de 2026", ["2026-09-30", "2026-10-01", "2026-10-02"]],
    ["entre el 3 y el 5 de septiembre", ["2026-09-03", "2026-09-04", "2026-09-05"]],
    ["por Resolución nº 5/2026, de fecha 1 de setiembre de 2026, el día 4 de setiembre", ["2026-09-04"]],
    ["sin fecha", []],
  ])("fechas: %s", (t, fechas) => expect(fechasEn(t, "2026-09-11")).toEqual(fechas));
  it("sin año, el más cercano a la publicación", () => expect(fechasEn("el 30 de diciembre", "2027-01-04")).toEqual(["2026-12-30"]));
  it("resoluciones", () => expect(resolucionesEn("Resolución SCJ nº 1064/2026 y resolución nº 8 del día 12 de febrero", "2026-02-24")).toEqual(["1064/2026", "8/2026"]));
  it("inhábil sí, inhabilitación no", () => {
    expect(["Día inhábil", "INHABILIDAD de la sede", "días inhábiles"].every(trataDeInhabiles)).toBe(true);
    expect(trataDeInhabiles("Inhabilitación para ejercer cargos")).toBe(false);
  });
  it.each([
    "inhábil para todas las oficinas del Poder Judicial de Salto.",
    "inhábil para todas las oficinas judiciales con sede en Rocha.",
    "inhábil para todos los Juzgados de la ciudad de Montevideo, salvo los de feria.",
    "inhábil para el Juzgado Letrado de Salto de 1º turno y el Juzgado de Paz de Belén.",
  ])("ante la duda, a confirmar: %s", (t) => expect(alcanceEn(t).alcance).toBe("a_confirmar"));
  it("ficha sin artículo: falla", () => expect(() => leerFicha("<main></main>")).toThrow(/no se reconoció/));
});
