import { toggleFavoriteAction } from "@/app/actions";

export function FavoriteButton({ documentId, sectionId, active, what }: { documentId: string; sectionId: string | null; active: boolean; what: string }) {
  return (
    <form action={toggleFavoriteAction} className="inline">
      <input type="hidden" name="documentId" value={documentId} />
      <input type="hidden" name="sectionId" value={sectionId ?? ""} />
      <button
        type="submit"
        aria-pressed={active}
        title={active ? `Quitar ${what} de favoritos` : `Guardar ${what} en favoritos`}
        className={`rounded px-1.5 text-lg leading-none ${active ? "text-accent" : "text-ink-muted hover:text-accent"}`}
      >
        <span aria-hidden="true">{active ? "★" : "☆"}</span>
        <span className="sr-only">{active ? `Quitar ${what} de favoritos` : `Guardar ${what} en favoritos`}</span>
      </button>
    </form>
  );
}
