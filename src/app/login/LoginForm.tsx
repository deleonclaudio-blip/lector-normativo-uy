"use client";

import { useActionState, useId } from "react";
import { loginAction, type LoginState } from "./actions";

export function LoginForm({ next }: { next: string }) {
  const [state, action, pending] = useActionState<LoginState, FormData>(loginAction, {});
  const id = useId();
  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="next" value={next} />
      <label htmlFor={id} className="block font-mono text-xs uppercase tracking-widest text-ink-muted">
        Contraseña
      </label>
      <input
        id={id}
        name="password"
        type="password"
        required
        autoFocus
        autoComplete="current-password"
        aria-invalid={Boolean(state.error)}
        aria-describedby={state.error ? `${id}-error` : undefined}
        className="w-full rounded border border-line bg-paper px-3 py-2 font-mono text-sm text-ink focus:border-accent focus:outline-none"
      />
      {state.error && (
        <p id={`${id}-error`} role="alert" className="font-mono text-xs text-accent">
          {state.error}
        </p>
      )}
      <button
        type="submit"
        disabled={pending}
        className="rounded border border-accent px-4 py-2 font-mono text-xs uppercase tracking-widest text-accent transition-colors hover:bg-accent hover:text-paper disabled:opacity-60"
      >
        {pending ? "Entrando…" : "Entrar"}
      </button>
    </form>
  );
}
