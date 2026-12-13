import { deleteNoteAction } from "@/app/actions";
import { NOTE_KIND_LABEL, isNoteKind } from "@/lib/annotations";
import { NoteEditor } from "./NoteEditor";

const KIND_COLOR: Record<string, string> = {
  nota: "var(--color-cyan)",
  docencia: "var(--color-accent)",
  revisar: "#ff6b35",
};

export function NoteItem({ note }: { note: { id: string; documentId: string; sectionId: string | null; kind: string; body: string } }) {
  const color = KIND_COLOR[note.kind] ?? "var(--color-line)";
  return (
    <div
      className="rounded bg-surface px-3 py-2.5 space-y-2"
      style={{ borderLeft: `3px solid ${color}` }}
    >
      <p className="font-mono text-xs font-bold uppercase tracking-widest" style={{ color }}>
        {isNoteKind(note.kind) ? NOTE_KIND_LABEL[note.kind] : note.kind}
      </p>
      <div className="space-y-2 font-serif text-[0.95rem] leading-relaxed text-ink">
        {note.body.split(/\n{2,}/).map((p, i) => (
          <p key={i} className="whitespace-pre-line">
            {p}
          </p>
        ))}
      </div>
      <div className="flex items-center gap-4">
        <NoteEditor documentId={note.documentId} sectionId={note.sectionId} note={note} />
        <form action={deleteNoteAction}>
          <input type="hidden" name="id" value={note.id} />
          <input type="hidden" name="documentId" value={note.documentId} />
          <button type="submit" className="font-mono text-xs text-ink-muted transition-colors hover:text-accent">
            borrar
          </button>
        </form>
      </div>
    </div>
  );
}
