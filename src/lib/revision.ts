/**
 * Revisión del portal: anota lo publicado, crea declaraciones pendientes y avisa si una publicación cambió.
 * Nunca confirma, descarta ni modifica una declaración que ya existe.
 */
import { and, eq, gte, isNotNull, isNull, lt, or } from "drizzle-orm";
import type { DB } from "@/db/client";
import { nonworkingDays, portalNotices, portalSources } from "@/db/schema";
import { DESDE, REVISADO_A_MANO, aDMA, numerosDeResolucion } from "@/lib/inhabiles";
import { FUENTES, alcanceEn, crearPedir, delPortal, fechasEn, leerFicha, leerListado, numeroDeCircular, organoEn, ORIGEN, resolucionesEn, trataDeInhabiles, type Fuente, type Item, type Pedir } from "@/lib/portal";

const HORA = 3_600_000;
const DIA = 24 * HORA;
/** Un turno tomado hace más de esto quedó de un servidor que se cortó. */
const TURNO_VENCIDO = 15 * 60_000;
const DURACION_MAXIMA = 10 * 60_000;
/** Se vuelve a leer lo ya publicado, por si cambió o apareció tarde: las fichas (unas diez por año) y el tramo reciente del listado. */
const RELEER_FICHAS = 365 * DIA;
const RELEER_LISTADO = 30 * DIA;
const MAX_PAGINAS = 25;

export const LISTAS = Object.keys(FUENTES) as Fuente[];
const fechaCivil = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Montevideo" }).format(d);

export interface ResultadoRevision {
  fuente: Fuente;
  /** «parcial»: se leyó el listado, pero alguna publicación no abrió */
  estado: "ok" | "parcial" | "fallo" | "en_curso";
  error?: string;
  leidas: number;
  sobreInhabiles: number;
  creadas: string[];
  cambiadas: string[];
}

export interface Opciones {
  pedir?: Pedir;
  ahora?: () => Date;
  /** pausa entre pedidos, para no cargar el portal */
  pausa?: number;
}

const mensaje = (e: unknown) => (e instanceof Error ? e.message : "error desconocido");

/** Toma el turno de una fuente; null si otra revisión lo tiene. Un solo UPDATE: no pueden tomarlo dos. */
function tomarTurno(db: DB, fuente: Fuente, ahora: Date): Date | null {
  db.insert(portalSources).values({ source: fuente }).onConflictDoNothing().run();
  const { changes } = db
    .update(portalSources)
    .set({ runningSince: ahora, lastTryAt: ahora })
    .where(and(eq(portalSources.source, fuente), or(isNull(portalSources.runningSince), lt(portalSources.runningSince, new Date(ahora.getTime() - TURNO_VENCIDO)))))
    .run();
  return changes ? ahora : null;
}

