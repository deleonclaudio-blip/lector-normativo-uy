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
    <div className="mx-auto max-w-reading space-y-4">
      <h1 className="font-serif text-2xl font-semibold">Favoritos</h1>
      {favs.length === 0 ? (
        <div className="rounded border border-dashed border-line bg-surface p-5 text-ink-muted">
          <p className="font-medium text-ink">Todavía no guardaste nada.</p>
          <p className="mt-1 text-sm">Usá la estrella ☆ junto a un artículo o al título de una norma para tenerlo a mano acá.</p>
        </div>
      ) : (
        <ul className="space-y-3">
          {favs.map((f) => {
            const href = `/doc/${f.documentId}${f.sectionKey ? `#${anchorFor(f.sectionKey)}` : ""}`;
            return (
              <li key={f.id} className="flex items-start gap-2 rounded border border-line bg-surface p-4">
                <Link href={href} className="min-w-0 flex-1 hover:text-accent">
                  <p className="text-sm text-ink-muted">
                    <span className="font-medium text-accent">{f.shortTitle ?? f.documentTitle}</span>
                    {f.sectionNumber ? ` · Artículo ${f.sectionNumber}` : " · toda la norma"}
                  </p>
                  {f.sectionHeading && <p className="mt-1 font-serif font-semibold">{f.sectionHeading}</p>}
                  {f.sectionText && <p className="mt-1 line-clamp-2 font-serif text-sm text-ink-muted">{f.sectionText}</p>}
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
