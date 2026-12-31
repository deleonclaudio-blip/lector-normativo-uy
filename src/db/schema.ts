// Fuente de verdad del esquema. Las migraciones se generan con drizzle-kit;
// replica/schema.sql se regenera desde acá y no se edita a mano.
// La búsqueda de texto completo (FTS5) no la modela Drizzle: está en src/db/fts.sql.
import { sql } from "drizzle-orm";
import {
  sqliteTable,
  text,
  integer,
  index,
  uniqueIndex,
  check,
  type AnySQLiteColumn,
} from "drizzle-orm/sqlite-core";

const id = () =>
  text("id")
    .primaryKey()
    .$defaultFn(() => crypto.randomUUID());

// Tiempos en UTC, como milisegundos desde epoch. updated_at lo fija Drizzle en cada update.
const timestamps = {
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date())
    .$onUpdate(() => new Date()),
};

// Un solo usuario: no hay columna de dueño ni cuentas. Si algún día hay alumnos, se agrega user_id acá.

export const documents = sqliteTable(
  "documents",
  {
    id: id(),
    kind: text("kind").notNull(),
    number: text("number"), // "19293", "266/2017"; texto porque hay formatos mixtos
    year: integer("year"),
    title: text("title").notNull(),
    shortTitle: text("short_title"), // "CPP", "CP"
    source: text("source").notNull(), // impo | bjn | manual
    sourceUrl: text("source_url"),
    sourceLegend: text("source_legend"), // "Documento Actualizado", tal cual lo informa IMPO
    promulgatedAt: text("promulgated_at"), // fecha civil ISO (AAAA-MM-DD): no es un instante
    publishedAt: text("published_at"),
    fetchedAt: integer("fetched_at", { mode: "timestamp_ms" }), // fecha de corte que ve el usuario (FT26)
    ...timestamps,
  },
  (t) => [
    check(
      "documents_kind",
      sql`${t.kind} in ('constitucion','codigo','texto_ordenado','ley','decreto_ley','decreto','resolucion','acordada_scj','sentencia','otro')`,
    ),
    check("documents_source", sql`${t.source} in ('impo','bjn','manual')`),
    uniqueIndex("documents_kind_number_year").on(t.kind, t.number, t.year),
    index("documents_kind_year").on(t.kind, t.year),
  ],
);

export const sections = sqliteTable(
  "sections",
  {
    id: id(),
    documentId: text("document_id")
      .notNull()
      .references(() => documents.id, { onDelete: "cascade" }),
    parentId: text("parent_id").references((): AnySQLiteColumn => sections.id, {
      onDelete: "cascade",
    }),
    level: text("level").notNull(),
    // Clave estable para reimportar: "art:266", "art:81-bis", "h:LIBRO I|TITULO I".
    // La posición cambia si se agrega un artículo; la clave no.
    key: text("key").notNull(),
    number: text("number"), // "266", "81 bis", "I"
    heading: text("heading"), // epígrafe: "(Debido proceso legal)" o "TÍTULO I - ..."
    text: text("text"),
    sourceNotes: text("source_notes"), // notas de IMPO, mostradas como de IMPO, nunca como propias
    // enlaces de esas notas, en orden: [{ text, href }]. Aparte del texto para no ensuciar la búsqueda.
    sourceNoteLinks: text("source_note_links", { mode: "json" }).$type<Array<{ text: string; href: string }>>(),
    position: integer("position").notNull(), // orden de lectura dentro del documento
    // Una reimportación nunca borra un artículo: si desaparece de la fuente queda marcado.
    // Así no se pierden notas, favoritos ni enlaces del usuario.
    sourceState: text("source_state").notNull().default("present"),
    ...timestamps,
  },
  (t) => [
    check(
      "sections_level",
      sql`${t.level} in ('libro','parte','titulo','capitulo','seccion','subseccion','articulo','disposicion','otro')`,
    ),
    check("sections_source_state", sql`${t.sourceState} in ('present','missing_in_source')`),
    uniqueIndex("sections_document_key").on(t.documentId, t.key),
    index("sections_document_position").on(t.documentId, t.position),
    index("sections_document_number").on(t.documentId, t.number),
    index("sections_parent").on(t.parentId),
  ],
);

