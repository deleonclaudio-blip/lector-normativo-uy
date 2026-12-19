"use client";

import { useState } from "react";
import { citeOptionsAction } from "@/app/actions";
import type { CiteOption } from "@/lib/cite";

interface Props {
  documentId: string;
  sectionId: string | null;
}

/** Muestra las variantes de cita y las copia al portapapeles. Se piden al abrir: no viajan con cada artículo. */
export function CiteButton({ documentId, sectionId }: Props) {
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState<number | null>(null);
  const [options, setOptions] = useState<CiteOption[] | null>(null);
  const [failed, setFailed] = useState(false);

  function toggle() {
    setOpen((o) => !o);
    if (options || open) return;
    setFailed(false);
    citeOptionsAction(documentId, sectionId)
      .then(setOptions)
      .catch(() => setFailed(true));
  }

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
        onClick={toggle}
        className="font-mono text-xs uppercase tracking-widest text-ink-muted transition-colors hover:text-cyan"
        title="Copiar cita"
      >
        [citar]
      </button>
      {open && (
        <div
          role="dialog"
          aria-label="Copiar cita"
          className="absolute right-0 z-20 mt-1 w-[min(28rem,90vw)] space-y-3 rounded border border-line bg-surface p-3 text-left shadow-lg"
          onKeyDown={(e) => e.key === "Escape" && setOpen(false)}
        >
          {!options && !failed && <p className="font-mono text-xs text-ink-muted">Preparando la cita…</p>}
          {failed && (
            <p role="alert" className="font-mono text-xs text-accent">
              No se pudo preparar la cita. Probá de nuevo.
            </p>
          )}
          {options?.map((o, i) => (
            <div key={o.label} className="space-y-1">
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-xs uppercase tracking-widest text-cyan">{o.label}</span>
                <button
                  type="button"
                  onClick={() => copy(i, o.text)}
                  className="rounded border border-line px-2 py-0.5 font-mono text-xs uppercase tracking-widest text-ink-muted transition-colors hover:border-accent hover:text-accent"
                >
                  {copied === i ? "copiada ✓" : "copiar"}
                </button>
              </div>
              <p className="line-clamp-3 font-serif text-sm text-ink">{o.text}</p>
            </div>
          ))}
          {copied === -1 && (
            <p role="alert" className="font-mono text-xs text-accent">
              El navegador no permitió copiar: seleccioná el texto a mano.
            </p>
          )}
          <button
            type="button"
            onClick={() => setOpen(false)}
            className="font-mono text-xs text-ink-muted transition-colors hover:text-ink"
          >
            cerrar
          </button>
        </div>
      )}
    </div>
  );
}
