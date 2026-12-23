"use client";

import type { Metadata } from "next";
import Link from "next/link";
import { useActionState, useState } from "react";
import { importNormAction, type ImportNormResult } from "@/app/actions";

// metadata can't be exported from a "use client" page; set it in a parent or use generateMetadata
// We keep this as a client component for progressive feedback.

const initial: ImportNormResult = { ok: false };

export default function ImportarPage() {
  const [url, setUrl] = useState("");
  const [result, dispatch, pending] = useActionState(
    async (_prev: ImportNormResult, formData: FormData) => {
      const u = formData.get("url");
      return importNormAction(typeof u === "string" ? u.trim() : "");
    },
    initial,
  );

  return (
    <div className="mx-auto max-w-reading space-y-6">
      {/* Header HUD */}
      <div className="flex items-center gap-2 border-b border-line pb-4">
        <span className="font-mono text-xs opacity-40" style={{ color: "var(--color-accent)" }}>//</span>
        <h1 className="font-mono text-lg font-bold uppercase tracking-widest" style={{ color: "var(--color-accent)" }}>
          Importar norma
        </h1>
      </div>

      <div className="rounded border border-line bg-surface px-4 py-4 space-y-3">
        <p className="font-mono text-xs text-ink-muted leading-relaxed">
          Pegá la URL de una norma en{" "}
          <a href="https://www.impo.com.uy" target="_blank" rel="noreferrer" className="text-accent underline hover:no-underline">
            impo.com.uy
          </a>
          {" "}para agregarla o actualizarla en tu biblioteca.
        </p>
        <p className="font-mono text-xs opacity-60" style={{ color: "var(--color-cyan)" }}>
          Ejemplo: https://www.impo.com.uy/bases/leyes/19889-2020
        </p>
        <p className="font-mono text-xs text-ink-muted">
          <Link href="/importar/lote" className="text-accent underline hover:no-underline">
            Carga en lote
          </Link>
          : tratados de derechos humanos, extradición y cooperación penal, y las leyes más citadas en tus sentencias.
        </p>

        <form action={dispatch} className="space-y-3">
          <label htmlFor="url-input" className="block font-mono text-xs uppercase tracking-wide text-ink-muted">
            URL de IMPO
          </label>
          <div className="flex gap-2">
            <input
              id="url-input"
              name="url"
              type="url"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="https://www.impo.com.uy/bases/…"
              required
              className="min-w-0 flex-1 rounded border border-line bg-paper px-3 py-2 font-mono text-sm text-ink placeholder:text-ink-muted focus:border-accent focus:outline-none focus:shadow-[0_0_0_1px_rgba(var(--accent-c),0.2)] transition-all"
            />
            <button
              type="submit"
              disabled={pending || !url.trim()}
              className="rounded border border-accent bg-accent-soft px-4 py-2 font-mono text-xs font-semibold uppercase tracking-wider text-accent transition-all hover:bg-accent hover:text-paper disabled:opacity-40 disabled:cursor-not-allowed"
            >
              {pending ? "Importando…" : "Importar"}
            </button>
          </div>
        </form>
      </div>

      {/* Resultado */}
      {result.ok && result.title && (
        <div className="rounded border px-4 py-4 space-y-2 font-mono text-sm"
             style={{ borderColor: "rgba(var(--accent-c),0.3)", background: "rgba(var(--accent-c),0.04)" }}>
          <p className="font-bold" style={{ color: "var(--color-accent)" }}>
            {result.created ? "✓ Importada:" : "✓ Actualizada:"} {result.title}
          </p>
          <ul className="text-xs text-ink-muted space-y-0.5">
            <li>Artículos nuevos: <span className="text-ink">{result.sectionsAdded}</span></li>
            <li>Con cambios: <span className="text-ink">{result.sectionsChanged}</span></li>
            {(result.sectionsMissing ?? 0) > 0 && (
              <li>Ya no están en IMPO: <span className="text-ink">{result.sectionsMissing}</span></li>
            )}
            {result.changedWithNotes && result.changedWithNotes.length > 0 && (
              <li className="font-semibold" style={{ color: "var(--color-vig-parcial-text)" }}>
                Artículos con notas tuyas que cambiaron: {result.changedWithNotes.join(", ")}
              </li>
            )}
          </ul>
          {result.documentId && (
            <Link
              href={`/doc/${result.documentId}`}
              className="inline-block mt-1 text-xs text-accent underline hover:no-underline"
            >
              Ir a la norma →
            </Link>
          )}
        </div>
      )}

      {result !== initial && !result.ok && result.error && (
        <div className="rounded border px-4 py-3 font-mono text-sm"
             style={{ borderColor: "rgba(220,38,38,0.3)", background: "rgba(220,38,38,0.05)", color: "#f87171" }}>
          <span className="opacity-60">// error: </span>{result.error}
        </div>
      )}
    </div>
  );
}