export const judgments = sqliteTable(
  "judgments",
  {
    documentId: text("document_id")
      .primaryKey()
      .references(() => documents.id, { onDelete: "cascade" }),
    court: text("court").notNull(), // SCJ, TAP 1º, JLP 3º...
    judgmentNumber: text("judgment_number"),
    decidedAt: text("decided_at"), // fecha civil ISO
    matter: text("matter"),
    iue: text("iue"),
    judges: text("judges"),
    // código procesal de la causa: rigen los dos (el de 2017 para las causas desde ese año, el de 1980 para las anteriores).
    // null = sin indicar: «CPP» a secas se toma como el de 2017
    cpp: text("cpp", { enum: ["2017", "1980"] }),
    // definitiva o interlocutoria (null = sin indicar)
    judgmentType: text("judgment_type", { enum: ["definitiva", "interlocutoria"] }),
    // el tipo no lo dio la BJN ni una persona: se detectó en el texto. null = guardada antes de anotarlo
    judgmentTypeAuto: integer("judgment_type_auto", { mode: "boolean" }),
    // resumen (el de la BJN o uno propio)
    summary: text("summary"),
    // fecha del encabezado del texto, calculada al guardar: null = sin calcular todavía, "" = el texto no trae fecha.
    // Sirve para encontrar al instante las sentencias cuya fecha registrada no coincide con la del texto.
    headerDate: text("header_date"),
    headerPlaced: integer("header_placed", { mode: "boolean" }),
    // cuándo se buscaron el tipo y el resumen en la BJN (null = todavía no)
    bjnCheckedAt: text("bjn_checked_at"),
    // revisada y no encontrada en la BJN (ni recorriendo ni por su número)
    bjnNotFound: integer("bjn_not_found", { mode: "boolean" }),
    ...timestamps,
  },
  // sin CHECK para cpp: agregarlo obliga a reconstruir la tabla; el valor se valida en saveJudgment
  (t) => [index("judgments_court_decided").on(t.court, t.decidedAt)],
);

// Lo que da valor al proyecto: las notas propias. restrict: no se borra un artículo o documento con notas.
export const notes = sqliteTable(
  "notes",
  {
    id: id(),
    documentId: text("document_id")
      .notNull()
      .references(() => documents.id, { onDelete: "restrict" }),
    sectionId: text("section_id").references(() => sections.id, { onDelete: "restrict" }),
    kind: text("kind").notNull().default("nota"),
    body: text("body").notNull(), // Markdown
    ...timestamps,
  },
  (t) => [
    check("notes_kind", sql`${t.kind} in ('nota','docencia','revisar')`),
    index("notes_document_section").on(t.documentId, t.sectionId),
    index("notes_kind_updated").on(t.kind, t.updatedAt),
  ],
);

export const links = sqliteTable(
  "links",
  {
    id: id(),
    fromDocumentId: text("from_document_id")
      .notNull()
      .references(() => documents.id, { onDelete: "cascade" }),
    fromSectionId: text("from_section_id").references(() => sections.id, { onDelete: "restrict" }),
    toDocumentId: text("to_document_id")
      .notNull()
      .references(() => documents.id, { onDelete: "cascade" }),
    toSectionId: text("to_section_id").references(() => sections.id, { onDelete: "restrict" }),
    relation: text("relation").notNull(),
    origin: text("origin").notNull(), // de dónde salió el vínculo
    comment: text("comment"),
    ...timestamps,
  },
  (t) => [
    check(
      "links_relation",
      sql`${t.relation} in ('cita','modifica','deroga','reglamenta','interpreta','aplica','instancia_anterior','instancia_posterior')`,
    ),
    check("links_origin", sql`${t.origin} in ('impo_nota','detectado','manual')`),
    uniqueIndex("links_unique").on(t.fromSectionId, t.toSectionId, t.relation),
    index("links_from").on(t.fromDocumentId, t.fromSectionId),
    index("links_to").on(t.toDocumentId, t.toSectionId),
  ],
);

export const favorites = sqliteTable(
  "favorites",
  {
    id: id(),
    documentId: text("document_id")
      .notNull()
      .references(() => documents.id, { onDelete: "cascade" }),
    sectionId: text("section_id").references(() => sections.id, { onDelete: "restrict" }),
    label: text("label"),
    ...timestamps,
  },
  (t) => [
    uniqueIndex("favorites_unique").on(t.documentId, t.sectionId),
    index("favorites_created").on(t.createdAt),
  ],
);

// Registro de cada importación: da la fecha de corte y permite ver qué cambió.
export const importRuns = sqliteTable(
  "import_runs",
  {
    id: id(),
    documentId: text("document_id").references(() => documents.id, { onDelete: "cascade" }),
    sourceUrl: text("source_url").notNull(),
    status: text("status").notNull(),
    sectionsAdded: integer("sections_added").notNull().default(0),
    sectionsChanged: integer("sections_changed").notNull().default(0),
    sectionsMissing: integer("sections_missing").notNull().default(0),
    error: text("error"),
    ...timestamps,
  },
  (t) => [
    check("import_runs_status", sql`${t.status} in ('ok','failed')`),
    index("import_runs_document_created").on(t.documentId, t.createdAt),
  ],
);

