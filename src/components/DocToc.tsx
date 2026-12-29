"use client";
import { useEffect, useState } from "react";

export type TocHeading = {
  anchor: string;
  level: string;
  number: string | null;
  heading: string | null;
};

const INDENT: Record<string, number> = { parte: 0, libro: 0, titulo: 1, capitulo: 2, seccion: 3 };

export function DocToc({ headings }: { headings: TocHeading[] }) {
  const [active, setActive] = useState("");

  useEffect(() => {
    if (!headings.length) return;
    const ids = headings.map((h) => h.anchor);

    const update = () => {
      const offset = 110;
      let current = ids[0] ?? "";
      for (const id of ids) {
        const el = document.getElementById(id);
        if (el && el.getBoundingClientRect().top <= offset) current = id;
      }
      setActive(current);
    };

    addEventListener("scroll", update, { passive: true });
    update();
    return () => removeEventListener("scroll", update);
  }, [headings]);

  if (headings.length < 3) return null;

  return (
    <nav
      aria-label="Estructura del documento"
      className="hidden xl:block fixed left-[calc(50%+23rem)] top-[7rem] w-[min(16rem,calc(50vw-24.5rem))] max-h-[calc(100vh-8rem)] overflow-y-auto pb-6"
      style={{ borderLeft: "1px solid rgba(var(--accent-c),0.08)", paddingLeft: "0.625rem" }}
    >
      <span className="block font-mono text-xs uppercase tracking-widest mb-2" style={{ color: "var(--color-accent)", opacity: 0.7 }}>
        // estructura
      </span>
      {headings.map((h) => {
        const isActive = active === h.anchor;
        const indent = INDENT[h.level] ?? 0;
        const label = [h.number, h.heading].filter(Boolean).join(". ") || "—";
        return (
          <a
            key={h.anchor}
            href={`#${h.anchor}`}
            title={label}
            className="block py-1 font-mono leading-snug line-clamp-2 transition-colors hover:opacity-100"
            style={{
              fontSize: "0.75rem",
              paddingLeft: `${indent * 0.6}rem`,
              color: isActive ? "var(--color-accent)" : "var(--color-ink-muted)",
              opacity: isActive ? 1 : 0.8,
              textShadow: isActive ? "0 0 8px rgba(var(--accent-c),0.35)" : "none",
            }}
          >
            {label}
          </a>
        );
      })}
    </nav>
  );
}
