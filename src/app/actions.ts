"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { and, eq, inArray } from "drizzle-orm";
import { documents, sections } from "@/db/schema";
import { createLink, deleteLink, isManualRelation } from "@/lib/links";
import { clearPreviousInstance, setPreviousInstance } from "@/lib/history";
import { dismissCitation, parseTargetKey, restoreCitation } from "@/lib/citations";
import { deleteJudgment, getJudgment, saveJudgment, suggestJudgments, type JudgmentSuggestion } from "@/lib/judgments";
import { importJudgmentFromUrl, judgmentFromPdf, type ImportResult } from "@/lib/judgmentImport";
import { parseDirectRef, resolveDirectRef } from "@/lib/search";
import { getDb } from "@/db/client";
import { requireSession } from "@/lib/session";
import { citeOptions, type CiteOption } from "@/lib/cite";
import { takeImportSlot } from "@/lib/rateLimit";
import { saveDeclaracion, setEstado } from "@/lib/declaraciones";
import { e2eEnabled, pedirDePrueba } from "@/lib/testing";
import { marcarCambioVisto, revisarPortal, type ResultadoRevision } from "@/lib/revision";
import { FUENTES } from "@/lib/portal";
import { deleteNote, isNoteKind, saveNote, toggleFavorite } from "@/lib/annotations";
import { applyDateFixes, findDateMismatches, undoDateFixes } from "@/lib/dateFixes";
import { startBjnBackfill } from "@/lib/bjnBackfill";
import { startBjnNew } from "@/lib/bjnNew";
import { applyCourtMerge, undoCourtMerge } from "@/lib/courtMerge";
import { startImpoRevision } from "@/lib/impoRevision";

export interface ActionState {
  ok: boolean;
  error?: string;
}

function str(form: FormData, key: string): string {
  const v = form.get(key);
  return typeof v === "string" ? v : "";
}

export async function saveNoteAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  await requireSession();
  const kind = str(form, "kind");
  const documentId = str(form, "documentId");
  if (!documentId || !isNoteKind(kind)) return { ok: false, error: "Faltan datos de la nota." };
  try {
    saveNote(getDb(), {
      id: str(form, "id") || undefined,
      documentId,
      sectionId: str(form, "sectionId") || null,
      kind,
      body: str(form, "body"),
    });
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "No se pudo guardar la nota." };
  }
  revalidatePath(`/doc/${documentId}`);
  revalidatePath("/notas");
  return { ok: true };
}

export async function deleteNoteAction(form: FormData): Promise<void> {
  await requireSession();
  const id = str(form, "id");
  if (!id) return;
  deleteNote(getDb(), id);
  revalidatePath(`/doc/${str(form, "documentId")}`);
  revalidatePath("/notas");
}

export async function toggleFavoriteAction(form: FormData): Promise<void> {
  await requireSession();
  const documentId = str(form, "documentId");
  if (!documentId) return;
  toggleFavorite(getDb(), documentId, str(form, "sectionId") || null);
  revalidatePath(`/doc/${documentId}`);
  revalidatePath("/favoritos");
}

/** Variantes de cita de una norma, una sentencia o un artículo: se piden al abrir «citar». Solo lectura. */
export async function citeOptionsAction(documentId: string, sectionId: string | null): Promise<CiteOption[]> {
  await requireSession();
  if (typeof documentId !== "string") return [];
  const db = getDb();
  const doc = db.select().from(documents).where(eq(documents.id, documentId)).get();
  if (!doc) return [];
  const section =
    typeof sectionId === "string" && sectionId
      ? (db.select().from(sections).where(and(eq(sections.id, sectionId), eq(sections.documentId, documentId))).get() ?? null)
      : null;
  return citeOptions(doc, section, doc.kind === "sentencia" ? getJudgment(db, documentId) : null);
}

/** De estos ids, los que siguen cargados (para «seguir leyendo»: no mandar la lista entera al inicio). */
export async function existingDocumentsAction(ids: string[]): Promise<string[]> {
  await requireSession();
  if (!Array.isArray(ids)) return [];
  const list = ids.filter((x): x is string => typeof x === "string").slice(0, 50);
  if (!list.length) return [];
  return getDb().select({ id: documents.id }).from(documents).where(inArray(documents.id, list)).all().map((r) => r.id);
}