// Citas que la detección propuso y el usuario descartó: no se vuelven a proponer.
// target_key = "<documento destino>|<sección destino o vacío>"; así un texto editado no revive descartes.
export const dismissedCitations = sqliteTable(
  "dismissed_citations",
  {
    id: id(),
    fromDocumentId: text("from_document_id")
      .notNull()
      .references(() => documents.id, { onDelete: "cascade" }),
    targetKey: text("target_key").notNull(),
    ...timestamps,
  },
  (t) => [uniqueIndex("dismissed_citations_unique").on(t.fromDocumentId, t.targetKey)],
);

// Citas detectadas en el texto de las normas (no en sentencias: esas las confirma el usuario).
// Es un índice derivado del texto: se rehace por norma cuando cambia la norma o el detector.
// target: "self" (la propia norma), "c:CP" (código por sigla) o "l:19580" (ley por número): se guarda
// sin resolver para que una norma cargada después aparezca como citada sin reindexar las demás.
export const textCitations = sqliteTable(
  "text_citations",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    fromDocumentId: text("from_document_id")
      .notNull()
      .references(() => documents.id, { onDelete: "cascade" }),
    fromSectionId: text("from_section_id")
      .notNull()
      .references(() => sections.id, { onDelete: "cascade" }),
    target: text("target").notNull(),
    article: text("article"), // en minúsculas («81 bis»); null = la norma entera
  },
  (t) => [
    index("text_citations_target").on(t.target, t.article),
    index("text_citations_from").on(t.fromDocumentId),
    index("text_citations_section").on(t.fromSectionId),
  ],
);

