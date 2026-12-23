import type { Metadata } from "next";
import Link from "next/link";
import { getDb } from "@/db/client";
import { readRevision, recentNormAdditions, recentNormChanges, revisionRunning } from "@/lib/impoRevision";
import { anchorFor } from "@/lib/search";
import { reviewImpoAction } from "@/app/actions";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Novedades normativas" };

const when = (t: number | string) => new Date(t).toLocaleString("es-UY", { timeZone: "America/Montevideo", dateStyle: "short", timeStyle: "short" });
const day = (t: number) => new Date(t).toLocaleDateString("es-UY", { timeZone: "America/Montevideo" });

type Row = { documentId: string; title: string; key: string; number: string | null; level: string; at: number; kind: "cambió" | "nuevo" | "ya no está" };

export default async function NewsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const db = getDb();
  const rec = readRevision(db);
  const running = revisionRunning();
  const rows: Row[] = [
    ...recentNormChanges(db).map((r) => ({ ...r, kind: r.state === "missing_in_source" ? ("ya no está" as const) : ("cambió" as const) })),
    ...recentNormAdditions(db).map((r) => ({ ...r, kind: "nuevo" as const })),
  ].sort((a, b) => b.at - a.at);
  const byDoc = new Map<string, { title: string; items: Row[] }>();
  for (const r of rows) {
    const e = byDoc.get(r.documentId) ?? { title: r.title, items: [] };
    e.items.push(r);
    byDoc.set(r.documentId, e);
  }
  const last = rec.last;

  return (
    <div className="mx-auto max-w-reading space-y-6">
      <div className="relative pl-4 border-l-2 border-accent">
        <Link href="/" className="font-mono text-xs text-ink-muted hover:text-accent transition-colors">
          ← inicio
        </Link>
        <h1 className="font-mono text-2xl font-bold mt-1" style={{ color: "var(--color-accent)" }}>
          Novedades normativas
        </h1>
        <p className="font-mono text-xs text-ink-muted mt-1 leading-relaxed">
          Una vez por semana, de madrugada, CADEF vuelve a leer en IMPO cada norma cargada y la pone al día. Nada se borra: el texto
          anterior de cada artículo queda en «cambios», y tus notas y vínculos siguen en su lugar. Las notas de un artículo que cambió
          conviene releerlas.
        </p>
      </div>

      {sp.iniciada && !running && !last && <p role="status" className="font-mono text-xs text-ink-muted">Revisión iniciada.</p>}
      <div role="status" className="rounded border border-line bg-surface px-4 py-3 font-mono text-xs text-ink-muted space-y-1 leading-relaxed">
        {running ? (
          <p className="text-ink">
            {running.retrying
              ? `Revisadas las ${running.total} normas; ahora reintenta ${running.retrying} que fallaron por la conexión (en unos minutos). `
              : `Revisando ahora: ${running.done} de ${running.total} normas (unos 15 segundos cada una, para no recargar IMPO). `}
            Recargá la página para ver el avance.
          </p>
        ) : last ? (
          <p>
            Última revisión: {when(last.at)} · {last.checked} norma(s) leídas en IMPO ·{" "}
            {last.changes.length ? <strong className="text-ink">{last.changes.length} con cambios</strong> : "sin cambios"}
            {last.failed.length ? ` · ${last.failed.length} no se pudieron leer` : ""}.
          </p>
        ) : (
          <p>Todavía no se hizo ninguna revisión automática.</p>
        )}
        {rec.lastError && !running && <p className="text-ink">El último intento falló: {rec.lastError}. Se reintenta al día siguiente.</p>}
        {last?.failed.length && !running ? (
          <ul className="list-disc pl-5">
            {last.failed.map((f) => (
              <li key={f.documentId}>
                <Link href={`/doc/${f.documentId}`} className="underline hover:text-accent">
                  {f.title}
                </Link>
                : {f.error}
              </li>
            ))}
          </ul>
        ) : null}
        {last?.changes.some((c) => c.changedWithNotes.length) && !running ? (
          <p className="text-ink">
            Cambiaron artículos con notas tuyas:{" "}
            {last.changes
              .filter((c) => c.changedWithNotes.length)
              .map((c) => `${c.title} (art. ${c.changedWithNotes.join(", ")})`)
              .join("; ")}
            . Revisá esas notas.
          </p>
        ) : null}
      </div>

      {!running && (
        <form action={reviewImpoAction}>
          <button
            type="submit"
            className="rounded border px-3 py-1.5 font-mono text-xs font-semibold uppercase tracking-wide transition-colors hover:bg-accent hover:text-paper"
            style={{ borderColor: "var(--color-accent)", color: "var(--color-accent)" }}
          >
            Revisar ahora en IMPO
          </button>
        </form>
      )}

      <section aria-labelledby="cambios-h" className="space-y-4">
        <h2 id="cambios-h" className="font-mono text-sm font-semibold uppercase tracking-wide text-ink">
          Artículos actualizados (últimos 4 meses)
        </h2>
        {byDoc.size === 0 && <p className="font-mono text-xs text-ink-muted">Ningún artículo cambió en este período.</p>}
        {[...byDoc].map(([id, d]) => (
          <div key={id} className="rounded border border-line bg-surface px-4 py-3 space-y-2">
            <p className="font-mono text-sm">
              <Link href={`/doc/${id}`} className="font-semibold text-ink hover:text-accent">
                {d.title}
              </Link>{" "}
              ·{" "}
              <Link href={`/doc/${id}/cambios`} className="text-xs text-ink-muted underline hover:text-accent">
                ver qué cambió
              </Link>
            </p>
            <ul className="font-mono text-xs text-ink-muted space-y-0.5">
              {d.items.map((r) => (
                <li key={`${r.key}-${r.kind}`}>
                  <Link href={`/doc/${id}#${anchorFor(r.key)}`} className="text-ink hover:text-accent underline">
                    {r.level === "articulo" ? `art. ${r.number ?? "?"}` : (r.number ?? r.key)}
                  </Link>{" "}
                  — {r.kind} ({day(r.at)})
                </li>
              ))}
            </ul>
          </div>
        ))}
      </section>
    </div>
  );
}
