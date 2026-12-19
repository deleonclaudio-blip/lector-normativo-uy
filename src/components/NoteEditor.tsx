"use client";

import { useActionState, useEffect, useId, useRef, useState } from "react";
import { saveNoteAction, type ActionState } from "@/app/actions";
import { submitWithoutReset } from "@/lib/forms";

const KINDS = [
  ["nota", "Nota"],
  ["docencia", "Docencia"],
  ["revisar", "Revisar"],
] as const;

interface Props {
  documentId: string;
  sectionId: string | null;
  note?: { id: string; kind: string; body: string };
  label?: string;
}

export function NoteEditor({ documentId, sectionId, note, label }: Props) {
  const [open, setOpen] = useState(false);
  const [state, action, pending] = useActionState<ActionState, FormData>(saveNoteAction, { ok: false });
  const lastState = useRef(state);
  const textId = useId();
  const kindId = useId();
  // Controlados: si el guardado falla, React reinicia el formulario y se perdería el texto.
  const [kind, setKind] = useState(note?.kind ?? "nota");
  const [body, setBody] = useState(note?.body ?? "");

  useEffect(() => {
    if (state !== lastState.current && state.ok) {
      setOpen(false);
      if (!note) {
        setBody("");
        setKind("nota");
      }
    }
    lastState.current = state;
  }, [state]);

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="font-mono text-xs text-accent transition-colors hover:text-cyan"
      >
        {label ?? (note ? "// editar" : "+ agregar nota")}
      </button>
    );
  }

  return (
    <form onSubmit={submitWithoutReset(action)} className="mt-2 space-y-2 rounded border border-line bg-surface p-3">
      <input type="hidden" name="documentId" value={documentId} />
      <input type="hidden" name="sectionId" value={sectionId ?? ""} />
      {note && <input type="hidden" name="id" value={note.id} />}
      <div className="flex items-center gap-2">
        <label htmlFor={kindId} className="font-mono text-xs uppercase tracking-widest text-ink-muted">
          tipo
        </label>
        <select
          id={kindId}
          name="kind"
          value={kind}
          onChange={(e) => setKind(e.target.value)}
          className="rounded border border-line bg-paper px-2 py-1 font-mono text-sm text-ink focus:border-accent focus:outline-none"
        >
          {KINDS.map(([v, l]) => (
            <option key={v} value={v}>
              {l}
            </option>
          ))}
        </select>
      </div>
      <label htmlFor={textId} className="sr-only">
        Texto de la nota
      </label>
      <textarea
        id={textId}
        name="body"
        required
        autoFocus
        rows={4}
        value={body}
        onChange={(e) => setBody(e.target.value)}
        placeholder="Tu comentario, criterio jurisprudencial, ejemplo para clase…"
        className="w-full rounded border border-line bg-paper p-2 font-serif text-[0.95rem] leading-relaxed text-ink placeholder:text-ink-muted focus:border-accent focus:outline-none"
        onKeyDown={(e) => {
          if (e.key === "Escape") setOpen(false);
          if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) e.currentTarget.form?.requestSubmit();
        }}
      />
      {state.error && (
        <p role="alert" className="font-mono text-xs text-accent">
          {state.error}
        </p>
      )}
      <div className="flex items-center gap-3">
        <button
          type="submit"
          disabled={pending}
          className="rounded border border-accent px-3 py-1.5 font-mono text-xs uppercase tracking-widest text-accent transition-colors hover:bg-accent hover:text-paper disabled:opacity-60"
        >
          {pending ? "Guardando…" : "Guardar"}
        </button>
        <button
          type="button"
          onClick={() => setOpen(false)}
          className="font-mono text-xs text-ink-muted transition-colors hover:text-ink"
        >
          cancelar
        </button>
        <span className="ml-auto hidden font-mono text-xs text-ink-muted sm:inline">Ctrl+Enter · Esc</span>
      </div>
    </form>
  );
}
