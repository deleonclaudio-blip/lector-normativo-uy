"use client";

import { useActionState, useId, useState } from "react";
import { setPreviousInstanceAction, type ActionState } from "@/app/actions";
import { submitWithoutReset } from "@/lib/forms";
import { useJudgmentSuggestions } from "@/components/useJudgmentSuggestions";

function ErrorText({ state }: { state: ActionState }) {
  return state.error ? (
    <span role="alert" className="font-mono text-xs text-accent">
      {state.error}
    </span>
  ) : null;
}

/** Botón de una sugerencia: "revisa" pasa a revisar a "revisada". */
export function InstanceButton({ revisa, revisada, label, aria }: { revisa: string; revisada: string; label: string; aria: string }) {
  const [state, action, pending] = useActionState<ActionState, FormData>(setPreviousInstanceAction, { ok: false });
  return (
    <form action={action} className="inline-flex flex-wrap items-center gap-2">
      <input type="hidden" name="revisa" value={revisa} />
      <input type="hidden" name="revisada" value={revisada} />
      <button
        type="submit"
        disabled={pending}
        aria-label={aria}
        className="rounded border border-accent px-2 py-0.5 font-mono text-xs uppercase tracking-widest text-accent transition-colors hover:bg-accent hover:text-paper"
      >
        {label}
      </button>
      <ErrorText state={state} />
    </form>
  );
}

/** Buscar y elegir la sentencia que esta revisa: las sugerencias llegan del servidor al escribir. */
export function PreviousInstanceForm({
  documentId,
  previousId,
  previousLabel,
  decidedAt,
}: {
  documentId: string;
  previousId: string | null;
  previousLabel: string | null;
  decidedAt: string | null;
}) {
  const [state, action, pending] = useActionState<ActionState, FormData>(setPreviousInstanceAction, { ok: false });
  const [text, setText] = useState(previousLabel ?? "");
  const [chosen, setChosen] = useState<{ id: string; label: string } | null>(previousId && previousLabel ? { id: previousId, label: previousLabel } : null);
  const id = useId();
  const listId = useId();
  const suggestions = useJudgmentSuggestions(text, { exclude: documentId, until: decidedAt, enabled: text !== chosen?.label });
  const pick = (value: string) => {
    setText(value);
    const hit = suggestions.find((s) => s.label === value);
    if (hit) setChosen({ id: hit.documentId, label: hit.label });
    else if (value !== chosen?.label) setChosen(null);
  };
  const value = chosen && chosen.label === text ? chosen.id : "";
  return (
    <form onSubmit={submitWithoutReset(action)} className="flex flex-wrap items-center gap-2">
      <input type="hidden" name="revisa" value={documentId} />
      <input type="hidden" name="revisada" value={value} />
      <label htmlFor={id} className="font-mono text-xs text-ink-muted">
        esta sentencia revisa a
      </label>
      <input
        id={id}
        list={listId}
        value={text}
        onChange={(e) => pick(e.target.value)}
        placeholder="Buscá por número o IUE…"
        autoComplete="off"
        className="min-w-0 max-w-full flex-1 rounded border border-line bg-paper px-2 py-1 font-mono text-xs text-ink placeholder:text-ink-muted focus:border-accent focus:outline-none"
      />
      <datalist id={listId}>
        {suggestions.map((o) => (
          <option key={o.documentId} value={o.label} />
        ))}
      </datalist>
      <button
        type="submit"
        disabled={pending || !value || value === previousId}
        className="rounded border border-accent px-3 py-1 font-mono text-xs uppercase tracking-widest text-accent transition-colors hover:bg-accent hover:text-paper disabled:opacity-50"
      >
        {pending ? "guardando…" : "guardar"}
      </button>
      <ErrorText state={state} />
    </form>
  );
}
