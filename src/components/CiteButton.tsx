"use client";

import { useState } from "react";

interface Props {
  options: Array<{ label: string; text: string }>;
}

/** Muestra las variantes de cita y las copia al portapapeles. */
export function CiteButton({ options }: Props) {
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState<number | null>(null);

  async function copy(i: number, text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(i);
      setTimeout(() => setCopied((c) => (c === i ? null : c)), 1500);
    } catch {
      setCopied(-1);
    }
  }

  return (
    <div className="relative inline-block">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className="rounded px-1.5 text-sm font-normal text-ink-muted hover:text-accent"
        title="Copiar cita"
      >
        Citar
      </button>
      {open && (
        <div
          role="dialog"
          aria-label="Copiar cita"
          className="absolute right-0 z-20 mt-1 w-[min(28rem,90vw)] space-y-2 rounded border border-line bg-surface p-3 text-left font-sans text-sm font-normal shadow-lg"
          onKeyDown={(e) => e.key === "Escape" && setOpen(false)}
        >
          {options.map((o, i) => (
            <div key={o.label} className="space-y-1">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs uppercase tracking-wide text-ink-muted">{o.label}</span>
                <button type="button" onClick={() => copy(i, o.text)} className="rounded border border-line px-2 py-0.5 text-xs hover:border-accent">
                  {copied === i ? "Copiada ✓" : "Copiar"}
                </button>
              </div>
              <p className="line-clamp-3 font-serif text-ink">{o.text}</p>
            </div>
          ))}
          {copied === -1 && <p role="alert" className="text-xs text-accent">El navegador no permitió copiar: seleccioná el texto a mano.</p>}
          <button type="button" onClick={() => setOpen(false)} className="text-xs text-ink-muted underline">
            Cerrar
          </button>
        </div>
      )}
    </div>
  );
}
