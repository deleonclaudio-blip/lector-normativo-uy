"use client";

import { useEffect, useState } from "react";

import { FONT_DEFAULT, FONT_KEY, FONT_STEPS } from "@/lib/fontSize";

function apply(i: number) {
  document.documentElement.style.setProperty("--text-reading", `${FONT_STEPS[i]}rem`);
}

export function FontSize() {
  const [step, setStep] = useState<number | null>(null);

  useEffect(() => {
    const raw = localStorage.getItem(FONT_KEY);
    const saved = raw === null ? NaN : Number(raw);
    setStep(Number.isInteger(saved) && saved >= 0 && saved < FONT_STEPS.length ? saved : FONT_DEFAULT);
  }, []);

  function change(delta: number) {
    const next = Math.min(FONT_STEPS.length - 1, Math.max(0, (step ?? FONT_DEFAULT) + delta));
    setStep(next);
    apply(next);
    localStorage.setItem(FONT_KEY, String(next));
  }

  const s = step ?? FONT_DEFAULT;
  return (
    <div role="group" aria-label="Tamaño del texto" className="flex items-center gap-1">
      <button
        type="button"
        onClick={() => change(-1)}
        disabled={s === 0}
        className="rounded border border-line px-2 py-1 font-mono text-xs uppercase tracking-widest text-ink-muted transition-colors hover:border-accent hover:text-accent disabled:opacity-40"
      >
        A−<span className="sr-only"> (achicar texto)</span>
      </button>
      <button
        type="button"
        onClick={() => change(1)}
        disabled={s === FONT_STEPS.length - 1}
        className="rounded border border-line px-2 py-1 font-mono text-sm text-ink-muted transition-colors hover:border-accent hover:text-accent disabled:opacity-40"
      >
        A+<span className="sr-only"> (agrandar texto)</span>
      </button>
    </div>
  );
}
