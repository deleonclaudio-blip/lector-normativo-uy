"use client";

import { useActionState, useState } from "react";
import { saveJudgmentAction, type ActionState } from "@/app/actions";
import { submitWithoutReset } from "@/lib/forms";

export interface JudgmentFormValues {
  documentId?: string;
  court: string;
  judgmentNumber: string;
  decidedAt: string;
  matter: string;
  iue: string;
  judges: string;
  sourceUrl: string;
  text: string;
}

const input = "w-full rounded border border-line bg-surface px-3 py-2";

export function JudgmentForm({ values }: { values?: JudgmentFormValues }) {
  const [state, action, pending] = useActionState<ActionState, FormData>(saveJudgmentAction, { ok: false });
  // Controlados: si el guardado falla (p. ej., sentencia duplicada), React reinicia el formulario
  // y se perdería el texto pegado.
  const [v, setV] = useState<JudgmentFormValues>(
    values ?? { court: "", judgmentNumber: "", decidedAt: "", matter: "", iue: "", judges: "", sourceUrl: "", text: "" },
  );
  const bind = (k: Exclude<keyof JudgmentFormValues, "documentId">) => ({
    name: k,
    value: v[k],
    onChange: (e: { target: { value: string } }) => setV((old) => ({ ...old, [k]: e.target.value })),
  });
  return (
    <form onSubmit={submitWithoutReset(action)} className="space-y-4">
      {v.documentId && <input type="hidden" name="documentId" value={v.documentId} />}
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1 sm:col-span-2">
          <label htmlFor="j-court" className="text-sm font-medium">
            Sede <span className="text-accent">*</span>
          </label>
          <input id="j-court" {...bind("court")} required placeholder="SCJ, TAP 1°, JLP 3° turno…" className={input} />
        </div>
        <div className="space-y-1">
          <label htmlFor="j-num" className="text-sm font-medium">
            Número <span className="text-accent">*</span>
          </label>
          <input id="j-num" {...bind("judgmentNumber")} required placeholder="123/2025" className={input} />
        </div>
        <div className="space-y-1">
          <label htmlFor="j-date" className="text-sm font-medium">
            Fecha <span className="text-accent">*</span>
          </label>
          <input id="j-date" {...bind("decidedAt")} type="date" required className={input} />
        </div>
        <div className="space-y-1">
          <label htmlFor="j-iue" className="text-sm font-medium">
            IUE
          </label>
          <input id="j-iue" {...bind("iue")} placeholder="2-12345/2024" className={input} />
        </div>
        <div className="space-y-1">
          <label htmlFor="j-matter" className="text-sm font-medium">
            Materia
          </label>
          <input id="j-matter" {...bind("matter")} placeholder="Penal" className={input} />
        </div>
        <div className="space-y-1 sm:col-span-2">
          <label htmlFor="j-judges" className="text-sm font-medium">
            Integración / redactor
          </label>
          <input id="j-judges" {...bind("judges")} className={input} />
        </div>
        <div className="space-y-1 sm:col-span-2">
          <label htmlFor="j-url" className="text-sm font-medium">
            Enlace a la fuente
          </label>
          <input id="j-url" {...bind("sourceUrl")} type="url" placeholder="https://bjn.poderjudicial.gub.uy/…" className={input} />
        </div>
      </div>
      <div className="space-y-1">
        <label htmlFor="j-text" className="text-sm font-medium">
          Texto <span className="text-accent">*</span>
        </label>
        <p id="j-text-help" className="text-xs text-ink-muted">
          Pegalo tal cual: cada salto de línea se toma como un párrafo.
        </p>
        <textarea id="j-text" {...bind("text")} required rows={14} aria-describedby="j-text-help" className={`${input} font-serif leading-relaxed`} />
      </div>
      {state.error && (
        <p role="alert" className="rounded border border-accent bg-accent-soft p-3 text-sm">
          {state.error}
        </p>
      )}
      <button type="submit" disabled={pending} className="rounded bg-accent px-4 py-2 font-medium text-surface disabled:opacity-60">
        {pending ? "Guardando…" : v.documentId ? "Guardar cambios" : "Guardar sentencia"}
      </button>
    </form>
  );
}
