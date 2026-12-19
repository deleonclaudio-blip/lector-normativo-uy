"use client";

import { useActionState, useEffect, useId, useRef, useState } from "react";
import { createLinkAction, type ActionState } from "@/app/actions";
import { submitWithoutReset } from "@/lib/forms";
import { useJudgmentSuggestions } from "@/components/useJudgmentSuggestions";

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
}

export function LinkForm({ documentId, sectionId }: Props) {
  const [open, setOpen] = useState(false);
  const [state, action, pending] = useActionState<ActionState, FormData>(createLinkAction, { ok: false });
  const last = useRef(state);
  const relId = useId();
  const targetId = useId();
  const commentId = useId();
  const listId = useId();
  // Campos controlados: React reinicia el formulario tras cada envío y, ante un error, se perdería lo escrito.
  const [relation, setRelation] = useState("cita");
  const [target, setTarget] = useState("");
  const [comment, setComment] = useState("");
  // una referencia a norma («cp 310», «ley 19.293») no busca sentencias
  const looksLikeNorm = /^\s*(cp|cpp|cc|cgp|ley|decreto|dl|const)\b/i.test(target);
  const suggestions = useJudgmentSuggestions(target, { exclude: documentId, enabled: open && !looksLikeNorm });

  useEffect(() => {
    if (state !== last.current && state.ok) {
      setOpen(false);
      setTarget("");
      setComment("");
    }
    last.current = state;
  }, [state]);

  const fieldClass = "rounded border border-line bg-paper px-2 py-1 font-mono text-xs text-ink placeholder:text-ink-muted focus:border-accent focus:outline-none";

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="font-mono text-xs text-accent transition-colors hover:text-cyan"
      >
        + vincular
      </button>
    );
  }

  return (
    <form
      onSubmit={submitWithoutReset(action)}
      className="mt-2 space-y-2 rounded border border-line bg-surface p-3"
      onKeyDown={(e) => e.key === "Escape" && setOpen(false)}
    >
      <input type="hidden" name="documentId" value={documentId} />
      <input type="hidden" name="sectionId" value={sectionId ?? ""} />
      <div className="grid gap-2 sm:grid-cols-[auto_1fr]">
        <label htmlFor={relId} className="self-center font-mono text-xs uppercase tracking-widest text-ink-muted">
          relación
        </label>
        <select
          id={relId}
          name="relation"
          value={relation}
          onChange={(e) => setRelation(e.target.value)}
          className={fieldClass}
        >
          {RELATIONS.map(([v, l]) => (
            <option key={v} value={v}>
              {l}
            </option>
          ))}
        </select>
        <label htmlFor={targetId} className="self-center font-mono text-xs uppercase tracking-widest text-ink-muted">
          destino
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
          className={fieldClass}
        />
        <datalist id={listId}>
          {suggestions.map((j) => (
            <option key={j.documentId} value={`Sentencia: ${j.title}`} label={j.label} />
          ))}
        </datalist>
        <label htmlFor={commentId} className="self-center font-mono text-xs uppercase tracking-widest text-ink-muted">
          comentario
        </label>
        <input
          id={commentId}
          name="comment"
          maxLength={500}
          value={comment}
          onChange={(e) => setComment(e.target.value)}
          placeholder="Opcional"
          className={fieldClass}
        />
      </div>
      {state.error && (
        <p role="alert" className="font-mono text-xs text-accent">
          {state.error}
        </p>
      )}
      <div className="flex gap-3">
        <button
          type="submit"
          disabled={pending}
          className="rounded border border-accent px-3 py-1.5 font-mono text-xs uppercase tracking-widest text-accent transition-colors hover:bg-accent hover:text-paper disabled:opacity-60"
        >
          {pending ? "guardando…" : "guardar vínculo"}
        </button>
        <button
          type="button"
          onClick={() => setOpen(false)}
          className="font-mono text-xs text-ink-muted transition-colors hover:text-ink"
        >
          cancelar
        </button>
      </div>
    </form>
  );
}