// ---------- vínculos ----------

/** Sugerencias de sentencias mientras se escribe (vínculos, instancia anterior). Solo lectura. */
export async function suggestJudgmentsAction(q: string, opts: { exclude?: string; until?: string | null } = {}): Promise<JudgmentSuggestion[]> {
  await requireSession();
  if (typeof q !== "string") return [];
  return suggestJudgments(getDb(), q, {
    exclude: typeof opts?.exclude === "string" ? opts.exclude : undefined,
    until: typeof opts?.until === "string" ? opts.until : null,
    limit: 20,
  });
}


/** Destino escrito a mano: "cp 310", "ley 19.293 art. 5", "ley 19.293" o "Sentencia: <título>". */
function resolveTarget(raw: string): { documentId: string; sectionId: string | null } | null {
  const db = getDb();
  const text = raw.trim();
  const sentencia = text.match(/^sentencia:\s*(.+)$/i);
  if (sentencia) {
    const d = db
      .select({ id: documents.id })
      .from(documents)
      .where(and(eq(documents.kind, "sentencia"), eq(documents.title, sentencia[1].trim())))
      .get();
    // una sentencia se vincula entera: tiene un solo bloque de texto
    return d ? { documentId: d.id, sectionId: null } : null;
  }
  const ref = parseDirectRef(text);
  if (!ref) return null;
  const r = resolveDirectRef(db, ref);
  if (!r) return null;
  const sectionId = r.sectionKey
    ? (db.select({ id: sections.id }).from(sections).where(and(eq(sections.documentId, r.documentId), eq(sections.key, r.sectionKey))).get()?.id ?? null)
    : null;
  return { documentId: r.documentId, sectionId };
}

export async function createLinkAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  await requireSession();
  const fromDocumentId = str(form, "documentId");
  const relation = str(form, "relation");
  if (!fromDocumentId || !isManualRelation(relation)) return { ok: false, error: "Faltan datos del vínculo." };
  const target = resolveTarget(str(form, "target"));
  if (!target) {
    return {
      ok: false,
      error: "No encontré ese destino entre lo cargado. Escribí, por ejemplo, «cp 310», «ley 19.293 art. 5» o elegí una sentencia de la lista.",
    };
  }
  try {
    createLink(getDb(), {
      fromDocumentId,
      fromSectionId: str(form, "sectionId") || null,
      toDocumentId: target.documentId,
      toSectionId: target.sectionId,
      relation,
      comment: str(form, "comment"),
    });
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "No se pudo crear el vínculo." };
  }
  revalidatePath(`/doc/${fromDocumentId}`);
  revalidatePath(`/doc/${target.documentId}`);
  return { ok: true };
}

export async function deleteLinkAction(form: FormData): Promise<void> {
  await requireSession();
  deleteLink(getDb(), str(form, "id"));
  revalidatePath(`/doc/${str(form, "documentId")}`);
  const other = str(form, "otherDocumentId");
  if (other) revalidatePath(`/doc/${other}`);
}

// ---------- citas detectadas ----------

/** Confirma una o varias citas propuestas: crea vínculos "cita" con origen "detectado". */
export async function confirmCitationsAction(form: FormData): Promise<void> {
  await requireSession();
  const db = getDb();
  const documentId = str(form, "documentId");
  if (!documentId) return;
  const touched = new Set<string>();
  for (const key of form.getAll("key")) {
    if (typeof key !== "string") continue;
    const target = parseTargetKey(db, key);
    if (!target) continue;
    try {
      createLink(db, { fromDocumentId: documentId, fromSectionId: null, toDocumentId: target.documentId, toSectionId: target.sectionId, relation: "cita", origin: "detectado" });
      restoreCitation(db, documentId, key);
      touched.add(target.documentId);
    } catch {
      // ya vinculada: no es un error para quien confirma
    }
  }
  revalidatePath(`/doc/${documentId}`);
  for (const id of touched) revalidatePath(`/doc/${id}`);
}

export async function dismissCitationAction(form: FormData): Promise<void> {
  await requireSession();
  const documentId = str(form, "documentId");
  const key = str(form, "key");
  if (!documentId || !key) return;
  dismissCitation(getDb(), documentId, key);
  revalidatePath(`/doc/${documentId}`);
}

