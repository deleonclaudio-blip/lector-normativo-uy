import type { Metadata } from "next";
import Link from "next/link";
import { getDb } from "@/db/client";
import { FavoriteButton } from "@/components/FavoriteButton";
import { listFavorites } from "@/lib/annotations";
import { anchorFor } from "@/lib/search";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Favoritos" };

export default function FavoritesPage() {
  const favs = listFavorites(getDb());
  return (
    <div className="mx-auto max-w-reading space-y-6">
      {/* Header HUD */}
      <div className="flex items-center gap-2 border-b border-line pb-4">
        <span className="font-mono text-xs opacity-40" style={{ color: "var(--color-accent)" }}>//</span>
        <h1 className="font-mono text-lg font-bold uppercase tracking-widest" style={{ color: "var(--color-accent)" }}>
          Favoritos
        </h1>
        {favs.length > 0 && (
          <span className="font-mono text-xs text-ink-muted">[{favs.length}]</span>
        )}
      </div>

      {favs.length === 0 ? (
        <div className="rounded border border-dashed border-line bg-surface p-6">
          <p className="font-mono text-xs mb-1" style={{ color: "var(--color-accent)", opacity: 0.7 }}>
            // estado: vacío
          </p>
          <p className="font-mono text-sm font-semibold text-ink">Todavía no guardaste nada.</p>
          <p className="mt-2 font-mono text-xs text-ink-muted leading-relaxed">
            Usá la estrella ☆ junto a un artículo o al título de una norma para tenerlo a mano acá.
          </p>
        </div>
      ) : (
        <ul className="stagger-list space-y-2">
          {favs.map((f) => {
            const href = `/doc/${f.documentId}${f.sectionKey ? `#${anchorFor(f.sectionKey)}` : ""}`;
            return (
              <li key={f.id} className="calc-card group flex items-start gap-3 rounded border border-line bg-surface p-4 hover:border-accent hover:bg-accent-soft">
                <Link href={href} className="min-w-0 flex-1">
                  <p className="font-mono text-xs text-ink-muted">
                    <span
                      className="font-bold transition-colors group-hover:drop-shadow-[0_0_6px_rgba(0,255,65,0.5)]"
                      style={{ color: "var(--color-accent)" }}
                    >
                      {f.shortTitle ?? f.documentTitle}
                    </span>
                    <span className="ml-1">
                      {f.sectionNumber ? ` · Art. ${f.sectionNumber}` : " · toda la norma"}
                    </span>
                  </p>
                  {f.sectionHeading && (
                    <p className="mt-1 font-serif text-sm font-semibold text-ink">{f.sectionHeading}</p>
                  )}
                  {f.sectionText && (
                    <p className="mt-1 line-clamp-2 font-serif text-xs text-ink-muted">{f.sectionText}</p>
                  )}
                </Link>
                <FavoriteButton
                  documentId={f.documentId}
                  sectionId={f.sectionId}
                  active
                  what={f.sectionNumber ? `el artículo ${f.sectionNumber}` : "la norma"}
                />
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