// Versiones anteriores de artículos: se guarda el texto previo antes de cada reimportación que lo cambia.
// Permite ver qué cambió con "ver versión anterior" sin perder el texto actual.
export const sectionHistory = sqliteTable(
  "section_history",
  {
    id: id(),
    sectionId: text("section_id")
      .notNull()
      .references(() => sections.id, { onDelete: "cascade" }),
    documentId: text("document_id")
      .notNull()
      .references(() => documents.id, { onDelete: "cascade" }),
    text: text("text"),
    sourceNotes: text("source_notes"),
    sourceNoteLinks: text("source_note_links", { mode: "json" }).$type<Array<{ text: string; href: string }>>(),
    savedAt: integer("saved_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
  },
  (t) => [index("section_history_section_saved").on(t.sectionId, t.savedAt)],
);

export const citationIndexState = sqliteTable("citation_index_state", {
  documentId: text("document_id")
    .primaryKey()
    .references(() => documents.id, { onDelete: "cascade" }),
  version: integer("version").notNull(),
  indexedAt: integer("indexed_at", { mode: "timestamp_ms" }).notNull(),
});

// Días que la Suprema Corte (u otra autoridad judicial) declara inhábiles. Solo los «confirmado» entran en el cálculo de
// plazos, y nadie más que el usuario confirma: todo lo demás entra «pendiente». No se borran: lo que no va, se descarta.
export const nonworkingDays = sqliteTable(
  "nonworking_days",
  {
    id: id(),
    dates: text("dates", { mode: "json" }).$type<string[]>().notNull(), // fechas civiles ISO, en orden
    scope: text("scope", { enum: ["pais", "ciudad", "sedes", "a_confirmar"] }).notNull(),
    city: text("city"), // localidad de la sede, en «ciudad» y «sedes»
    offices: text("offices", { mode: "json" }).$type<string[]>(), // una por oficina, en «sedes»
    issuer: text("issuer").notNull(), // quién lo resolvió
    resolution: text("resolution"), // "1598/2026"
    resolvedAt: text("resolved_at"), // fecha civil ISO
    sourceUrl: text("source_url"),
    attachmentUrl: text("attachment_url"),
    publishedAt: text("published_at"), // fecha civil ISO: puede ser posterior a los días declarados
    status: text("status", { enum: ["pendiente", "confirmado", "descartado"] }).notNull().default("pendiente"),
    note: text("note"),
    // los datos salieron de la noticia o circular y nadie los cotejó con la resolución; se apaga al confirmar
    unverified: integer("unverified", { mode: "boolean" }).notNull().default(false),
    confirmedAt: integer("confirmed_at", { mode: "timestamp_ms" }),
    ...timestamps,
  },
  (t) => [
    check("nonworking_days_scope", sql`${t.scope} in ('pais','ciudad','sedes','a_confirmar')`),
    check("nonworking_days_status", sql`${t.status} in ('pendiente','confirmado','descartado')`),
    // sin alcance definido no se puede confirmar, tampoco escribiendo directo en la base
    check("nonworking_days_confirmed_scope", sql`${t.status} <> 'confirmado' or ${t.scope} <> 'a_confirmar'`),
  ],
);

// Revisión automática del portal del Poder Judicial: una fila por listado (noticias, circulares).
export const portalSources = sqliteTable("portal_sources", {
  source: text("source", { enum: ["novedades", "circulares"] }).primaryKey(),
  lastTryAt: integer("last_try_at", { mode: "timestamp_ms" }),
  lastOkAt: integer("last_ok_at", { mode: "timestamp_ms" }), // última revisión completa
  error: text("error"), // de la última revisión; null si terminó bien
  runningSince: integer("running_since", { mode: "timestamp_ms" }), // turno tomado: no hay dos revisiones a la vez
});

// Todo lo publicado que se vio en los listados. Lo que no trata de días inhábiles también se anota (solo el título),
// para saber hasta dónde se leyó y qué números de circular faltan.
export const portalNotices = sqliteTable(
  "portal_notices",
  {
    url: text("url").primaryKey(),
    source: text("source", { enum: ["novedades", "circulares"] }).notNull(),
    title: text("title").notNull(),
    publishedAt: text("published_at").notNull(), // fecha civil ISO
    relevant: integer("relevant", { mode: "boolean" }).notNull(),
    // solo en las que tratan de días inhábiles:
    text: text("text"),
    dates: text("dates", { mode: "json" }).$type<string[]>(),
    attachments: text("attachments", { mode: "json" }).$type<Array<{ text: string; url: string; opens: boolean }>>(),
    error: text("error"), // no se pudo abrir la publicación
    declarationIds: text("declaration_ids", { mode: "json" }).$type<string[]>(),
    previousText: text("previous_text"), // hay un cambio sin ver: el texto que se había leído antes
    changedAt: integer("changed_at", { mode: "timestamp_ms" }),
    ...timestamps,
  },
  (t) => [index("portal_notices_source_published").on(t.source, t.publishedAt)],
);

// Correcciones de fecha de sentencias (fecha registrada → fecha del encabezado del texto), por tandas,
// para poder deshacer una tanda completa.
export const judgmentDateFixes = sqliteTable(
  "judgment_date_fixes",
  {
    id: id(),
    batchId: text("batch_id").notNull(),
    documentId: text("document_id")
      .notNull()
      .references(() => judgments.documentId, { onDelete: "cascade" }),
    oldDate: text("old_date"),
    newDate: text("new_date").notNull(),
    fixedAt: integer("fixed_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
    undoneAt: integer("undone_at", { mode: "timestamp_ms" }),
  },
  (t) => [index("judgment_date_fixes_batch").on(t.batchId), index("judgment_date_fixes_document").on(t.documentId)],
);

// Nombres de sede unificados (nombre anterior → nombre común), por tandas, para poder deshacer una tanda completa.
export const courtRenames = sqliteTable(
  "court_renames",
  {
    id: id(),
    batchId: text("batch_id").notNull(),
    documentId: text("document_id")
      .notNull()
      .references(() => judgments.documentId, { onDelete: "cascade" }),
    oldCourt: text("old_court").notNull(),
    newCourt: text("new_court").notNull(),
    renamedAt: integer("renamed_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
    undoneAt: integer("undone_at", { mode: "timestamp_ms" }),
  },
  (t) => [index("court_renames_batch").on(t.batchId)],
);

// Índice de citas detectadas en el texto de las sentencias («art. 224 del CPP»), para ver desde cada artículo qué
// sentencias lo citan. Como text_citations, guarda la norma por su clave («c:CPP», «l:19293»), no por su id: sobrevive
// a reimportar la norma. Se rehace solo cuando cambia la sentencia o el detector (citation_index_state).
export const judgmentCitations = sqliteTable(
  "judgment_citations",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    judgmentId: text("judgment_id")
      .notNull()
      .references(() => documents.id, { onDelete: "cascade" }),
    target: text("target").notNull(),
    article: text("article"), // en minúsculas («81 bis»); null = la norma entera
    count: integer("count").notNull(), // veces que la sentencia lo cita
  },
  (t) => [index("judgment_citations_target").on(t.target, t.article), index("judgment_citations_judgment").on(t.judgmentId)],
);