export async function restoreCitationAction(form: FormData): Promise<void> {
  await requireSession();
  const documentId = str(form, "documentId");
  const key = str(form, "key");
  if (!documentId || !key) return;
  restoreCitation(getDb(), documentId, key);
  revalidatePath(`/doc/${documentId}`);
}

// ---------- historia jurisprudencial ----------

/** "revisa" pasa a tener a "revisada" como instancia anterior. */
export async function setPreviousInstanceAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  await requireSession();
  const revisa = str(form, "revisa");
  const revisada = str(form, "revisada");
  if (!revisa || !revisada) return { ok: false, error: "Elegí la sentencia que esta revisa." };
  try {
    setPreviousInstance(getDb(), revisa, revisada);
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "No se pudo vincular la instancia." };
  }
  // la cadena se ve desde todas sus sentencias
  revalidatePath("/doc/[id]", "page");
  return { ok: true };
}

export async function clearPreviousInstanceAction(form: FormData): Promise<void> {
  await requireSession();
  const documentId = str(form, "documentId");
  if (!documentId) return;
  clearPreviousInstance(getDb(), documentId);
  revalidatePath("/doc/[id]", "page");
}

// ---------- sentencias ----------

export async function saveJudgmentAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  await requireSession();
  let id: string;
  try {
    id = saveJudgment(getDb(), {
      documentId: str(form, "documentId") || undefined,
      court: str(form, "court"),
      judgmentNumber: str(form, "judgmentNumber"),
      decidedAt: str(form, "decidedAt"),
      matter: str(form, "matter"),
      iue: str(form, "iue"),
      judges: str(form, "judges"),
      cpp: str(form, "cpp"),
      judgmentType: str(form, "judgmentType"),
      judgmentTypeAuto: str(form, "judgmentTypeAuto") === "1",
      summary: str(form, "summary"),
      sourceUrl: str(form, "sourceUrl"),
      text: str(form, "text"),
    });
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "No se pudo guardar la sentencia." };
  }
  revalidatePath("/sentencias");
  revalidatePath(`/doc/${id}`);
  redirect(`/doc/${id}`);
}

// Fly pone la IP real en Fly-Client-IP; X-Forwarded-For lo puede falsear el propio visitante.
async function importLimitError() {
  const h = await headers();
  return takeImportSlot(h.get("fly-client-ip") ?? "local");
}

/** Trae datos de una sentencia desde un enlace del Poder Judicial. No guarda nada. */
export async function importJudgmentAction(url: string): Promise<ImportResult> {
  await requireSession();
  const limited = await importLimitError();
  if (limited) return { ok: false, error: limited };
  return importJudgmentFromUrl(url);
}

/** Lee un PDF subido por el usuario. No guarda nada. */
export async function importJudgmentPdfAction(form: FormData): Promise<ImportResult> {
  await requireSession();
  const limited = await importLimitError();
  if (limited) return { ok: false, error: limited };
  const file = form.get("pdf");
  if (!(file instanceof File) || !file.size) return { ok: false, error: "Elegí un archivo PDF." };
  if (file.size > 15 * 1024 * 1024) return { ok: false, error: "El PDF es demasiado grande (más de 15 MB)." };
  const r = await judgmentFromPdf(new Uint8Array(await file.arrayBuffer()), "");
  // un archivo local no es una fuente enlazable
  if (r.values) r.values.sourceUrl = "";
  return { ...r, pdfUrl: undefined };
}

// ---------- importar norma desde IMPO ----------

export interface ImportNormResult {
  ok: boolean;
  error?: string;
  documentId?: string;
  title?: string;
  created?: boolean;
  sectionsAdded?: number;
  sectionsChanged?: number;
  sectionsMissing?: number;
  changedWithNotes?: string[];
}

