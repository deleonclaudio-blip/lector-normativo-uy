"use client";

import { useId, useState, type ReactNode } from "react";

/**
 * Rama del índice: botón para desplegar y, al lado, el enlace a la división.
 * (Un enlace dentro de <summary> son dos controles anidados: el teclado y los lectores de pantalla los confunden.)
 */
export function TreeBranch({ name, link, defaultOpen, children }: { name: string; link: ReactNode; defaultOpen: boolean; children: ReactNode }) {
  const [open, setOpen] = useState(defaultOpen);
  const id = useId();
  return (
    <>
      <div className="flex items-baseline gap-1">
        <button
          type="button"
          aria-expanded={open}
          aria-controls={id}
          aria-label={`${open ? "Plegar" : "Desplegar"} ${name}`}
          onClick={() => setOpen((o) => !o)}
          className="w-5 shrink-0 font-mono text-xs text-ink-muted transition-colors hover:text-accent"
        >
          <span aria-hidden="true">{open ? "▾" : "▸"}</span>
        </button>
        {link}
      </div>
      <div id={id} hidden={!open}>
        {children}
      </div>
    </>
  );
}
