"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useRef } from "react";

/** Menú desplegable para pantallas angostas; se cierra al navegar o con Esc. */
export function MobileMenu({ links }: { links: Array<{ href: string; label: string }> }) {
  const ref = useRef<HTMLDetailsElement>(null);
  const pathname = usePathname();
  const search = useSearchParams();
  useEffect(() => {
    if (ref.current) ref.current.open = false;
  }, [pathname, search]);
  return (
    <details
      ref={ref}
      className="relative sm:hidden"
      onKeyDown={(e) => {
        if (e.key === "Escape" && ref.current) {
          ref.current.open = false;
          ref.current.querySelector("summary")?.focus();
        }
      }}
    >
      <summary className="cursor-pointer list-none rounded border border-line px-3 py-1.5 font-mono text-xs uppercase tracking-widest text-ink-muted transition-colors hover:border-accent hover:text-accent [&::-webkit-details-marker]:hidden">
        menu
      </summary>
      <ul className="absolute right-0 z-20 mt-2 w-48 rounded border border-line bg-surface py-1 shadow-lg">
        {links.map((l) => (
          <li key={l.href}>
            <Link
              href={l.href}
              className="block px-4 py-2 font-mono text-xs uppercase tracking-widest text-ink-muted transition-colors hover:bg-accent hover:text-paper"
            >
              {l.label}
            </Link>
          </li>
        ))}
      </ul>
    </details>
  );
}