export async function importNormAction(url: string): Promise<ImportNormResult> {
  await requireSession();
  const limited = await importLimitError();
  if (limited) return { ok: false, error: limited };
  const { normalizeImpoUrl, decodeImpoJson } = await import("@/lib/impo/parse");
  const { parseImpoSource } = await import("@/lib/impo/treaty");
  const { importNorm } = await import("@/lib/impo/import");
  let sourceUrl: string;
  try {
    sourceUrl = normalizeImpoUrl(url);
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "URL inválida." };
  }
  let bytes: Uint8Array;
  try {
    const res = await fetch(`${sourceUrl}?json=true`, {
      headers: { "User-Agent": "lector-normativo-uy (uso personal)" },
      signal: AbortSignal.timeout(30_000),
    });
    if (!res.ok) return { ok: false, error: `IMPO respondió ${res.status}.` };
    bytes = new Uint8Array(await res.arrayBuffer());
    if (bytes[0] === 0x3c) return { ok: false, error: "IMPO no tiene una norma en esa dirección (revisá el número y el año)." };
  } catch (err) {
    return { ok: false, error: `No se pudo conectar con IMPO: ${err instanceof Error ? err.message : String(err)}` };
  }
  try {
    // un tratado puede traer varios instrumentos (Ley 15.737: Pacto de San José y Pactos de la ONU): se cargan todos
    const [r, ...others] = parseImpoSource(decodeImpoJson(bytes), sourceUrl).map((p) => importNorm(getDb(), p, sourceUrl));
    if (others.length) r.title += ` (y ${others.length} instrumento(s) más en la misma página: ${others.map((o) => o.title).join("; ")})`;
    revalidatePath("/");
    revalidatePath("/explorar");
    revalidatePath(`/doc/${r.documentId}`);
    return { ok: true, ...r };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Error al procesar la norma." };
  }
}

export async function deleteJudgmentAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  await requireSession();
  try {
    deleteJudgment(getDb(), str(form, "documentId"));
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "No se pudo borrar la sentencia." };
  }
  revalidatePath("/sentencias");
  redirect("/sentencias");
}

const INHABILES = "/calcular/plazos/inhabiles";

/** Guarda una declaración de días inhábiles; la confirma solo con el botón «Confirmar» y la casilla de revisión. */
export async function saveDeclaracionAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  await requireSession();
  const confirmar = str(form, "intent") === "confirmar";
  if (confirmar && !str(form, "revisado")) return { ok: false, error: "Para confirmar, marcá que leíste la resolución." };
  let id: string;
  try {
    id = saveDeclaracion(
      getDb(),
      {
        id: str(form, "id") || undefined,
        fechas: str(form, "fechas"),
        alcance: str(form, "alcance"),
        localidad: str(form, "localidad"),
        sedes: str(form, "sedes"),
        organo: str(form, "organo"),
        resolucion: str(form, "resolucion"),
        fechaResolucion: str(form, "fechaResolucion"),
        enlace: str(form, "enlace"),
        adjunto: str(form, "adjunto"),
        publicado: str(form, "publicado"),
        nota: str(form, "nota"),
        leida: str(form, "revisado") !== "",
      },
      confirmar,
    );
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "No se pudo guardar la declaración." };
  }
  revalidatePath("/calcular/plazos", "layout");
  redirect(`${INHABILES}#d-${id}`);
}

export async function setEstadoDeclaracionAction(form: FormData): Promise<void> {
  await requireSession();
  const estado = str(form, "estado");
  if (estado !== "pendiente" && estado !== "descartado") return; // confirmar exige el formulario completo
  setEstado(getDb(), str(form, "id"), estado);
  revalidatePath("/calcular/plazos", "layout");
}

export interface RevisionState {
  mensaje?: string;
}

const ESPERA_REVISION = 25_000;

const resumenRevision = ({ fuente, estado, error, leidas, creadas, cambiadas }: ResultadoRevision): string => {
  const { nombre } = FUENTES[fuente];
  if (estado === "en_curso") return `${nombre}: ya hay otra revisión en curso.`;
  if (estado === "fallo") return `${nombre}: no se pudo revisar (${error}).`;
  return `${nombre}: ${leidas} leídas, ${creadas.length} pendientes nuevas, ${cambiadas.length} con cambios${error ? `; ${error}` : ""}.`;
};

