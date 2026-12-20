// Importa todas las sentencias penales de la Base de Jurisprudencia Nacional del Poder Judicial.
// Uso: npm run import-bjn
import { openDb } from "../src/db/client";
import { migrateDb } from "../src/db/migrate";
import { saveJudgment } from "../src/lib/judgments";
import { guessCpp } from "../src/lib/judgmentText";
import { htmlToText } from "../src/lib/judgmentImport";
import { bjnSummary, bjnType } from "../src/lib/bjn";

const BASE = "https://bjn.poderjudicial.gub.uy";
const PAGE_SIZE = 50;
const DELAY_MS = 4000;
const RETRY_WAIT_MS = 90_000;
const MATERIAS = ["DERECHO PENAL", "DERECHO PROCESAL PENAL"];
const BJN_COOKIE = process.env["BJN_COOKIE"] ?? "";
// Delays sucesivos ante 429: 90s, 3min, 5min, 10min
const RETRY_DELAYS_MS = [90_000, 180_000, 300_000, 600_000];
const MATERIA_PAUSE_MS = 180_000; // 3 min entre materias

interface Hit {
  _id: string;
  _source: Record<string, unknown>;
}

function strOf(v: unknown): string | undefined {
  if (typeof v === "string") return v.trim() || undefined;
  if (typeof v === "number") return String(v);
  if (Array.isArray(v)) {
    const s = v.flatMap((x) => strOf(x) ?? []).join("; ");
    return s || undefined;
  }
  return undefined;
}

function pick(src: Record<string, unknown>, ...keys: string[]): string | undefined {
  for (const k of keys) {
    const v = strOf(src[k]);
    if (v) return v;
  }
  return undefined;
}

function parseDate(raw: string | undefined): string | undefined {
  if (!raw) return undefined;
  // "2023-04-15" o "2023-04-15T00:00:00"
  const iso = raw.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (iso) return `${iso[1]}-${iso[2]}-${iso[3]}`;
  // "15/04/2023"
  const dmy = raw.match(/^(\d{2})\/(\d{2})\/(\d{4})/);
  if (dmy) return `${dmy[3]}-${dmy[2]}-${dmy[1]}`;
  // Unix timestamp en milisegundos (13 dígitos)
  if (/^\d{13}$/.test(raw)) return new Date(Number(raw)).toISOString().slice(0, 10);
  return undefined;
}

async function searchPage(materia: string, page: number): Promise<{ hits: Hit[]; total: number }> {
  const body = {
    fechaDesde: "", fechaHasta: "", procedimiento: "",
    materia, materiaOperador: "AND",
    redactor: "", redactorOperador: "AND",
    firmante: "", firmanteOperador: "AND",
    numeroSentencia: "", discorde: "", discordeOperador: "AND",
    importancia: false, importanciaSelect: "",
    tipo: false, tipoSelect: "",
    texto: "", sedes: [],
    ordenarPor: "Fecha descendente",
    page, size: PAGE_SIZE,
  };
  const res = await fetch(`${BASE}/api/search`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
      ...(BJN_COOKIE ? { "Cookie": BJN_COOKIE } : {}),
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(30_000),
  });
  if (res.status === 429) {
    const body = await res.json().catch(() => ({})) as Record<string, unknown>;
    throw Object.assign(new Error(`429 rate limit`), { is429: true, requiresCaptcha: body["requiresCaptcha"] });
  }
  if (!res.ok) throw new Error(`API respondió ${res.status}`);
  const data = await res.json() as { hits?: { hits?: Hit[]; total?: { value?: number } } };
  return { hits: data.hits?.hits ?? [], total: data.hits?.total?.value ?? 0 };
}

async function fetchWithRetry(materia: string, page: number): Promise<{ hits: Hit[]; total: number } | null> {
  for (let attempt = 0; attempt <= RETRY_DELAYS_MS.length; attempt++) {
    try {
      return await searchPage(materia, page);
    } catch (err) {
      if (err instanceof Error && (err as unknown as Record<string,unknown>)["is429"]) {
        if (attempt === RETRY_DELAYS_MS.length) {
          console.error(`  429 persistente tras ${attempt} reintentos. Deteniendo esta materia.`);
          return null;
        }
        const wait = RETRY_DELAYS_MS[attempt]!;
        console.warn(`  429 en página ${page} (intento ${attempt + 1}). Esperando ${wait / 1000}s...`);
        await new Promise((r) => setTimeout(r, wait));
      } else {
        throw err;
      }
    }
  }
  return null;
}

