"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { forgetPosition, hrefOf, listPositions, type ReadingSpot } from "@/lib/reading";

/** Inicio: las últimas normas leídas, para seguir donde se dejó. Solo las que siguen cargadas. */
export function ContinueReading({ known }: { known: string[] }) {
  const [spots, setSpots] = useState<ReadingSpot[]>([]);
  useEffect(() => {
    const ok = new Set(known);
    const all = listPositions(localStorage);
    for (const s of all) if (!ok.has(s.documentId)) forgetPosition(localStorage, s.documentId); // norma o sentencia borrada
    setSpots(all.filter((s) => ok.has(s.documentId)).slice(0, 5));
  }, [known]);
  if (!spots.length) return null;
  return (
    <section
      aria-labelledby="seguir-leyendo"
      className="rounded-lg border border-line/50 bg-surface/40 px-4 py-3 space-y-2"
      style={{ backdropFilter: "blur(4px)" }}
    >
      <h2
        id="seguir-leyendo"
        className="font-mono text-xs font-bold uppercase tracking-widest"
        style={{ color: "var(--color-cyan, #00d4ff)", opacity: 0.75 }}
      >
        // seguir leyendo
      </h2>
      <ul className="flex flex-wrap gap-2">
        {spots.map((s) => (
          <li key={s.documentId}>
            <Link
              href={hrefOf(s)}
              className="inline-block rounded border border-line bg-surface px-3 py-1.5 font-mono text-xs text-accent transition-colors hover:border-accent hover:bg-accent-soft"
            >
              {s.label}
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
