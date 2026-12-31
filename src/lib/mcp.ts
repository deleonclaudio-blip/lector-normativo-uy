// Conector para Claude (MCP por HTTP, sin estado, respuestas JSON).
// Solo lectura: sentencias y normas. Nunca notas, favoritos ni nada propio del dueño.
import { createHash, timingSafeEqual } from "node:crypto";
import type { DB } from "@/db/client";
import { judgmentIds, judgmentSnippets, parseJudgmentQuery, searchJudgments } from "@/lib/judgments";
import { headerDateMismatch } from "@/lib/judgmentText";
import { MARK_END, MARK_START, parseDirectRef, resolveDirectRef, searchArticles } from "@/lib/search";
import { vigencia } from "@/lib/vigencia";
import { formatCivilDate } from "@/lib/format";
import { pliegue } from "@/lib/courts";
import { IMPO_LICENSE_NAME } from "@/lib/impoLicense";
import { textoTipo } from "@/lib/judgmentType";
import { topicFacets } from "@/lib/judgmentTopics";
import { citeTargetFor, citingJudgments, parseArticleRef } from "@/lib/judgmentCitations";
import { isTreatyUrl } from "@/lib/impo/treaty";

export const MCP_VERSIONS = ["2025-11-25", "2025-06-18", "2025-03-26"];
const PAGE_CHARS = 40_000;

/** La clave del conector (variable MCP_TOKEN, 32 caracteres o más). null si no está configurada: el conector queda apagado. */
export function mcpToken(): string | null {
  const t = process.env.MCP_TOKEN ?? "";
  return t.length >= 32 ? t : null;
}

/** Compara la clave recibida con la del conector sin revelar por el tiempo cuánto coincide. */
function sameKey(given: string, token: string): boolean {
  const a = createHash("sha256").update(given.trim()).digest();
  const b = createHash("sha256").update(token).digest();
  return timingSafeEqual(a, b);
}

/** «Authorization: Bearer <clave>». */
export function validBearer(header: string | null, token: string): boolean {
  const m = header?.match(/^Bearer\s+(.+)$/i);
  return Boolean(m) && sameKey(m![1], token);
}

/** La clave llega como «Authorization: Bearer …» o como «X-API-Key: …» (según elija quien agrega el conector en Claude). */
export function validKey(headers: Headers, token: string): boolean {
  if (validBearer(headers.get("authorization"), token)) return true;
  const k = headers.get("x-api-key");
  return Boolean(k) && sameKey(k!, token);
}

const clean = (s: string) => s.replaceAll(MARK_START, "«").replaceAll(MARK_END, "»");
const str = (v: unknown, max = 200) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const int = (v: unknown, def: number, min: number, max: number) => {
  const n = typeof v === "number" ? v : typeof v === "string" ? Number(v) : NaN;
  return Number.isFinite(n) ? Math.min(max, Math.max(min, Math.floor(n))) : def;
};

