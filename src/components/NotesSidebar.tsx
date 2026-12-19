"use client";
import { useState } from "react";

export type NoteSummary = {
  id: string;
  kind: string;
  body: string;
  sectionId: string | null;
  sectionLabel: string;
  anchor: string | null;
};

export function NotesSidebar({ notes }: { notes: NoteSummary[] }) {
  const [open, setOpen] = useState(false);
  if (notes.length === 0) return null;

  return (
    <div className="fixed left-2 top-[7rem] z-20 hidden xl:block">
      {!open ? (
        <button
          onClick={() => setOpen(true)}
          className="flex flex-col items-center gap-1 rounded border border-line bg-surface px-2 py-2 font-mono text-xs hover:border-accent/30 hover:text-accent transition-colors"
          title="Ver notas del documento"
          aria-label={`Ver ${notes.length} nota${notes.length !== 1 ? "s" : ""}`}
        >
          <span style={{ color: "var(--color-accent)" }}>✎</span>
          <span className="text-[0.65rem] font-bold text-ink">{notes.length}</span>
        </button>
      ) : (
        <aside
          className="w-52 max-h-[70vh] overflow-y-auto rounded border bg-surface shadow-xl"
          style={{ borderColor: "rgba(var(--accent-c),0.18)" }}
          aria-label="Panel de notas"
        >
          <div className="sticky top-0 flex items-center justify-between border-b border-line bg-surface px-3 py-2">
            <span className="font-mono text-xs font-bold uppercase tracking-widest" style={{ color: "var(--color-accent)" }}>
              Notas · {notes.length}
            </span>
            <button
              onClick={() => setOpen(false)}
              className="font-mono text-xs text-ink-muted hover:text-accent transition-colors"
              aria-label="Cerrar panel de notas"
            >
              ✕
            </button>
          </div>
          <ul className="divide-y divide-line">
            {notes.map((n) => (
              <li key={n.id} className="px-3 py-2 space-y-1">
                {n.anchor ? (
                  <button
                    onClick={() =>
                      document
                        .getElementById(n.anchor!)
                        ?.scrollIntoView({ behavior: "smooth", block: "start" })
                    }
                    className="block font-mono text-[0.6rem] uppercase tracking-widest hover:underline text-left transition-colors"
                    style={{ color: "var(--color-accent)" }}
                  >
                    {n.sectionLabel}
                  </button>
                ) : (
                  <span className="block font-mono text-[0.6rem] uppercase tracking-widest text-ink-muted">
                    {n.sectionLabel}
                  </span>
                )}
                <p className="font-serif text-xs text-ink leading-snug line-clamp-3">{n.body}</p>
              </li>
            ))}
          </ul>
        </aside>
      )}
    </div>
  );
}