export async function revisarFuente(db: DB, fuente: Fuente, { pedir = crearPedir(), ahora = () => new Date(), pausa = 700 }: Opciones = {}): Promise<ResultadoRevision> {
  const r: ResultadoRevision = { fuente, estado: "ok", leidas: 0, sobreInhabiles: 0, creadas: [], cambiadas: [] };
  const turno = tomarTurno(db, fuente, ahora());
  if (!turno) return { ...r, estado: "en_curso" };
  const mia = and(eq(portalSources.source, fuente), eq(portalSources.runningSince, turno));
  let primero = true;
  const pedirConPausa: Pedir = async (url, solo) => {
    if (!primero && pausa) await new Promise((ok) => setTimeout(ok, pausa));
    primero = false;
    if (ahora().getTime() - turno.getTime() > DURACION_MAXIMA) throw new Error("la revisión tardó demasiado");
    return pedir(url, solo);
  };
  try {
    const previa = db.select().from(portalSources).where(eq(portalSources.source, fuente)).get()?.lastOkAt;
    const desde = previa ? [DESDE, fechaCivil(new Date(previa.getTime() - RELEER_LISTADO))].sort()[1] : DESDE;
    const items = await listar(fuente, desde, pedirConPausa);
    const conocidas = new Map(db.select().from(portalNotices).where(eq(portalNotices.source, fuente)).all().map((n) => [n.url, n]));
    const limite = fechaCivil(new Date(turno.getTime() - RELEER_FICHAS));
    // las recientes que ya no entran en el tramo leído del listado se vuelven a abrir igual
    const vistas = new Set(items.map((i) => i.url));
    const otras = [...conocidas.values()].filter((n) => n.relevant && !vistas.has(n.url) && (n.publishedAt >= limite || n.error)).map((n) => ({ url: n.url, titulo: n.title, publicado: n.publishedAt, resumen: "" }));
    const abrir = [...items, ...otras].filter((i) => {
      const n = conocidas.get(i.url);
      return n?.relevant ? n.publishedAt >= limite || Boolean(n.error) : trataDeInhabiles(`${i.titulo} ${i.resumen}`);
    });
    const leidas: Leida[] = [];
    for (const i of abrir) leidas.push(await abrirFicha(i, pedirConPausa));

    const fallidas = leidas.filter((l) => l.error).length;
    const aviso = fallidas ? `${fallidas === 1 ? "1 publicación" : `${fallidas} publicaciones`} sobre días inhábiles sin abrir` : null;
    db.transaction((tx) => {
      // si el turno venció y lo tomó otra revisión, esta no escribe nada
      if (!tx.select().from(portalSources).where(mia).get()) throw new Error("la revisión perdió el turno");
      for (const i of items) {
        const relevant = trataDeInhabiles(`${i.titulo} ${i.resumen}`);
        // la que ya se conocía conserva lo anotado
        tx.insert(portalNotices).values({ url: i.url, source: fuente, title: i.titulo, publishedAt: i.publicado, relevant }).onConflictDoNothing().run();
      }
      for (const l of leidas) anotar(tx as unknown as DB, l, turno, r);
      tx.update(portalSources)
        .set({ lastOkAt: turno, error: aviso }) // las que no abrieron quedan señaladas y se vuelven a intentar
        .where(mia)
        .run();
    }, { behavior: "immediate" });
    r.leidas = items.length;
    r.sobreInhabiles = leidas.length;
    if (aviso) Object.assign(r, { estado: "parcial", error: aviso });
  } catch (e) {
    Object.assign(r, { estado: "fallo", error: mensaje(e), creadas: [], cambiadas: [] });
    db.update(portalSources).set({ error: r.error }).where(mia).run();
  } finally {
    db.update(portalSources).set({ runningSince: null }).where(mia).run();
  }
  return r;
}

/** Páginas del listado, de lo más nuevo hacia atrás, hasta pasar `desde`. */
async function listar(fuente: Fuente, desde: string, pedir: Pedir): Promise<Item[]> {
  const todos = new Map<string, Item>();
  for (let p = 0; p < MAX_PAGINAS; p++) {
    const items = leerListado(await pedir(`${ORIGEN}${FUENTES[fuente].ruta}${p ? `?page=${p}` : ""}`, "html"), fuente);
    for (const i of items) if (i.publicado >= desde && !todos.has(i.url)) todos.set(i.url, i);
    if (items.at(-1)!.publicado < desde) return [...todos.values()];
  }
  throw new Error("no se llegó al final de lo que había que revisar");
}

interface Leida extends Item {
  texto: string;
  adjuntos: Array<{ text: string; url: string; opens: boolean }>;
  error: string | null;
}

async function abrirFicha(i: Item, pedir: Pedir): Promise<Leida> {
  try {
    const ficha = leerFicha(await pedir(i.url, "html"));
    const adjuntos: Leida["adjuntos"] = [];
    for (const a of ficha.adjuntos) {
      let opens = false;
      if (delPortal(a.url)) {
        try {
          opens = (await pedir(a.url, "pdf")).startsWith("%PDF-");
        } catch {
          // queda anotado como que no abre
        }
      }
      adjuntos.push({ ...a, opens });
    }
    return { ...i, texto: ficha.texto, adjuntos, error: null };
  } catch (e) {
    return { ...i, texto: ["(No se pudo abrir: solo se leyó el listado.)", i.titulo, i.resumen].filter(Boolean).join("\n"), adjuntos: [], error: mensaje(e) };
  }
}