export const TOOLS = [
  {
    name: "buscar_sentencias",
    title: "Buscar sentencias",
    description:
      "Busca en la base de sentencias de CADEF (jurisprudencia uruguaya, sobre todo penal: SCJ, TAP, juzgados). " +
      "Acepta número («1234/2023», «Sentencia N° 87/24»), IUE («88-22/2017»), sede abreviada o larga («SCJ», «TAP 2»), " +
      "redactor, materia o palabras del texto («prisión preventiva riesgo de fuga»). Filtra por tipo (definitiva o interlocutoria) y por tema " +
      "(voces temáticas con que la BJN clasifica cada sentencia) y por artículo citado («art. 224 del CPP»). Devuelve id, sede, tipo, número, fecha, IUE y un fragmento. " +
      "Para citar, abrir la sentencia con leer_sentencia.",
    inputSchema: {
      type: "object",
      properties: {
        consulta: { type: "string", description: "Qué buscar (puede quedar vacía si se usa articulo, tipo, tema o fecha_dudosa)" },
        articulo: {
          type: "string",
          description:
            "Solo sentencias que citan ese artículo en su texto, p. ej. «art. 224 del CPP», «CP 310 bis», «art. 5 Ley 19.580». " +
            "Es la forma más precisa de encontrar jurisprudencia sobre un artículo. Cita detectada: confirmar leyendo la sentencia.",
        },
        tipo: { type: "string", enum: ["definitiva", "interlocutoria"], description: "Solo sentencias definitivas o interlocutorias, opcional" },
        tema: {
          type: "string",
          description:
            "Voz temática de la BJN (o parte de ella), p. ej. «prisión preventiva», «legítima defensa», «DE LAS PENAS → MONTO». " +
            "Más preciso que buscar palabras en el texto. Para ver las voces existentes, usar buscar_temas.",
        },
        fecha_dudosa: {
          type: "boolean",
          description: "true: solo sentencias cuya fecha registrada no coincide con la del encabezado del texto (para revisarlas)",
        },
        desde: { type: "string", description: "Año mínimo (AAAA), opcional" },
        hasta: { type: "string", description: "Año máximo (AAAA), opcional" },
        limite: { type: "integer", description: "Cuántos resultados (1 a 25, por defecto 10)" },
      },
    },
    annotations: { readOnlyHint: true, openWorldHint: false },
  },
  {
    name: "leer_sentencia",
    title: "Leer sentencia",
    description:
      "Texto completo de una sentencia por su id (el que devuelve buscar_sentencias), con sede, número, fecha, IUE, materia, " +
      "redactor y código procesal de la causa. Los textos largos vienen en partes: pedir la siguiente con «parte».",
    inputSchema: {
      type: "object",
      properties: {
        id: { type: "string", description: "id de la sentencia" },
        parte: { type: "integer", description: "Parte del texto (desde 1). Por defecto 1" },
      },
      required: ["id"],
    },
    annotations: { readOnlyHint: true, openWorldHint: false },
  },
  {
    name: "buscar_temas",
    title: "Buscar temas de sentencias",
    description:
      "Lista las voces temáticas con que la BJN clasifica las sentencias de CADEF (p. ej. «MEDIDAS CAUTELARES → PRISIÓN PREVENTIVA»), " +
      "con cuántas sentencias tiene cada una. Sirve para elegir el «tema» exacto de buscar_sentencias.",
    inputSchema: {
      type: "object",
      properties: {
        consulta: { type: "string", description: "Palabra o parte de la voz, sin importar tildes (p. ej. «preventiva»)" },
        limite: { type: "integer", description: "Cuántas voces (1 a 50, por defecto 20)" },
      },
      required: ["consulta"],
    },
    annotations: { readOnlyHint: true, openWorldHint: false },
  },
  {
    name: "buscar_normas",
    title: "Buscar en las normas",
    description:
      "Busca artículos en las normas cargadas en CADEF (Constitución, CP, CPP 2017 y 1980, CGP, CNA, leyes penales y procesales, y tratados de derechos humanos, extradición y cooperación penal, copiados de IMPO). " +
      "Palabras sin tildes, \"frase exacta\" o prefijo*. Devuelve norma, artículo, vigencia y fragmento.",
    inputSchema: {
      type: "object",
      properties: {
        consulta: { type: "string", description: "Qué buscar" },
        limite: { type: "integer", description: "Cuántos resultados (1 a 25, por defecto 10)" },
      },
      required: ["consulta"],
    },
    annotations: { readOnlyHint: true, openWorldHint: false },
  },
  {
    name: "leer_articulo",
    title: "Leer artículo",
    description:
      "Texto de un artículo con sus notas de IMPO (redacción dada por, derogaciones) y su vigencia, " +
      "y cuántas sentencias de la base lo citan, con las más recientes. " +
      "Ejemplos de referencia: «CPP 266», «CPP 1980 127», «CP 310 bis», «ley 19.574 art. 34», «CADH 8», «PIDCP 14», «Estatuto de Roma 7». " +
      "«CPP» es el de 2017 (Ley 19.293); el de 1980 es otro código. Indicar siempre la fecha de la copia al citar.",
    inputSchema: {
      type: "object",
      properties: { referencia: { type: "string", description: "Norma y artículo" } },
      required: ["referencia"],
    },
    annotations: { readOnlyHint: true, openWorldHint: false },
  },
];

type Text = { content: { type: "text"; text: string }[]; isError?: boolean };
const ok = (text: string): Text => ({ content: [{ type: "text", text }] });
const fail = (text: string): Text => ({ content: [{ type: "text", text }], isError: true });

