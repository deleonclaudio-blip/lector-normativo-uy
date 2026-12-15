"use client";

import { useState } from "react";

export function CollapseDerogated({ count }: { count: number }) {
  const [hidden, setHidden] = useState(false);

  if (count === 0) return null;

  const toggle = () => {
    const articles = document.querySelectorAll<HTMLElement>('article[data-vig="derogado"]');
    for (const a of articles) a.style.display = hidden ? "" : "none";
    setHidden((v) => !v);
  };

  return (
    <button
      type="button"
      onClick={toggle}
      title={hidden ? "Mostrar artículos derogados" : "Ocultar artículos derogados"}
      className={[
        "rounded border px-1.5 py-0.5 font-mono text-xs transition-all",
        hidden
          ? "border-accent bg-accent-soft text-accent"
          : "border-line text-ink-muted hover:border-accent hover:text-accent",
      ].join(" ")}
    >
      {hidden ? `derog. ocultos (${count})` : `ocultar derog. (${count})`}
    </button>
  );
}