const huella = (texto: string, adjuntos: Array<{ url: string }>) => [texto, ...adjuntos.map((a) => `Adjunto: ${a.url}`)].join("\n");

/** Guarda lo leído, avisa si cambió y crea una pendiente si nombra una declaración que no está cargada. */
function anotar(db: DB, l: Leida, ahora: Date, r: ResultadoRevision) {
  const antes = db.select().from(portalNotices).where(eq(portalNotices.url, l.url)).get()!;
  if (antes.text !== null && l.error) {
    // no pisar con un error lo que ya se había leído
    db.update(portalNotices).set({ error: l.error }).where(eq(portalNotices.url, l.url)).run();
    return;
  }
  const todo = [l.titulo, l.resumen, l.texto].join("\n");
  const textoNuevo = huella(l.texto, l.adjuntos);
  const cambio = antes.text !== null && antes.text !== textoNuevo;
  const fechas = fechasEn(todo, l.publicado);
  const resoluciones = resolucionesEn(todo, l.publicado);

  const declaraciones = db.select().from(nonworkingDays).all();
  const propias = new Set(antes.declarationIds ?? []);
  for (const d of declaraciones) if (d.sourceUrl === l.url || numerosDeResolucion(d.resolution).some((n) => resoluciones.includes(n))) propias.add(d.id);
  const cargadas = declaraciones.filter((d) => propias.has(d.id));
  const faltan = resoluciones.filter((n) => !cargadas.some((d) => numerosDeResolucion(d.resolution).includes(n)));

  // sin número de resolución solo es nueva si no hay ninguna vinculada; si la publicación nombra otra resolución, también
  if (!cargadas.length || ((antes.text === null || cambio) && faltan.length && cargadas.some((d) => d.resolution))) {
    const yaCargadas = new Set(cargadas.flatMap((d) => d.dates));
    const { alcance, localidad, sedes } = alcanceEn(l.error ? "" : todo);
    const { id } = db
      .insert(nonworkingDays)
      .values({
        dates: fechas.filter((f) => !yaCargadas.has(f)),
        scope: alcance,
        city: localidad,
        offices: alcance === "sedes" ? sedes : null,
        issuer: organoEn(todo),
        resolution: faltan.join(" y ") || null,
        sourceUrl: l.url,
        attachmentUrl: l.adjuntos.find((a) => a.opens)?.url ?? null,
        publishedAt: l.publicado,
        status: "pendiente",
        unverified: true,
      })
      .returning({ id: nonworkingDays.id })
      .get();
    propias.add(id);
    r.creadas.push(id);
  }
  if (cambio) r.cambiadas.push(l.url);
  db.update(portalNotices)
    .set({
      title: l.titulo,
      relevant: true,
      text: textoNuevo,
      dates: fechas,
      attachments: l.adjuntos,
      error: l.error,
      declarationIds: [...propias],
      // varios cambios sin ver: se compara con lo último que el usuario vio
      ...(cambio && { previousText: antes.previousText ?? antes.text, changedAt: ahora }),
    })
    .where(eq(portalNotices.url, l.url))
    .run();
}

/** Las dos fuentes, una tras otra: si una falla, la otra se revisa igual. */
export async function revisarPortal(db: DB, op: Opciones = {}, fuentes = LISTAS): Promise<ResultadoRevision[]> {
  const out: ResultadoRevision[] = [];
  for (const f of fuentes) out.push(await revisarFuente(db, f, op));
  return out;
}