function yearRange(args: Record<string, unknown>) {
  const d = str(args.desde, 4);
  const h = str(args.hasta, 4);
  return { from: /^\d{4}$/.test(d) ? d : "", to: /^\d{4}$/.test(h) ? h : "" };
}

/** Lo que no son palabras (número, IUE, sede), reescrito para filtrar. */
function structuredPart(pq: ReturnType<typeof parseJudgmentQuery>): string {
  return [
    ...pq.numbers.map((n) => `${n.num}/${n.year}`),
    ...pq.iues,
    ...pq.iueParts,
    ...pq.bare,
    ...pq.courts.map((c) => c.key),
  ].join(" ");
}

function buscarSentencias(db: DB, args: Record<string, unknown>): Text {
  const q = str(args.consulta);
  const dateCheck = args.fecha_dudosa === true;
  const type = args.tipo === "definitiva" || args.tipo === "interlocutoria" ? args.tipo : undefined;
  const topic = str(args.tema, 150) || undefined;
  const articleRef = str(args.articulo, 120);
  const cite = articleRef ? parseArticleRef(db, articleRef) : null;
  if (articleRef && !cite)
    return fail(`No reconozco el artículo «${articleRef}», o esa norma no está cargada en CADEF. Ejemplos: «art. 224 del CPP», «CP 310 bis», «art. 5 Ley 19.580».`);
  const cites = cite ?? undefined;
  if (!q && !dateCheck && !type && !topic && !cites) return fail("Falta la consulta (o un artículo, tipo o tema).");
  const limit = int(args.limite, 10, 1, 25);
  const { from, to } = yearRange(args);
  const pq = parseJudgmentQuery(q);
  const structured = pq.numbers.length || pq.iues.length || pq.iueParts.length || pq.courts.length;
  const lines: string[] = [];
  const sqlite = db.$client;
  const meta = sqlite.prepare(
    "select court, judgment_number as num, decided_at as fecha, iue, matter, judgment_type as tipo, judgment_type_auto as auto from judgments where document_id = ?",
  );
  const fmt = (id: string, snippet?: string) => {
    const j = meta.get(id) as { court: string; num: string; fecha: string; iue: string | null; matter: string | null; tipo: string | null; auto: number | null } | undefined;
    if (!j) return;
    lines.push(
      `- id ${id} · ${j.court} · Sentencia${j.tipo ? ` ${textoTipo(j.tipo, j.auto)}` : ""} N° ${j.num} · ${formatCivilDate(j.fecha)}${j.iue ? ` · IUE ${j.iue}` : ""}${j.matter ? ` · ${j.matter}` : ""}` +
        (snippet ? `\n  «${clean(snippet).replace(/\s+/g, " ").trim()}»` : ""),
    );
  };
  let total = 0;
  if (pq.words.length) {
    // hay palabras: por relevancia en el texto (con fragmento), dentro de la sede/número/IUE/años pedidos
    const allowed =
      structured || from || to || dateCheck || type || topic || cites
        ? judgmentIds(db, { q: structuredPart(pq), fromYear: from, toYear: to, dateCheck, type, topic, cites })
        : null;
    const fts = pq.words.map((w) => `"${w}"*`).join(" ");
    // primero solo el orden (barato); el fragmento, solo para las que se muestran
    const hits = sqlite
      .prepare(
        `select s.document_id as id from sections_fts join sections s on s.rowid = sections_fts.rowid
         where sections_fts match ? and s.key = 'sentencia'
         order by bm25(sections_fts, 5.0, 1.0, 0.3)`,
      )
      .all(fts) as { id: string }[];
    const ranked = allowed ? hits.filter((h) => allowed.has(h.id)) : hits;
    total = ranked.length;
    const top = ranked.slice(0, limit).map((h) => h.id);
    const snips = judgmentSnippets(db, top, pq.words.join(" "), MARK_START, MARK_END);
    for (const id of top) fmt(id, snips.get(id));
    // y las que coinciden solo por redactor, materia o sede (no están en el texto)
    if (lines.length < limit) {
      const seen = new Set(ranked.map((h) => h.id));
      const extra = searchJudgments(db, { q, fromYear: from, toYear: to, dateCheck, type, topic, cites }).rows.filter((x) => !seen.has(x.documentId));
      for (const x of extra.slice(0, limit - lines.length)) fmt(x.documentId);
      total = Math.max(total, lines.length);
    }
  } else {
    // solo número, IUE o sede: filtro exacto, más recientes primero
    const r = searchJudgments(db, { q: q || undefined, fromYear: from, toYear: to, dateCheck, type, topic, cites });
    total = r.total;
    for (const x of r.rows.slice(0, limit)) fmt(x.documentId);
  }
  const what = [q && `«${q}»`, cite && `cita de ${cite.label}`, type && `tipo ${type}`, topic && `tema «${topic}»`, dateCheck && "fecha a verificar"].filter(Boolean).join(" con ");
  if (!lines.length) return ok(`Ninguna sentencia de la base coincide con ${what}.`);
  const order = pq.words.length ? "por pertinencia" : "más recientes primero";
  const note =
    (cite ? ` Citan ${cite.label} en su texto (cita detectada: confirmar leyendo la sentencia).` : "") +
    (dateCheck ? " Su fecha registrada no coincide con la del encabezado del texto: verificar en la fuente." : "");
  return ok(`${total} sentencia(s) coinciden; se muestran ${lines.length}, ${order}.${note}\n${lines.join("\n")}`);
}