/** «Revisar ahora»: si tarda, sigue sola y la pantalla lo dice. */
export async function revisarPortalAction(_prev: RevisionState, _form: FormData): Promise<RevisionState> {
  await requireSession();
  const revision = revisarPortal(getDb(), e2eEnabled() ? { pedir: pedirDePrueba, pausa: 0 } : {}).catch((err) => {
    console.error("Revisión del portal:", err);
    return null;
  });
  const r = await Promise.race([revision, new Promise<"sigue">((ok) => setTimeout(ok, ESPERA_REVISION, "sigue"))]);
  revalidatePath("/calcular/plazos", "layout");
  if (r === "sigue") return { mensaje: "La revisión sigue en segundo plano. Recargá la página en un minuto." };
  return { mensaje: r ? r.map(resumenRevision).join("\n") : "No se pudo revisar el portal." };
}

export async function marcarCambioVistoAction(form: FormData): Promise<void> {
  await requireSession();
  marcarCambioVisto(getDb(), str(form, "url"));
  revalidatePath("/calcular/plazos", "layout");
}

// ---------- corrección de fechas de sentencias ----------

export async function fixJudgmentDatesAction(form: FormData): Promise<void> {
  await requireSession();
  const db = getDb();
  const ids =
    str(form, "todos") === "claros"
      ? findDateMismatches(db).filter((m) => m.clear).map((m) => m.documentId)
      : form.getAll("id").filter((x): x is string => typeof x === "string");
  const { fixed } = ids.length ? applyDateFixes(db, ids) : { fixed: 0 };
  revalidatePath("/sentencias");
  redirect(`/sentencias/fechas?corregidas=${fixed}`);
}

export async function undoJudgmentDatesAction(form: FormData): Promise<void> {
  await requireSession();
  const batchId = str(form, "batchId");
  const n = batchId ? undoDateFixes(getDb(), batchId) : 0;
  revalidatePath("/sentencias");
  redirect(`/sentencias/fechas?deshechas=${n}`);
}

export async function startBjnBackfillAction(): Promise<void> {
  await requireSession();
  startBjnBackfill(getDb());
  redirect("/sentencias/bjn");
}

export async function startBjnNewAction(form: FormData): Promise<void> {
  await requireSession();
  startBjnNew(getDb(), { full: str(form, "completo") === "si" });
  redirect("/sentencias/bjn");
}

/** Carga desde IMPO los tratados de la lista y las leyes más citadas que faltan (en segundo plano, despacio). */
export async function loadBatchAction(): Promise<void> {
  await requireSession();
  const { pendingBatchItems, startImpoBatch } = await import("@/lib/impoBatch");
  const db = getDb();
  const e2e = process.env.E2E === "1";
  const fetcher = e2e ? (await import("@/lib/testing")).fixtureImpoFetcher : undefined;
  const run = startImpoBatch(db, pendingBatchItems(db), fetcher ? (u) => fetcher(u) : undefined, e2e ? 0 : 8_000);
  if (run) {
    if (e2e) await run;
    else run.catch((e) => console.error("Carga en lote de IMPO:", e));
  }
  revalidatePath("/importar/lote");
  redirect("/importar/lote?iniciada=1");
}

/** Revisa ya todas las normas en IMPO (en segundo plano, despacio). */
export async function reviewImpoAction(): Promise<void> {
  await requireSession();
  const e2e = process.env.E2E === "1";
  const fetcher = e2e ? (await import("@/lib/testing")).fixtureImpoFetcher : undefined;
  const run = startImpoRevision(getDb(), fetcher ? (u) => fetcher(u) : undefined, e2e ? 0 : 15_000);
  if (run) {
    if (e2e) await run; // en las pruebas, esperar al resultado
    else run.catch((e) => console.error("Revisión de IMPO:", e));
  }
  revalidatePath("/novedades");
  redirect("/novedades?iniciada=1");
}

export async function mergeCourtsAction(): Promise<void> {
  await requireSession();
  const { renamed } = applyCourtMerge(getDb());
  revalidatePath("/sentencias");
  redirect(`/sentencias/tribunales?unificadas=${renamed}`);
}

export async function undoCourtsAction(form: FormData): Promise<void> {
  await requireSession();
  const batchId = str(form, "batchId");
  const n = batchId ? undoCourtMerge(getDb(), batchId) : 0;
  revalidatePath("/sentencias");
  redirect(`/sentencias/tribunales?deshechas=${n}`);
}
