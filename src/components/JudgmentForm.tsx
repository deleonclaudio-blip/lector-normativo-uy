"use client";

import { useActionState, useRef, useState, useTransition, type FormEvent } from "react";
import { importJudgmentAction, importJudgmentPdfAction, saveJudgmentAction, type ActionState } from "@/app/actions";
import type { ImportResult } from "@/lib/judgmentImport";
import { submitWithoutReset } from "@/lib/forms";
import { extractJudgmentMeta, reflowPdfLines } from "@/lib/judgmentText";
import { detectarTipo } from "@/lib/judgmentType";

export interface JudgmentFormValues {
  documentId?: string;
  court: string;
  judgmentNumber: string;
  decidedAt: string;
  matter: string;
  iue: string;
  judges: string;
  /** "2017", "1980" o "" (sin indicar) */
  cpp: string;
  /** "definitiva", "interlocutoria" o "" (sin indicar) */
  judgmentType: string;
  /** resumen o sumario, p. ej. el de la BJN */
  summary: string;
  sourceUrl: string;
  text: string;
}

const input = "w-full rounded border border-line bg-surface px-3 py-2 font-mono text-sm text-ink placeholder:text-ink-muted focus:border-accent focus:outline-none";
const label = "font-mono text-xs uppercase tracking-widest text-ink-muted";

type Field = Exclude<keyof JudgmentFormValues, "documentId">;
const META_FIELDS: Field[] = ["court", "judgmentNumber", "decidedAt", "iue", "matter", "judgmentType", "cpp", "judges"];
const FIELD_NAMES: Record<Field, string> = {
  court: "sede",
  judgmentNumber: "número",
  decidedAt: "fecha",
  iue: "IUE",
  matter: "materia",
  cpp: "código procesal",
  judgmentType: "tipo",
  summary: "resumen",
  judges: "redactor",
  sourceUrl: "enlace",
  text: "texto",
};

const CPP_LABEL: Record<string, string> = { "2017": "el CPP de 2017", "1980": "el CPP de 1980" };
const cppNotice = (cpp: string, why?: string) =>
  `Sugerí ${CPP_LABEL[cpp]}${why ? ` por: ${why}` : ""}. Es una pista, no una certeza: confirmalo.`;

const listOf = (names: string[]) =>
  names.length <= 1 ? names.join("") : `${names.slice(0, -1).join(", ")} y ${names.at(-1)}`;

interface Report {
  tone: "info" | "error";
  message: string;
  pdfUrl?: string;
}

