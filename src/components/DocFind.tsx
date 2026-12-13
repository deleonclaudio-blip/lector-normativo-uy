"use client";

import { useCallback, useEffect, useState } from "react";

/** Buscar dentro de la norma: el servidor resalta, acá se navega entre coincidencias. */
export function DocFind({ query, total }: { query: string; total: number }) {
  const [index, setIndex] = useState(-1);

  const go = useCallback(
    (next: number) => {
      const hits = document.querySelectorAll<HTMLElement>("mark[data-hit]");
      if (!hits.length) return;
      const i = (next + hits.length) % hits.length;
      hits.forEach((h) => h.removeAttribute("data-current"));
      hits[i].setAttribute("data-current", "");
      hits[i].scrollIntoView({ block: "center" });
      setIndex(i);
    },
    [],
  );

  useEffect(() => {
    if (query && total) go(0);
  }, [query, total, go]);

  return (
    <form method="get" role="search" aria-label="Buscar en esta norma" className="flex flex-wrap items-center gap-2">
      <label htmlFor="q-doc" className="sr-only">
        Buscar en esta norma
      </label>
      <input
        id="q-doc"
        name="q"
        type="search"
        defaultValue={query}
        placeholder="Buscar en esta norma…"
        className="min-w-0 flex-1 rounded border border-line bg-surface px-2 py-1 font-mono text-sm text-ink placeholder:text-ink-muted focus:border-accent focus:outline-none"
        onKeyDown={(e) => {
          if (e.key === "Enter" && query && e.currentTarget.value === query && total) {
            e.preventDefault();
            go(index + (e.shiftKey ? -1 : 1));
          }
        }}
      />
      {query && (
        <>
          <span aria-live="polite" className="font-mono text-xs text-ink-muted">
            {total ? `${index + 1}/${total}` : "sin coincidencias"}
          </span>
          <button
            type="button"
            disabled={!total}
            onClick={() => go(index - 1)}
            className="rounded border border-line px-2 py-1 font-mono text-xs text-ink-muted transition-colors hover:border-accent hover:text-accent disabled:opacity-40"
            aria-label="Coincidencia anterior"
          >
            ↑
          </button>
          <button
            type="button"
            disabled={!total}
            onClick={() => go(index + 1)}
            className="rounded border border-line px-2 py-1 font-mono text-xs text-ink-muted transition-colors hover:border-accent hover:text-accent disabled:opacity-40"
            aria-label="Coincidencia siguiente"
          >
            ↓
          </button>
          <a href="?" className="font-mono text-xs text-ink-muted transition-colors hover:text-accent">
            limpiar
          </a>
        </>
      )}
    </form>
  );
}
