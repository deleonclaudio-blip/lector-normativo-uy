"use client";

import { useState } from "react";
import type { SectionSnapshot } from "@/lib/sectionHistory";

function diffLines(prev: string, curr: string): Array<{ type: "same" | "removed" | "added"; text: string }> {
  const prevLines = prev.split("\n");
  const currLines = curr.split("\n");
  const result: Array<{ type: "same" | "removed" | "added"; text: string }> = [];
  const currSet = new Set(currLines);
  const prevSet = new Set(prevLines);
  for (const line of prevLines) {
    if (!currSet.has(line)) result.push({ type: "removed", text: line });
    else result.push({ type: "same", text: line });
  }
  for (const line of currLines) {
    if (!prevSet.has(line)) result.push({ type: "added", text: line });
  }
  return result.filter((l) => l.text.trim());
}

export function SectionHistory({
  snapshots,
  currentText,
}: {
  snapshots: SectionSnapshot[];
  currentText: string | null;
}) {
  const [open, setOpen] = useState(false);
  const [idx, setIdx] = useState(0);

  if (!snapshots.length) return null;

  const snap = snapshots[idx];
  const diff = currentText != null && snap.text != null ? diffLines(snap.text, currentText) : null;
  const date = new Date(snap.savedAt).toLocaleDateString("es-UY", { day: "numeric", month: "short", year: "numeric" });

  return (
    <div className="mt-2">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="font-mono text-xs text-ink-muted transition-colors hover:text-accent"
      >
        {open ? "▲ ocultar historial" : `▼ ver versión anterior (${snapshots.length})`}
      </button>

      {open && (
        <div
          className="mt-2 rounded border px-3 py-2 font-mono text-xs space-y-2"
          style={{ borderColor: "rgba(var(--accent-c),0.15)", background: "var(--color-surface)" }}
        >
          <div className="flex items-center gap-2">
            <span style={{ color: "var(--color-accent)", opacity: 0.6 }}>// versión previa · {date}</span>
            {snapshots.length > 1 && (
              <span className="ml-auto flex gap-1">
                <button
                  type="button"
                  disabled={idx === 0}
                  onClick={() => setIdx((i) => i - 1)}
                  className="rounded border border-line px-1.5 py-0.5 text-ink-muted hover:border-accent hover:text-accent disabled:opacity-30"
                >
                  ←
                </button>
                <span className="px-1 text-ink-muted">{idx + 1}/{snapshots.length}</span>
                <button
                  type="button"
                  disabled={idx === snapshots.length - 1}
                  onClick={() => setIdx((i) => i + 1)}
                  className="rounded border border-line px-1.5 py-0.5 text-ink-muted hover:border-accent hover:text-accent disabled:opacity-30"
                >
                  →
                </button>
              </span>
            )}
          </div>

          {diff ? (
            <div className="space-y-0.5 font-serif text-sm leading-relaxed">
              {diff.map((line, i) =>
                line.type === "same" ? null : (
                  <p
                    key={i}
                    className="rounded px-1"
                    style={
                      line.type === "removed"
                        ? { background: "rgba(255,80,80,0.08)", color: "var(--color-vig-derogado-text)", textDecoration: "line-through" }
                        : { background: "rgba(var(--accent-c),0.06)", color: "var(--color-accent)" }
                    }
                  >
                    {line.type === "removed" ? "−" : "+"} {line.text}
                  </p>
                ),
              )}
              {diff.every((l) => l.type === "same") && (
                <p className="text-ink-muted">// Solo cambiaron las notas IMPO, no el texto del artículo.</p>
              )}
            </div>
          ) : (
            <p className="font-serif text-sm text-ink whitespace-pre-wrap leading-relaxed">{snap.text ?? "— sin texto —"}</p>
          )}

          {snap.sourceNotes && snap.sourceNotes !== snapshots[0]?.sourceNotes && (
            <details className="mt-1">
              <summary className="cursor-pointer text-ink-muted hover:text-accent">// notas IMPO anteriores</summary>
              <p className="mt-1 text-ink-muted whitespace-pre-wrap">{snap.sourceNotes}</p>
            </details>
          )}
        </div>
      )}
    </div>
  );
}
