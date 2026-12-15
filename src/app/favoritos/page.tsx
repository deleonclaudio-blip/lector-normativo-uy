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

  // Agrupar por documento, manteniendo orden de creación del primero
  const docOrder: string[] = [];
  const byDoc = new Map<string, typeof favs>();
  for (const f of favs) {
    if (!byDoc.has(f.documentId)) {
      docOrder.push(f.documentId);
      byDoc.set(f.documentId, []);
    }
    byDoc.get(f.documentId)!.push(f);
  }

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
          <p className="font-mono text-xs mb-1" style={{ color: "var(--color-accent)", opacity: 0.7 }}>// estado: vacío</p>
          <p className="font-mono text-sm font-semibold text-ink">Todavía no guardaste nada.</p>
          <p className="mt-2 font-mono text-xs text-ink-muted leading-relaxed">
            Usá la estrella ☆ junto a un artículo o al título de una norma para tenerlo a mano acá.
          </p>
        </div>
      ) : (
        <div className="stagger-list space-y-6">
          {docOrder.map((docId) => {
            const items = byDoc.get(docId)!;
            const first = items[0];
            const docLabel = first.shortTitle ?? first.documentTitle;
            const docHref = `/doc/${docId}`;
            return (
              <section key={docId} aria-labelledby={`fav-doc-${docId}`}>
                {/* Doc header */}
                <div className="flex items-center gap-2 mb-2">
                  <span className="font-mono text-xs opacity-40" style={{ color: "var(--color-cyan)" }}>//</span>
                  <h2 id={`fav-doc-${docId}`} className="font-mono text-xs font-bold uppercase tracking-widest" style={{ color: "var(--color-cyan)" }}>
                    <Link href={docHref} className="hover:underline">{docLabel}</Link>
                  </h2>
                  <span className="font-mono text-xs text-ink-muted">[{items.length}]</span>
                  <div className="flex-1 h-px bg-line" />
                </div>

                <ul className="space-y-1.5">
                  {items.map((f) => {
                    const href = `/doc/${f.documentId}${f.sectionKey ? `#${anchorFor(f.sectionKey)}` : ""}`;
                    return (
                      <li key={f.id} className="calc-card group flex items-start gap-3 rounded border border-line bg-surface px-4 py-3 hover:border-accent hover:bg-s1">
                        <Link href={href} className="min-w-0 flex-1">
                          <p className="font-mono text-xs font-semibold" style={{ color: "var(--color-accent)" }}>
                            {f.sectionNumber ? `Art. ${f.sectionNumber}` : "Toda la norma"}
                            {f.sectionHeading ? <span className="font-normal text-ink-muted"> · {f.sectionHeading}</span> : null}
                          </p>
                          {f.sectionText && (
                            <p className="mt-1 line-clamp-2 font-serif text-sm text-ink-muted leading-snug">{f.sectionText}</p>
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
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}
