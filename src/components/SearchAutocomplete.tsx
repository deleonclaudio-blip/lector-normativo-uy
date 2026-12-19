"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";

export interface DocEntry {
  id: string;
  title: string;
  shortTitle: string | null;
  number: string | null;
  year: number | null;
}

function matches(doc: DocEntry, q: string): boolean {
  const low = q.toLowerCase();
  return (
    doc.title.toLowerCase().includes(low) ||
    (doc.shortTitle?.toLowerCase().includes(low) ?? false) ||
    (doc.number?.includes(low) ?? false)
  );
}

export function SearchAutocomplete({ docs }: { docs: DocEntry[] }) {
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const [cursor, setCursor] = useState(-1);
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);

  const suggestions = q.trim().length >= 2 ? docs.filter((d) => matches(d, q)).slice(0, 8) : [];

  const submit = (value: string) => {
    if (!value.trim()) return;
    setOpen(false);
    router.push(`/buscar?q=${encodeURIComponent(value.trim())}`);
  };

  const goTo = (doc: DocEntry) => {
    setOpen(false);
    setQ(doc.shortTitle ?? doc.title);
    router.push(`/doc/${doc.id}`);
  };

  return (
    <div className="relative w-full">
      <form
        onSubmit={(e) => { e.preventDefault(); submit(q); }}
        role="search"
        className="flex w-full gap-2"
      >
        <label htmlFor="q-autocomplete" className="sr-only">Buscar en las normas</label>
        <input
          ref={inputRef}
          id="q-autocomplete"
          type="search"
          value={q}
          autoComplete="off"
          placeholder='Palabras, "frase exacta", cpp 266, ley 19.293…'
          className="search-hero min-w-0 flex-1 rounded border bg-surface px-5 py-4 font-mono text-base text-ink placeholder:text-ink-muted transition-all"
          onChange={(e) => { setQ(e.target.value); setOpen(true); setCursor(-1); }}
          onFocus={() => setOpen(true)}
          onBlur={() => setTimeout(() => setOpen(false), 150)}
          onKeyDown={(e) => {
            if (!open || !suggestions.length) return;
            if (e.key === "ArrowDown") { e.preventDefault(); setCursor((c) => Math.min(c + 1, suggestions.length - 1)); }
            else if (e.key === "ArrowUp") { e.preventDefault(); setCursor((c) => Math.max(c - 1, -1)); }
            else if (e.key === "Enter" && cursor >= 0) { e.preventDefault(); goTo(suggestions[cursor]); }
            else if (e.key === "Escape") setOpen(false);
          }}
          role="combobox"
          aria-autocomplete="list"
          aria-expanded={open && suggestions.length > 0}
          aria-controls="ac-list"
        />
        <button
          type="submit"
          className="rounded border border-accent bg-accent-soft px-6 py-4 font-mono text-sm font-semibold uppercase tracking-wider text-accent transition-all hover:bg-accent hover:text-paper hover:shadow-[0_0_12px_rgba(var(--accent-c),0.5)]"
        >
          Buscar
        </button>
      </form>

      {open && suggestions.length > 0 && (
        <ul
          id="ac-list"
          role="listbox"
          className="absolute left-0 right-0 top-full z-50 mt-1 overflow-hidden rounded border bg-surface shadow-[0_8px_32px_rgba(0,0,0,0.6)]"
          style={{ borderColor: "rgba(var(--accent-c),0.2)" }}
        >
          {suggestions.map((doc, i) => (
            <li
              key={doc.id}
              role="option"
              aria-selected={i === cursor}
              onMouseDown={() => goTo(doc)}
              className="flex cursor-pointer items-baseline gap-2 px-4 py-2.5 font-mono text-sm transition-colors"
              style={i === cursor
                ? { background: "rgba(var(--accent-c),0.08)", color: "var(--color-accent)" }
                : { borderTop: i ? "1px solid rgba(var(--accent-c),0.06)" : undefined }}
            >
              <span className="font-semibold truncate" style={{ color: "var(--color-accent)" }}>
                {doc.shortTitle ?? doc.title}
              </span>
              {doc.shortTitle && (
                <span className="shrink truncate text-xs text-ink-muted">{doc.title}</span>
              )}
              {doc.number && (
                <span className="ml-auto shrink-0 text-xs text-ink-muted">{doc.number}/{doc.year}</span>
              )}
            </li>
          ))}
          <li className="border-t px-4 py-2 font-mono text-xs text-ink-muted" style={{ borderColor: "rgba(var(--accent-c),0.06)" }}>
            Enter para buscar «{q}» en el texto de los artículos
          </li>
        </ul>
      )}
    </div>
  );
}
