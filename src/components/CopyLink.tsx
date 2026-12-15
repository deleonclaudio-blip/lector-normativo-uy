"use client";

import { useState } from "react";

export function CopyLink({ href, label }: { href: string; label: string }) {
  const [copied, setCopied] = useState(false);

  const copy = () => {
    const url = `${window.location.origin}${href}`;
    navigator.clipboard.writeText(url).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    });
  };

  return (
    <button
      type="button"
      onClick={copy}
      title={copied ? "¡Copiado!" : `Copiar link de ${label}`}
      aria-label={copied ? "Link copiado" : `Copiar link de ${label}`}
      className="rounded border border-line px-1.5 py-0.5 font-mono text-xs text-ink-muted transition-all hover:border-accent hover:text-accent"
      style={copied ? { borderColor: "var(--color-accent)", color: "var(--color-accent)" } : undefined}
    >
      {copied ? "✓" : "#"}
    </button>
  );
}