export function JudgmentForm({ values }: { values?: JudgmentFormValues }) {
  const [state, action, pending] = useActionState<ActionState, FormData>(saveJudgmentAction, { ok: false });
  // Controlados: si el guardado falla (p. ej., sentencia duplicada), React reinicia el formulario
  // y se perdería el texto pegado.
  const [v, setV] = useState<JudgmentFormValues>(
    values ?? { court: "", judgmentNumber: "", decidedAt: "", matter: "", iue: "", judges: "", cpp: "", judgmentType: "", summary: "", sourceUrl: "", text: "" },
  );
  // campos completados automáticamente y no tocados después: un análisis posterior puede corregirlos
  const [auto, setAuto] = useState<Set<Field>>(new Set());
  // lo último que se ve: una importación termina después de un await y no debe pisar lo tipeado mientras tanto
  const latest = useRef({ v, auto });
  latest.current = { v, auto };
  const [report, setReport] = useState<Report | null>(null);
  // el texto del formulario viene de un PDF que no se leyó entero: se avisa también al guardar
  const [partial, setPartial] = useState<ImportResult["partial"]>();
  const [url, setUrl] = useState("");
  const [importing, startImport] = useTransition();
  const bind = (k: Field) => ({
    name: k,
    value: v[k],
    onChange: (e: { target: { value: string } }) => {
      setV((old) => ({ ...old, [k]: e.target.value }));
      if (k === "text" && !e.target.value.trim()) setPartial(undefined);
      setAuto((old) => (old.has(k) ? new Set([...old].filter((f) => f !== k)) : old));
    },
  });

  /** Completa los campos vacíos (o puestos automáticamente) y devuelve cuáles cambió. */
  function fill(found: Partial<Record<Field, string | undefined>>): Field[] {
    const { v: now, auto: nowAuto } = latest.current;
    const changed: Field[] = [];
    const next = { ...now };
    const nextAuto = new Set(nowAuto);
    for (const [k, value] of Object.entries(found) as [Field, string | undefined][]) {
      if (!value || next[k] === value) continue;
      if (next[k] && !nowAuto.has(k)) continue; // lo escribió el usuario: no se pisa
      next[k] = value;
      nextAuto.add(k);
      changed.push(k);
    }
    latest.current = { v: next, auto: nextAuto };
    setV(next);
    setAuto(nextAuto);
    return changed;
  }

  /** El tipo, con el número y la fecha que van a quedar en el formulario. */
  const tipoDe = (text: string | undefined, meta: { judgmentNumber?: string; decidedAt?: string }) => {
    const { v: now } = latest.current;
    return (text && detectarTipo(now.judgmentNumber || meta.judgmentNumber || "", now.decidedAt || meta.decidedAt || "", text)) || undefined;
  };

  function analyzeText() {
    if (!v.text.trim()) {
      setReport({ tone: "error", message: "Primero pegá el texto de la sentencia." });
      return;
    }
    const { text, joined } = reflowPdfLines(v.text);
    const { cppWhy, ...meta } = extractJudgmentMeta(text);
    if (joined) {
      // el usuario pidió ordenar este texto: se reemplaza aunque lo haya pegado él
      latest.current = { ...latest.current, v: { ...latest.current.v, text } };
      setV((old) => ({ ...old, text }));
    }
    const changed = fill({ ...meta, judgmentType: tipoDe(text, meta) });
    const metaChanged = META_FIELDS.filter((f) => changed.includes(f)); // en el orden del formulario
    const parts: string[] = [];
    if (metaChanged.length) parts.push(`Completé ${listOf(metaChanged.map((f) => FIELD_NAMES[f]))}.`);
    if (changed.includes("cpp")) parts.push(cppNotice(meta.cpp!, cppWhy));
    if (joined) parts.push(`Uní ${joined} renglones cortados del PDF en párrafos.`);
    const missing = META_FIELDS.slice(0, 3).filter((f) => !latest.current.v[f]);
    if (missing.length) parts.push(`No encontré ${listOf(missing.map((f) => FIELD_NAMES[f]))}: completalos a mano.`);
    if (!parts.length) parts.push("No encontré datos nuevos en el texto.");
    else if (metaChanged.length) parts.push("Revisalos antes de guardar.");
    setReport({ tone: "info", message: parts.join(" ") });
  }

  function applyImport(r: ImportResult) {
    if (!r.ok || !r.values) {
      setReport({ tone: "error", message: r.error ?? "No se pudo importar." });
      return;
    }
    const { text, cppWhy, ...meta } = r.values;
    const hadText = Boolean(latest.current.v.text.trim());
    const changed = fill({ ...meta, judgmentType: tipoDe(text, meta), text: hadText ? undefined : text });
    const filled = META_FIELDS.filter((f) => changed.includes(f)).map((f) => FIELD_NAMES[f]);
    if (changed.includes("text")) {
      filled.push("el texto");
      setPartial(r.partial);
    }
    setReport({
      tone: "info",
      message: [
        filled.length ? `Completé ${listOf(filled)}.` : "",
        changed.includes("cpp") && meta.cpp ? cppNotice(meta.cpp, cppWhy) : "",
        text && hadText ? "«Texto» ya tenía contenido: no lo reemplacé (borralo y volvé a importar si querés el del PDF)." : "",
        r.notice ?? "",
      ]
        .filter(Boolean)
        .join(" "),
      pdfUrl: r.pdfUrl,
    });
  }

  function importUrl(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    startImport(async () => applyImport(await importJudgmentAction(url)));
  }

  function importPdf(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const file = fd.get("pdf");
    if (!(file instanceof File) || !file.size) {
      setReport({ tone: "error", message: "Elegí un archivo PDF." });
      return;
    }
    if (file.size > 15 * 1024 * 1024) {
      setReport({ tone: "error", message: "El PDF es demasiado grande (más de 15 MB)." });
      return;
    }
    startImport(async () => applyImport(await importJudgmentPdfAction(fd)));
  }

  return (
    <div className="space-y-6">
      {!v.documentId && (
        <form onSubmit={importUrl} className="space-y-3 rounded border border-line bg-surface p-4" aria-labelledby="j-import-title">
          <h2 id="j-import-title" className="font-mono text-xs font-bold uppercase tracking-widest text-cyan">
            // importar desde enlace
          </h2>
          <p id="j-import-help" className="font-mono text-xs text-ink-muted">
            Sentencias de casación del Poder Judicial, un PDF del Poder Judicial o la Base de Jurisprudencia Nacional. Trae
            los datos y el texto y los deja en el formulario para que los revises; no guarda nada solo.
          </p>
          <div className="flex flex-wrap gap-2">
            <label htmlFor="j-import-url" className="sr-only">
              Enlace de la sentencia
            </label>
            <input
              id="j-import-url"
              type="url"
              required
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              aria-describedby="j-import-help"
              placeholder="https://www.poderjudicial.gub.uy/sentencias-de-casacion/…"
              className={`${input} min-w-0 flex-1`}
            />
            <button
              type="submit"
              disabled={importing}
              className="rounded border border-accent px-4 py-2 font-mono text-xs uppercase tracking-widest text-accent transition-colors hover:bg-accent hover:text-paper disabled:opacity-60"
            >
              {importing ? "trayendo…" : "traer datos"}
            </button>
          </div>
        </form>
      )}
      {!v.documentId && (
        <form onSubmit={importPdf} className="space-y-3 rounded border border-line bg-surface p-4" aria-labelledby="j-pdf-title">
          <h2 id="j-pdf-title" className="font-mono text-xs font-bold uppercase tracking-widest text-cyan">
            // leer PDF
          </h2>
          <div className="flex flex-wrap items-center gap-2">
            <label htmlFor="j-pdf" className={label}>
              PDF de la sentencia
            </label>
            <input id="j-pdf" name="pdf" type="file" accept="application/pdf,.pdf" className="min-w-0 flex-1 font-mono text-sm text-ink-muted" />
            <button
              type="submit"
              disabled={importing}
              className="rounded border border-accent px-4 py-2 font-mono text-xs uppercase tracking-widest text-accent transition-colors hover:bg-accent hover:text-paper disabled:opacity-60"
            >
              {importing ? "leyendo…" : "leer PDF"}
            </button>
          </div>
        </form>
      )}
      <div role="status" aria-live="polite">
        {report && (
          <div className={`rounded border p-3 font-mono text-xs ${report.tone === "error" ? "border-accent bg-accent-soft text-accent" : "border-line bg-surface text-ink"}`}>
            <p>{report.message}</p>
            {report.pdfUrl && (
              <p className="mt-1">
                <a href={report.pdfUrl} target="_blank" rel="noreferrer" className="text-cyan underline hover:text-accent">
                  abrir PDF de la sentencia ↗
                </a>
              </p>
            )}
          </div>
        )}
      </div>
      <form onSubmit={submitWithoutReset(action)} className="space-y-4">
        {v.documentId && <input type="hidden" name="documentId" value={v.documentId} />}
        {auto.has("judgmentType") && <input type="hidden" name="judgmentTypeAuto" value="1" />}
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1 sm:col-span-2">
            <label htmlFor="j-court" className={label}>
              sede <span className="text-accent">*</span>
            </label>
            <input id="j-court" {...bind("court")} required placeholder="SCJ, TAP 1°, JLP 3° turno…" className={input} />
          </div>
          <div className="space-y-1">
            <label htmlFor="j-num" className={label}>
              número <span className="text-accent">*</span>
            </label>
            <input id="j-num" {...bind("judgmentNumber")} required placeholder="123/2025" className={input} />
          </div>
          <div className="space-y-1">
            <label htmlFor="j-date" className={label}>
              fecha <span className="text-accent">*</span>
            </label>
            <input id="j-date" {...bind("decidedAt")} type="date" required className={input} />
          </div>
          <div className="space-y-1">
            <label htmlFor="j-iue" className={label}>
              IUE
            </label>
            <input id="j-iue" {...bind("iue")} placeholder="2-12345/2024" className={input} />
          </div>
          <div className="space-y-1">
            <label htmlFor="j-matter" className={label}>
              materia
            </label>
            <input id="j-matter" {...bind("matter")} placeholder="Penal" className={input} />
          </div>
          <div className="space-y-1">
            <label htmlFor="j-type" className={label}>
              tipo
            </label>
            <select id="j-type" {...bind("judgmentType")} aria-describedby={auto.has("judgmentType") ? "j-type-help" : undefined} className={input}>
              <option value="">Sin determinar</option>
              <option value="definitiva">Definitiva</option>
              <option value="interlocutoria">Interlocutoria</option>
            </select>
            {auto.has("judgmentType") && <p id="j-type-help" className="font-mono text-xs text-ink-muted">Detectada automáticamente en el texto: confirmala.</p>}
          </div>
          <div className="space-y-1">
            <label htmlFor="j-cpp" className={label}>
              código procesal de la causa
            </label>
            <select id="j-cpp" {...bind("cpp")} aria-describedby="j-cpp-help" className={input}>
              <option value="">Sin indicar</option>
              <option value="2017">CPP de 2017 (Ley 19.293)</option>
              <option value="1980">CPP de 1980 (Decreto-Ley 15.032)</option>
            </select>
            <p id="j-cpp-help" className="font-mono text-xs text-ink-muted">
              Rigen los dos: el de 2017 para las causas desde ese año, el de 1980 para las anteriores. Decide a cuál van las citas al «CPP» a secas; sin indicar, al de 2017.
            </p>
          </div>
          <div className="space-y-1 sm:col-span-2">
            <label htmlFor="j-judges" className={label}>
              integración / redactor
            </label>
            <input id="j-judges" {...bind("judges")} className={input} />
          </div>
          <div className="space-y-1 sm:col-span-2">
            <label htmlFor="j-summary" className={label}>
              resumen
            </label>
            <textarea id="j-summary" {...bind("summary")} rows={4} aria-describedby="j-summary-help" className={input} />
            <p id="j-summary-help" className="font-mono text-xs text-ink-muted">
              Opcional: el resumen o sumario de la BJN, o uno propio. Se muestra arriba del texto y entra en la búsqueda.
            </p>
          </div>
          <div className="space-y-1 sm:col-span-2">
            <label htmlFor="j-url" className={label}>
              enlace a la fuente
            </label>
            <input id="j-url" {...bind("sourceUrl")} type="url" placeholder="https://bjn.poderjudicial.gub.uy/…" className={input} />
          </div>
        </div>
        <div className="space-y-1">
          <label htmlFor="j-text" className={label}>
            texto <span className="text-accent">*</span>
          </label>
          <p id="j-text-help" className="font-mono text-xs text-ink-muted">
            Pegalo tal cual: cada salto de línea se toma como un párrafo. Si viene de un PDF, «Completar desde el texto» une
            los renglones cortados y busca sede, número, fecha, IUE y redactor.
          </p>
          <textarea
            id="j-text"
            {...bind("text")}
            required
            rows={14}
            aria-describedby="j-text-help"
            className={`${input} font-serif leading-relaxed`}
          />
          <button
            type="button"
            onClick={analyzeText}
            className="mt-1 rounded border border-line px-3 py-1.5 font-mono text-xs uppercase tracking-widest text-ink-muted transition-colors hover:border-accent hover:text-accent"
          >
            completar desde el texto
          </button>
        </div>
        {state.error && (
          <p role="alert" className="rounded border border-accent bg-accent-soft p-3 font-mono text-xs text-accent">
            {state.error}
          </p>
        )}
        {partial && (
          <div role="alert" className="rounded border border-accent bg-accent-soft p-3 font-mono text-xs text-accent">
            <p>
              <strong>Texto incompleto:</strong> leí {partial.read} de las {partial.total} páginas del PDF. {partial.total - partial.read === 1 ? `Falta la página ${partial.total}` : `Faltan las páginas ${partial.read + 1} a ${partial.total}`}: si
              guardás así, la sentencia queda sin esa parte. Copiala del PDF y pegala al final del texto.
            </p>
            <button type="button" onClick={() => setPartial(undefined)} className="mt-2 underline hover:text-cyan">
              Ya agregué lo que faltaba
            </button>
          </div>
        )}
        <button
          type="submit"
          disabled={pending}
          className="rounded border border-accent px-4 py-2 font-mono text-xs uppercase tracking-widest text-accent transition-colors hover:bg-accent hover:text-paper disabled:opacity-60"
        >
          {pending ? "guardando…" : v.documentId ? "guardar cambios" : partial ? "guardar texto incompleto" : "guardar sentencia"}
        </button>
      </form>
    </div>
  );
}
