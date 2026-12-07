"use client";

import { useState, type ReactNode } from "react";

/**
 * <details> que decide si arranca abierto solo la primera vez. Si el servidor vuelve a pintar la página
 * (tras una acción) no lo cierra ni lo abre por su cuenta: queda como lo dejó el usuario.
 */
export function Disclosure({ defaultOpen = false, summary, className, children }: { defaultOpen?: boolean; summary: ReactNode; className?: string; children: ReactNode }) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <details className={className} open={open} onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary className="cursor-pointer text-ink-muted">{summary}</summary>
      {children}
    </details>
  );
}
