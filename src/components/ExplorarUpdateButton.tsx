"use client";
import { useTransition } from "react";
import { importNormAction } from "@/app/actions";

export function ExplorarUpdateButton({ sourceUrl }: { sourceUrl: string }) {
  const [pending, startTransition] = useTransition();

  function handleClick(e: React.MouseEvent) {
    e.preventDefault();
    e.stopPropagation();
    startTransition(async () => {
      await importNormAction(sourceUrl);
    });
  }

  return (
    <button
      onClick={handleClick}
      disabled={pending}
      className="font-mono text-xs underline decoration-dotted transition-colors hover:no-underline disabled:opacity-40"
      style={{ color: "var(--color-accent)" }}
      title="Actualizar desde IMPO"
    >
      {pending ? "actualizando…" : "actualizar"}
    </button>
  );
}