function leerSentencia(db: DB, args: Record<string, unknown>): Text {
  const id = str(args.id, 64);
  if (!id) return fail("Falta el id.");
  const j = db.$client
    .prepare(
      `select d.title, d.source_url as url, j.court, j.judgment_number as num, j.decided_at as fecha, j.iue, j.matter, j.judges, j.cpp, j.judgment_type as tipo, judgment_type_auto as auto, j.summary, s.text
       from judgments j join documents d on d.id = j.document_id
       left join sections s on s.document_id = d.id and s.key = 'sentencia'
       where j.document_id = ?`,
    )
    .get(id) as
    | { title: string; url: string | null; court: string; num: string; fecha: string; iue: string | null; matter: string | null; judges: string | null; cpp: string | null; tipo: string | null; auto: number | null; summary: string | null; text: string | null }
    | undefined;
  if (!j) return fail("No hay ninguna sentencia con ese id. Buscala con buscar_sentencias.");
  const text = j.text ?? "";
  const pages = Math.max(1, Math.ceil(text.length / PAGE_CHARS));
  const page = int(args.parte, 1, 1, pages);
  const head = [
    j.title,
    `Sede: ${j.court} · Número: ${j.num} · Fecha: ${formatCivilDate(j.fecha)}`,
    `Tipo: ${j.tipo ? "sentencia " : ""}${textoTipo(j.tipo, j.auto)}`,
    j.iue && `IUE: ${j.iue}`,
    j.matter && `Materia: ${j.matter}`,
    j.judges && `Ministros/redactor: ${j.judges}`,
    headerDateMismatch(j.text, j.fecha) &&
      `ATENCIÓN: la fecha registrada (${formatCivilDate(j.fecha)}) no coincide con la del encabezado del texto (${formatCivilDate(headerDateMismatch(j.text, j.fecha))}). Verificar en la fuente antes de citar.`,
    j.cpp ? `Código procesal de la causa: CPP ${j.cpp === "2017" ? "2017 (Ley 19.293)" : "1980 (Decreto-Ley 15.032)"}` : "Código procesal de la causa: sin indicar",
    j.url && `Fuente: ${j.url}`,
    page === 1 && j.summary && `Resumen (no es parte del fallo):\n${j.summary}`,
    pages > 1 && `Parte ${page} de ${pages}${page < pages ? ` (pedir parte ${page + 1} para seguir)` : ""}`,
  ].filter(Boolean);
  return ok(`${head.join("\n")}\n\n${text.slice((page - 1) * PAGE_CHARS, page * PAGE_CHARS)}`);
}

function buscarTemas(db: DB, args: Record<string, unknown>): Text {
  const q = pliegue(str(args.consulta, 80));
  if (!q) return fail("Falta la consulta.");
  const limit = int(args.limite, 20, 1, 50);
  const found = topicFacets(db).filter((t) => pliegue(t.topic).includes(q));
  if (!found.length) return ok(`Ninguna voz temática contiene «${str(args.consulta, 80)}». Probá con otra palabra o buscá en el texto con buscar_sentencias.`);
  return ok(
    `${found.length} voz/voces; se muestran ${Math.min(limit, found.length)}, de la más usada a la menos (sentencias entre paréntesis). ` +
      `Usá el texto tal cual como «tema» de buscar_sentencias.\n` +
      found
        .slice(0, limit)
        .map((t) => `- ${t.topic} (${t.n})`)
        .join("\n"),
  );
}