/** Fuentes con más de 24 horas sin una revisión correcta; tras una falla se reintenta cada hora. */
export function fuentesVencidas(db: DB, ahora = new Date()): Fuente[] {
  const filas = new Map(db.select().from(portalSources).all().map((s) => [s.source, s]));
  const hace = (d: Date | null | undefined) => (d ? ahora.getTime() - d.getTime() : Infinity);
  return LISTAS.filter((f) => hace(filas.get(f)?.lastOkAt) > DIA && hace(filas.get(f)?.lastTryAt) > HORA);
}

/** Para el arranque y la calculadora: no hace nada si ya se revisó en las últimas 24 horas. En las pruebas, nunca. */
export async function revisarSiHaceFalta(db: DB, op: Opciones = {}): Promise<ResultadoRevision[]> {
  if (process.env.E2E === "1" && !op.pedir) return [];
  return revisarPortal(db, op, fuentesVencidas(db, op.ahora?.()));
}

export function marcarCambioVisto(db: DB, url: string) {
  db.update(portalNotices).set({ previousText: null, changedAt: null }).where(eq(portalNotices.url, url)).run();
}

// ── Para mostrar ───────────────────────────────────────────────────────────

export interface EstadoFuente {
  fuente: Fuente;
  nombre: string;
  enlace: string;
  ultimaCorrecta: Date | null;
  enCurso: boolean;
  /** qué falló, o que hace más de 48 horas que no se revisa */
  problema: string | null;
}

export function estadoPortal(db: DB, ahora = new Date()): EstadoFuente[] {
  const filas = new Map(db.select().from(portalSources).all().map((s) => [s.source, s]));
  return LISTAS.map((fuente): EstadoFuente => {
    const s = filas.get(fuente);
    const vieja = s?.lastOkAt && ahora.getTime() - s.lastOkAt.getTime() > 2 * DIA ? "hace más de dos días que no se revisa" : null;
    return { fuente, nombre: FUENTES[fuente].nombre, enlace: ORIGEN + FUENTES[fuente].ruta, ultimaCorrecta: s?.lastOkAt ?? null, enCurso: Boolean(s?.runningSince && ahora.getTime() - s.runningSince.getTime() < TURNO_VENCIDO), problema: s?.error ?? vieja };
  });
}

/** «Noticias judiciales: revisadas el 30/12/2026 12:40» */
export function revisadoTexto(e: EstadoFuente): string {
  if (!e.ultimaCorrecta) return `${e.nombre}: revisadas a mano hasta el ${aDMA(REVISADO_A_MANO)}`;
  const f = new Intl.DateTimeFormat("es-UY", { timeZone: "America/Montevideo", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit", hour12: false }).format(e.ultimaCorrecta);
  return `${e.nombre}: última revisión, ${f.replace(",", "")}`;
}

/** Números que faltan en la serie de circulares de cada año: no aparecen en el listado y no se pudieron revisar. */
export function circularesFaltantes(db: DB): string[] {
  const porAnio = new Map<number, Set<number>>();
  for (const { title } of db.select({ title: portalNotices.title }).from(portalNotices).where(eq(portalNotices.source, "circulares")).all()) {
    const n = numeroDeCircular(title);
    if (!n || n.anio < Number(DESDE.slice(0, 4))) continue;
    porAnio.set(n.anio, (porAnio.get(n.anio) ?? new Set()).add(n.numero));
  }
  return [...porAnio].sort(([a], [b]) => a - b).flatMap(([anio, ns]) => Array.from({ length: Math.max(...ns) }, (_, i) => i + 1).filter((n) => !ns.has(n)).map((n) => `${n}/${anio}`));
}

export type Publicacion = typeof portalNotices.$inferSelect;

/** Publicaciones sobre días inhábiles, la más nueva primero. */
export function publicaciones(db: DB): Publicacion[] {
  return db
    .select()
    .from(portalNotices)
    .where(and(eq(portalNotices.relevant, true), gte(portalNotices.publishedAt, DESDE), isNotNull(portalNotices.text)))
    .all()
    .sort((a, b) => b.publishedAt.localeCompare(a.publishedAt));
}
