import { deleteNoteAction } from "@/app/actions";
import { NOTE_KIND_LABEL, isNoteKind } from "@/lib/annotations";
import { NoteEditor } from "./NoteEditor";

const KIND_STYLE: Record<string, string> = {
  nota: "border-line",
  docencia: "border-ink-muted",
  revisar: "border-accent",
};

export function NoteItem({ note }: { note: { id: string; documentId: string; sectionId: string | null; kind: string; body: string } }) {
  return (
    <div className={`rounded border-l-4 bg-surface px-3 py-2 ${KIND_STYLE[note.kind] ?? "border-line"}`}>
      <p className="text-xs font-medium uppercase tracking-wide text-ink-muted">
        {isNoteKind(note.kind) ? NOTE_KIND_LABEL[note.kind] : note.kind}
      </p>
      <div className="mt-1 space-y-2 font-serif text-[0.95rem] leading-relaxed">
        {note.body.split(/\n{2,}/).map((p, i) => (
          <p key={i} className="whitespace-pre-line">
            {p}
          </p>
        ))}
      </div>
      <div className="mt-1 flex items-start gap-4">
        <NoteEditor documentId={note.documentId} sectionId={note.sectionId} note={note} />
        <form action={deleteNoteAction}>
          <input type="hidden" name="id" value={note.id} />
          <input type="hidden" name="documentId" value={note.documentId} />
          <button type="submit" className="text-sm text-ink-muted hover:text-accent hover:underline">
            Borrar
          </button>
        </form>
      </div>
    </div>
  );
}