function buscarNormas(db: DB, args: Record<string, unknown>): Text {
  const q = str(args.consulta);
  if (!q) return fail("Falta la consulta.");
  const limit = int(args.limite, 10, 1, 25);
  let r;
  try {
    // sin sentencias: se filtra por tipo después de pedir de más
    r = searchArticles(db, q, { limit: 200 });
  } catch {
    return fail("No pude interpretar la consulta. Probá con palabras sueltas o una frase entre comillas.");
  }
  const hits = (r?.hits ?? []).filter((h) => h.documentKind !== "sentencia").slice(0, limit);
  if (!hits.length) return ok(`Ningún artículo de las normas cargadas coincide con «${q}».`);
  return ok(
    hits
      .map(
        (h) =>
          `- ${h.shortTitle ?? h.documentTitle}${h.number ? ` art. ${h.number}` : ""}${h.vigencia !== "vigente" ? ` [${h.vigencia === "derogado" ? "derogado" : "vigencia parcial"}]` : ""}\n  «${clean(h.snippet).replace(/\s+/g, " ").trim()}»`,
      )
      .join("\n") + "\n\nAbrir con leer_articulo antes de citar.",
  );
}

function leerArticulo(db: DB, args: Record<string, unknown>): Text {
  const raw = str(args.referencia, 80);
  if (!raw) return fail("Falta la referencia.");
  // «CPP 1980 127» → «cpp 1980 127» lo entiende parseDirectRef; «ley 19.574 34» → con «art.»
  const ref = parseDirectRef(raw) ?? parseDirectRef(raw.replace(/^((?:ley|decreto[- ]ley)\s*[\d.]+)\s+(\d)/i, "$1 art. $2"));
  // tratados y otras siglas que reconoce el detector de citas: «CADH 8», «art. 14 del PIDCP», «Estatuto de Roma 7»
  const cite = !ref || ref.type === "document" ? parseArticleRef(db, raw) : null;
  if (!cite && (!ref || ref.type === "document")) return fail("Indicá norma y artículo, p. ej. «CPP 266», «CP 310 bis», «ley 19.574 art. 34» o «CADH 8».");
  const target = cite
    ? {
        documentId: cite.documentId,
        sectionKey: (db.$client.prepare("select key from sections where document_id = ? and level = 'articulo' and lower(number) = ? and source_state = 'present'").pluck().get(cite.documentId, cite.article) as string | undefined),
      }
    : resolveDirectRef(db, ref!);
  if (!target?.sectionKey) return ok(`No encontré ${raw} entre las normas cargadas en CADEF. No completar de memoria: verificar en IMPO.`);
  const row = db.$client
    .prepare(
      `select d.title, d.short_title as short, d.source_url as url, d.fetched_at as fetched, s.number, s.heading, s.text, s.source_notes as notes
       from sections s join documents d on d.id = s.document_id where s.document_id = ? and s.key = ?`,
    )
    .get(target.documentId, target.sectionKey) as
    | { title: string; short: string | null; url: string | null; fetched: number | null; number: string; heading: string | null; text: string | null; notes: string | null }
    | undefined;
  if (!row) return fail("No pude leer el artículo.");
  const v = vigencia(row.text, row.notes);
  const corte = row.fetched ? new Date(row.fetched * (row.fetched < 1e12 ? 1000 : 1)).toISOString().slice(0, 10) : null;
  const parts = [
    v.status !== "vigente" && `VIGENCIA: ${v.status === "derogado" ? "derogado según las notas de IMPO" : "vigencia parcial (se derogó parte)"}`,
    `${row.short ?? row.title}, art. ${row.number}${row.heading ? ` ${row.heading}` : ""}`,
    row.title,
    "",
    row.text ?? "(sin texto)",
    row.notes && `\nNotas de IMPO:\n${row.notes}`,
    `\nFuente: ${row.url ? (isTreatyUrl(row.url) ? row.url : `${row.url}/${row.number.replace(/ /g, "_").toUpperCase()}`) : "IMPO"}${corte ? ` — texto según IMPO al ${corte} (copia de CADEF)` : ""}. IMPO, ${IMPO_LICENSE_NAME}; texto reorganizado por artículos por CADEF.`,
    jurisprudence(db, target.documentId, row.number, row.short ?? row.title),
  ].filter((x) => x !== false && x !== null && x !== undefined);
  return ok(parts.join("\n"));
}

