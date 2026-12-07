"use client";

import { useActionState } from "react";
import { deleteJudgmentAction, type ActionState } from "@/app/actions";

export function JudgmentDelete({ documentId }: { documentId: string }) {
  const [state, action, pending] = useActionState<ActionState, FormData>(deleteJudgmentAction, { ok: false });
  return (
    <form
      action={action}
      onSubmit={(e) => {
        if (!confirm("¿Borrar esta sentencia y sus vínculos? No se puede deshacer.")) e.preventDefault();
      }}
      className="inline-flex flex-wrap items-center gap-2"
    >
      <input type="hidden" name="documentId" value={documentId} />
      <button type="submit" disabled={pending} className="text-sm text-ink-muted hover:text-accent hover:underline">
        {pending ? "Borrando…" : "Borrar sentencia"}
      </button>
      {state.error && (
        <span role="alert" className="text-sm text-accent">
          {state.error}
        </span>
      )}
    </form>
  );
}