async function main() {
  const db = openDb();
  migrateDb(db);

  let saved = 0;
  let skipped = 0;
  let errors = 0;
  const seen = new Set<string>();

  for (let mi = 0; mi < MATERIAS.length; mi++) {
    if (mi > 0) {
      console.log(`\n  Pausa de ${MATERIA_PAUSE_MS / 1000}s antes de la siguiente materia...`);
      await new Promise((r) => setTimeout(r, MATERIA_PAUSE_MS));
    }
    const materia = MATERIAS[mi]!;
    console.log(`\n── ${materia}`);

    const first = await fetchWithRetry(materia, 1);
    if (!first) continue;

    const total = first.total;
    const pages = Math.ceil(total / PAGE_SIZE);
    console.log(`  Total: ${total} sentencias en ${pages} páginas`);

    for (let p = 1; p <= pages; p++) {
      if (p > 1) await new Promise((r) => setTimeout(r, DELAY_MS));

      const page = p === 1 ? first : await fetchWithRetry(materia, p);
      if (!page) {
        console.error(`  Detenido en página ${p}/${pages}`);
        break;
      }

      for (const hit of page.hits) {
        if (seen.has(hit._id)) { skipped++; continue; }
        seen.add(hit._id);

        const s = hit._source;

        const court = pick(s, "sede", "tribunal", "nombreSede", "juzgado", "organismo");
        const judgmentNumber = pick(s, "numero", "numeroSentencia", "nroSentencia", "nro", "numeroResolucion");
        const fechaRaw = pick(s, "fecha", "fechaSentencia", "fechaResolucion", "fechaProvidencia", "date");
        const decidedAt = parseDate(fechaRaw);
        const matter = pick(s, "materias", "materia", "nombreMateria", "materiaNombre");
        const iue = pick(s, "iue", "expediente", "ficha", "nroExpediente");

        const redactor = pick(s, "redactor", "nombreRedactor");
        const firmantesRaw = s["firmantes"] ?? s["firmante"] ?? s["magistrados"] ?? s["magistrado"];
        const firmantes = strOf(firmantesRaw);
        const judges = [redactor, firmantes].filter(Boolean).join("; ") || undefined;

        const textRaw = pick(s, "textoSensible", "texto", "textoFicha", "textoCompleto", "textFicha", "contenido", "cuerpo");
        const text = textRaw ? htmlToText(textRaw) : undefined;

        if (!court || !judgmentNumber || !decidedAt || !text) {
          errors++;
          const missing = [
            !court && "court",
            !judgmentNumber && "judgmentNumber",
            !decidedAt && `decidedAt (raw: "${fechaRaw ?? "—"}")`,
            !text && "text",
          ].filter(Boolean).join(", ");
          console.error(`  [ERROR] _id=${hit._id}: campos faltantes: ${missing}`);
          continue;
        }

        const cpp = guessCpp(text, iue)?.cpp;
        const sourceUrl = `https://bjn.poderjudicial.gub.uy/?sentencia=${encodeURIComponent(hit._id)}`;

        try {
          saveJudgment(db, { court, judgmentNumber, decidedAt, matter, iue, judges, cpp, sourceUrl, text, judgmentType: bjnType(s) ?? undefined, summary: bjnSummary(s) ?? undefined });
          saved++;
          if (saved % 100 === 0) console.log(`  ${saved} guardadas...`);
        } catch (err) {
          if (err instanceof Error && err.message.startsWith("Ya cargaste")) {
            skipped++;
          } else {
            errors++;
            console.error(`  [ERROR] _id=${hit._id}: ${err instanceof Error ? err.message : String(err)}`);
          }
        }
      }

        if (p % 10 === 0) console.log(`  Página ${p}/${pages} — guardadas: ${saved}, saltadas: ${skipped}`);
    }
  }

  console.log(`\n── Resultado final`);
  console.log(`  Guardadas:  ${saved}`);
  console.log(`  Saltadas:   ${skipped} (duplicadas o ya existentes)`);
  console.log(`  Con error:  ${errors}`);
}

main().catch((e) => { console.error(e); process.exit(1); });
