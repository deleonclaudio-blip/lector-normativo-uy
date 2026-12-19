"use client";

import { useCallback, useRef, useState } from "react";

export function ArticleFilter() {
  const [active, setActive] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const apply = useCallback((text: string) => {
    const articles = document.querySelectorAll<HTMLElement>("article[id][data-label]");
    const norm = text.trim().toLowerCase();
    if (!norm) {
      articles.forEach((a) => (a.style.display = ""));
      return;
    }
    articles.forEach((a) => {
      const label = (a.dataset.label ?? "").toLowerCase();
      const body = (a.textContent ?? "").toLowerCase();
      a.style.display = label.includes(norm) || body.includes(norm) ? "" : "none";
    });
  }, []);

  const open = () => {
    setActive(true);
    setTimeout(() => inputRef.current?.focus(), 40);
  };

  const close = () => {
    apply("");
    setActive(false);
  };

  if (!active) {
    return (
      <button
        type="button"
        onClick={open}
        title="Filtrar artículos en tiempo real"
        className="rounded border border-line px-2 py-1 font-mono text-xs text-ink-muted transition-all hover:border-accent hover:text-accent"
        aria-label="Filtrar artículos"
      >
        ≡
      </button>
    );
  }

  return (
    <div className="flex items-center gap-1 min-w-0">
      <input
        ref={inputRef}
        type="search"
        onChange={(e) => apply(e.target.value)}
        onKeyDown={(e) => { if (e.key === "Escape") close(); }}
        placeholder="Filtrar artículos…"
        className="w-36 rounded border border-accent bg-surface px-2 py-1 font-mono text-sm text-ink placeholder:text-ink-muted focus:outline-none focus:shadow-[0_0_0_1px_rgba(var(--accent-c),0.2)]"
        aria-label="Filtrar artículos por texto o número"
      />
      <button
        type="button"
        onClick={close}
        className="rounded border border-line px-1.5 py-1 font-mono text-xs text-ink-muted transition-colors hover:border-accent hover:text-accent"
        aria-label="Quitar filtro"
      >
        ✕
      </button>
    </div>
  );
}
