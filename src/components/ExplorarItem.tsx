"use client";
import { useState } from "react";

export type ArticlePreview = {
  number: string | null;
  heading: string | null;
  preview: string;
};

export function ExplorarItem({
  previews,
  children,
}: {
  previews: ArticlePreview[];
  children: React.ReactNode;
}) {
  const [show, setShow] = useState(false);

  if (!previews.length) return <>{children}</>;

  return (
    <div
      className="relative"
      onMouseEnter={() => setShow(true)}
      onMouseLeave={() => setShow(false)}
    >
      {children}
      {show && (
        <div
          className="absolute left-0 right-0 top-full z-50 mt-0.5 rounded border bg-surface/95 backdrop-blur-sm pointer-events-none"
          style={{ borderColor: "rgba(var(--accent-c),0.14)", boxShadow: "0 6px 24px rgba(0,0,0,0.6)" }}
        >
          <ul>
            {previews.map((p, i) => (
              <li
                key={i}
                className="px-3 py-1.5"
                style={{ borderTop: i ? "1px solid rgba(var(--accent-c),0.06)" : undefined }}
              >
                <p className="font-mono leading-none" style={{ fontSize: "0.62rem", color: "var(--color-accent)", opacity: 0.8 }}>
                  Art. {p.number}{p.heading ? ` · ${p.heading}` : ""}
                </p>
                <p className="mt-0.5 font-serif text-ink-muted leading-snug line-clamp-1" style={{ fontSize: "0.68rem" }}>
                  {p.preview}
                </p>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
