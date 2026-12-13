import { toggleFavoriteAction } from "@/app/actions";

// Nombre fijo y estado en aria-pressed: el lector anuncia «Marcar … como favorito, activado/desactivado»
// y el nombre no cambia bajo el foco al pulsarlo.
export function FavoriteButton({ documentId, sectionId, active, what }: { documentId: string; sectionId: string | null; active: boolean; what: string }) {
  const name = `Marcar ${what} como favorito`;
  return (
    <form action={toggleFavoriteAction} className="inline">
      <input type="hidden" name="documentId" value={documentId} />
      <input type="hidden" name="sectionId" value={sectionId ?? ""} />
      <button
        type="submit"
        aria-pressed={active}
        title={name}
        className={`rounded px-1.5 font-mono text-base leading-none transition-colors ${active ? "text-accent drop-shadow-[0_0_6px_rgba(0,255,65,0.6)]" : "text-ink-muted hover:text-accent"}`}
      >
        <span aria-hidden="true">{active ? "★" : "☆"}</span>
        <span className="sr-only">{name}</span>
      </button>
    </form>
  );
}
