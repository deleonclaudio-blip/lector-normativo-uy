"use client";

import { useActionState, useEffect, useId, useRef, useState } from "react";
import { createLinkAction, type ActionState } from "@/app/actions";
import { submitWithoutReset } from "@/lib/forms";

const RELATIONS = [
  ["cita", "Remite a"],
  ["interpreta", "Interpreta"],
  ["aplica", "Aplica"],
  ["reglamenta", "Reglamenta"],
  ["modifica", "Modifica"],
  ["deroga", "Deroga"],
] as const;

interface Props {
  documentId: string;
  sectionId: string | null;
  /** id del <datalist> con sugerencias de destino, compartido por toda la página */
  listId: string;
}

export function LinkForm({ documentId, sectionId, listId }: Props) {
  const [open, setOpen] = useState(false);
  const [state, action, pending] = useActionState<ActionState, FormData>(createLinkAction, { ok: false });
  const last = useRef(state);
  const relId = useId();
  const targetId = useId();
  const commentId = useId();
  // Campos controlados: React reinicia el formulario tras cada envío y, ante un error, se perdería lo escrito.
  const [relation, setRelation] = useState("cita");
  const [target, setTarget] = useState("");
  const [comment, setComment] = useState("");

  useEffect(() => {
    if (state !== last.current && state.ok) {
      setOpen(false);
      setTarget("");
      setComment("");
    }
    last.current = state;
  }, [state]);

  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className="text-sm text-accent underline-offset-2 hover:underline">
        + Vincular
      </button>
    );
  }

  return (
    <form onSubmit={submitWithoutReset(action)} className="mt-2 space-y-2 rounded border border-line bg-surface p-3 text-sm" onKeyDown={(e) => e.key === "Escape" && setOpen(false)}>
      <input type="hidden" name="documentId" value={documentId} />
      <input type="hidden" name="sectionId" value={sectionId ?? ""} />
      <div className="grid gap-2 sm:grid-cols-[auto_1fr]">
        <label htmlFor={relId} className="self-center text-ink-muted">
          Relación
        </label>
        <select id={relId} name="relation" value={relation} onChange={(e) => setRelation(e.target.value)} className="rounded border border-line bg-paper px-2 py-1">
          {RELATIONS.map(([v, l]) => (
            <option key={v} value={v}>
              {l}
            </option>
          ))}
        </select>
        <label htmlFor={targetId} className="self-center text-ink-muted">
          Destino
        </label>
        <input
          id={targetId}
          name="target"
          required
          autoFocus
          list={listId}
          value={target}
          onChange={(e) => setTarget(e.target.value)}
          placeholder="cp 310, ley 19.293 art. 5 o una sentencia"
          className="rounded border border-line bg-paper px-2 py-1"
        />
        <label htmlFor={commentId} className="self-center text-ink-muted">
          Comentario
        </label>
        <input id={commentId} name="comment" maxLength={500} value={comment} onChange={(e) => setComment(e.target.value)} placeholder="Opcional" className="rounded border border-line bg-paper px-2 py-1" />
      </div>
      {state.error && (
        <p role="alert" className="text-accent">
          {state.error}
        </p>
      )}
      <div className="flex gap-3">
        <button type="submit" disabled={pending} className="rounded bg-accent px-3 py-1.5 font-medium text-surface disabled:opacity-60">
          {pending ? "Guardando…" : "Guardar vínculo"}
        </button>
        <button type="button" onClick={() => setOpen(false)} className="text-ink-muted hover:underline">
          Cancelar
        </button>
      </div>
    </form>
  );
}
