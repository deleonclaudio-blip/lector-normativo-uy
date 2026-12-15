"use client";

import { useState, useTransition } from "react";
import { importNormAction } from "@/app/actions";

export function UpdateButton({ sourceUrl, documentId }: { sourceUrl: string; documentId: string }) {
  const [pending, startTransition] = useTransition();
  const [status, setStatus] = useState<"idle" | "ok" | "err">("idle");
  const [msg, setMsg] = useState("");

  const update = () => {
    startTransition(async () => {
      setStatus("idle");
      const r = await importNormAction(sourceUrl);
      if (r.ok) {
        const parts: string[] = [];
        if (r.created) {
          parts.push("importada");
        } else {
          if (r.sectionsAdded) parts.push(`${r.sectionsAdded} art. nuevos`);
          if (r.sectionsChanged) parts.push(`${r.sectionsChanged} art. modificados`);
          if (!r.sectionsAdded && !r.sectionsChanged) parts.push("sin cambios");
        }
        setMsg(parts.join(" · "));
        setStatus("ok");
      } else {
        setMsg(r.error ?? "Error desconocido.");
        setStatus("err");
      }
    });
  };

  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      <button
        type="button"
        onClick={update}
        disabled={pending}
        className="rounded border border-line px-2 py-0.5 font-mono text-xs text-ink-muted transition-all hover:border-accent hover:text-accent disabled:opacity-40"
      >
        {pending ? "Actualizando…" : "Actualizar desde IMPO"}
      </button>
      {status === "ok" && (
        <span className="font-mono text-xs" style={{ color: "var(--color-accent)" }}>
          ✓ {msg}
        </span>
      )}
      {status === "err" && (
        <span className="font-mono text-xs" style={{ color: "var(--color-vig-derogado-text)" }}>
          {msg}
        </span>
      )}
    </span>
  );
}
