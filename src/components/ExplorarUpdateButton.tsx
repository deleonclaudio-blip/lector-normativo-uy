"use client";
import { useState, useTransition } from "react";
import { importNormAction } from "@/app/actions";

export function ExplorarUpdateButton({ sourceUrl }: { sourceUrl: string }) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function handleClick(e: React.MouseEvent) {
    e.preventDefault();
    e.stopPropagation();
    setError(null);
    startTransition(async () => {
      const r = await importNormAction(sourceUrl);
      if (!r.ok) setError(r.error ?? "No se pudo actualizar.");
    });
  }

  return (
    <>
      <button
        onClick={handleClick}
        disabled={pending}
        className="font-mono text-xs underline decoration-dotted transition-colors hover:no-underline disabled:opacity-40"
        style={{ color: "var(--color-accent)" }}
        title="Actualizar desde IMPO"
      >
        {pending ? "actualizando…" : "actualizar"}
      </button>
      {error && (
        <span role="alert" className="font-mono text-xs" style={{ color: "var(--color-vig-derogado-text)" }}>
          {error}
        </span>
      )}
    </>
  );
}
