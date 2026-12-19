"use client";

import { useOptimistic, useTransition } from "react";
import { toggleFavoriteAction } from "@/app/actions";

// Componente de cliente que llama a la acción: un formulario de servidor por artículo
// pesaba ~1,4 KB cada uno (cientos por norma).
// Nombre fijo y estado en aria-pressed: el lector anuncia «Marcar … como favorito, activado/desactivado»
// y el nombre no cambia bajo el foco al pulsarlo.
export function FavoriteButton({ documentId, sectionId, active, what }: { documentId: string; sectionId: string | null; active: boolean; what: string }) {
  const name = `Marcar ${what} como favorito`;
  const [on, setOn] = useOptimistic(active);
  const [, start] = useTransition();
  return (
    <button
      type="button"
      aria-pressed={on}
      title={name}
      onClick={() =>
        start(async () => {
          setOn(!on);
          const f = new FormData();
          f.set("documentId", documentId);
          f.set("sectionId", sectionId ?? "");
          await toggleFavoriteAction(f);
        })
      }
      className={`rounded px-1.5 font-mono text-base leading-none transition-colors ${on ? "text-accent drop-shadow-[0_0_6px_rgba(var(--accent-c),0.6)]" : "text-ink-muted hover:text-accent"}`}
    >
      <span aria-hidden="true">{on ? "★" : "☆"}</span>
      <span className="sr-only">{name}</span>
    </button>
  );
}
