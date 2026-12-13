"use client";

import { useActionState, useId, useState } from "react";
import { setPreviousInstanceAction, type ActionState } from "@/app/actions";
import { submitWithoutReset } from "@/lib/forms";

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

export interface InstanceOption {
  documentId: string;
  label: string;
}

/** Elegir de una lista la sentencia que esta revisa. */
export function PreviousInstanceForm({ documentId, previousId, options }: { documentId: string; previousId: string | null; options: InstanceOption[] }) {
  const [state, action, pending] = useActionState<ActionState, FormData>(setPreviousInstanceAction, { ok: false });
  const [value, setValue] = useState(previousId ?? "");
  const id = useId();
  if (!options.length) {
    return <p className="font-mono text-xs text-ink-muted">No hay otras sentencias cargadas de fecha igual o anterior para elegir.</p>;
  }
  return (
    <form onSubmit={submitWithoutReset(action)} className="flex flex-wrap items-center gap-2">
      <input type="hidden" name="revisa" value={documentId} />
      <label htmlFor={id} className="font-mono text-xs text-ink-muted">
        esta sentencia revisa a
      </label>
      <select
        id={id}
        name="revisada"
        value={value}
        onChange={(e) => setValue(e.target.value)}
        className="min-w-0 max-w-full rounded border border-line bg-paper px-2 py-1 font-mono text-xs text-ink focus:border-accent focus:outline-none"
      >
        <option value="">Elegí una sentencia…</option>
        {options.map((o) => (
          <option key={o.documentId} value={o.documentId}>
            {o.label}
          </option>
        ))}
      </select>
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