/** Las sentencias de la base que citan el artículo: cuántas y las más recientes, para ofrecer jurisprudencia. */
function jurisprudence(db: DB, documentId: string, number: string, normLabel: string): string | null {
  const t = citeTargetFor(db, documentId, number);
  if (!t) return null;
  const { total, recent } = citingJudgments(db, t, 5);
  if (!total) return "\nJurisprudencia en CADEF: ninguna sentencia de la base cita este artículo en su texto.";
  const lines = recent.map(
    (j) => `- id ${j.id} · ${j.court} · ${j.type ? `Sentencia ${j.type} ` : "Sentencia "}N° ${j.num ?? "s/n"}${j.d ? ` · ${formatCivilDate(j.d)}` : ""}`,
  );
  return [
    `\nJurisprudencia en CADEF: ${total} sentencia(s) de la base citan este artículo en su texto (cita detectada: confirmar leyendo la sentencia). Las más recientes:`,
    ...lines,
    total > recent.length ? `Para ver todas o acotar (tribunal, año, tipo, tema): buscar_sentencias con articulo «${/^(Ley|Decreto-Ley) N° [\d.]+/.test(normLabel) ? `${normLabel.match(/^(Ley|Decreto-Ley) N° [\d.]+/)![0].replace(" N°", "").toLowerCase()} art. ${number}` : `art. ${number} del ${normLabel}`}».` : "",
  ]
    .filter(Boolean)
    .join("\n");
}

export function callTool(db: DB, name: string, args: Record<string, unknown>): Text {
  switch (name) {
    case "buscar_sentencias":
      return buscarSentencias(db, args);
    case "leer_sentencia":
      return leerSentencia(db, args);
    case "buscar_temas":
      return buscarTemas(db, args);
    case "buscar_normas":
      return buscarNormas(db, args);
    case "leer_articulo":
      return leerArticulo(db, args);
    default:
      return fail(`Herramienta desconocida: ${name}`);
  }
}

type Rpc = { jsonrpc?: string; id?: string | number | null; method?: string; params?: Record<string, unknown> };

/** Atiende un mensaje JSON-RPC. Devuelve null para notificaciones (sin respuesta). */
export function handleRpc(db: DB, msg: Rpc): object | null {
  const id = msg.id ?? null;
  const reply = (result: object) => ({ jsonrpc: "2.0", id, result });
  const error = (code: number, message: string) => ({ jsonrpc: "2.0", id, error: { code, message } });
  if (!msg || msg.jsonrpc !== "2.0" || typeof msg.method !== "string") return error(-32600, "Pedido inválido");
  if (msg.id === undefined) return null; // notificación (p. ej. notifications/initialized)
  switch (msg.method) {
    case "initialize": {
      const asked = str(msg.params?.protocolVersion, 20);
      return reply({
        protocolVersion: MCP_VERSIONS.includes(asked) ? asked : MCP_VERSIONS[0],
        capabilities: { tools: { listChanged: false } },
        serverInfo: { name: "cadef", title: "CADEF — sentencias y normas", version: "1.0.0" },
        instructions:
          "Base personal de sentencias uruguayas y normas copiadas de IMPO. Solo lectura. Antes de citar, abrir el texto con leer_sentencia o leer_articulo; " +
          "leer_articulo trae también las sentencias de la base que citan ese artículo (ofrecerlas cuando sirvan al caso); " +
          "indicar la fecha de la copia de IMPO y verificar la vigencia en IMPO si hay herramienta web.",
      });
    }
    case "ping":
      return reply({});
    case "tools/list":
      return reply({ tools: TOOLS });
    case "tools/call": {
      const name = str(msg.params?.name, 60);
      const args = (msg.params?.arguments && typeof msg.params.arguments === "object" ? msg.params.arguments : {}) as Record<string, unknown>;
      if (!TOOLS.some((t) => t.name === name)) return error(-32602, `Herramienta desconocida: ${name}`);
      return reply(callTool(db, name, args));
    }
    default:
      return error(-32601, `Método no disponible: ${msg.method}`);
  }
}
