"use client";

import { useActionState } from "react";
import { revisarPortalAction, type RevisionState } from "@/app/actions";

export function RevisarAhora() {
  const [state, action, pending] = useActionState<RevisionState, FormData>(revisarPortalAction, {});
  return (
    <form action={action} className="space-y-2">
      <button type="submit" disabled={pending} className="rounded border border-line px-3 py-1.5 font-mono text-xs text-ink transition-colors hover:border-accent hover:text-accent disabled:opacity-50">
        {pending ? "Revisando…" : "Revisar ahora"}
      </button>
      <p role="status" className="whitespace-pre-line text-ink">{state.mensaje}</p>
    </form>
  );
}
