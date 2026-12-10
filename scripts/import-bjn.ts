// Importa todas las sentencias penales de la Base de Jurisprudencia Nacional del Poder Judicial.
// Uso: npm run import-bjn
// La primera vez imprime el _source del primer resultado para que puedas verificar los nombres de campo.
import { openDb } from "../src/db/client";
import { migrateDb } from "../src/db/migrate";
import { saveJudgment } from "../src/lib/judgments";
import { guessCpp } from "../src/lib/judgmentText";

const BASE = "https://bjn.poderjudicial.gub.uy";
const PAGE_SIZE = 50;
const DELAY_MS = 1500;
const RETRY_WAIT_MS = 60_000;
const MATERIAS = ["DERECHO PENAL", "DERECHO PROCESAL PENAL"];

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
  return undefined;
}

async function searchPage(materia: string, page: number): Promise<{ hits: Hit[]; total: number }> {
  const body = {
    fechaDesde: "", fechaHasta: "", procedimiento: "",
    materia, materiaOperador: "AND",
    redactor: "", redactorOperador: "AND",
    firmante: "", firmanteOperador: "AND",
    numeroSentencia: "", discorde: "", discordeOperador: "AND",
    importancia: true, importanciaSelect: "ALTA",
    tipo: true, tipoSelect: "DEFINITIVA",
    texto: "", sedes: [],
    ordenarPor: "Fecha descendente",
    page, size: PAGE_SIZE,
  };
  const res = await fetch(`${BASE}/api/search`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "User-Agent": "lector-normativo-uy (uso personal)" },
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
  try {
    return await searchPage(materia, page);
  } catch (err) {
    if (err instanceof Error && (err as unknown as Record<string,unknown>)["is429"]) {
      console.warn(`  429 en página ${page}. Esperando ${RETRY_WAIT_MS / 1000}s y reintentando...`);
      await new Promise((r) => setTimeout(r, RETRY_WAIT_MS));
      try {
        return await searchPage(materia, page);
      } catch {
        console.error(`  429 persistente. Deteniendo esta materia.`);
        return null;
      }
    }
    throw err;
  }
}

async function main() {
  const db = openDb();
  migrateDb(db);

  let saved = 0;
  let skipped = 0;
  let errors = 0;
  let diagDone = false;
  const seen = new Set<string>();

  for (const materia of MATERIAS) {
    console.log(`\n── ${materia}`);

    const first = await fetchWithRetry(materia, 1);
    if (!first) continue;

    const total = first.total;
    const pages = Math.ceil(total / PAGE_SIZE);
    console.log(`  Total: ${total} sentencias en ${pages} páginas`);

    // Primera vez: imprimir el _source para diagnóstico
    if (!diagDone && first.hits.length > 0) {
      diagDone = true;
      console.log(`\n  ── _source del primer resultado (verificá los nombres de campo) ──`);
      console.log(JSON.stringify(first.hits[0]._source, null, 2));
      console.log(`  ────────────────────────────────────────────────────────────────\n`);
    }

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
        const matter = pick(s, "materia", "nombreMateria", "materiaNombre");
        const iue = pick(s, "iue", "expediente", "ficha", "nroExpediente");

        const redactor = pick(s, "redactor", "nombreRedactor");
        const firmantesRaw = s["firmantes"] ?? s["firmante"] ?? s["magistrados"] ?? s["magistrado"];
        const firmantes = strOf(firmantesRaw);
        const judges = [redactor, firmantes].filter(Boolean).join("; ") || undefined;

        const text = pick(s, "texto", "textoFicha", "textoCompleto", "textFicha", "contenido", "cuerpo");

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
          saveJudgment(db, { court, judgmentNumber, decidedAt, matter, iue, judges, cpp, sourceUrl, text });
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
