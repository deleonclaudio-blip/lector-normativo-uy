import type { Metadata } from "next";
import Link from "next/link";
import { getDb } from "@/db/client";
import { courtGroups, lastCourtMerge } from "@/lib/courtMerge";
import { mergeCourtsAction, undoCourtsAction } from "@/app/actions";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Unificar nombres de tribunales" };

const nf = new Intl.NumberFormat("es-UY");
const one = (v: string | string[] | undefined) => (typeof v === "string" ? v.trim() : "");
const btn = "rounded border px-3 py-1.5 font-mono text-xs font-semibold uppercase tracking-wide transition-colors hover:bg-accent hover:text-paper";

export default async function CourtsPage({ searchParams }: PageProps<"/sentencias/tribunales">) {
  const sp = await searchParams;
  const db = getDb();
  const { groups, conflicts } = courtGroups(db);
  const last = lastCourtMerge(db);
  const total = groups.reduce((a, g) => a + g.renamed, 0);
  const nameOf = new Map(groups.map((g) => [g.key, g.name]));
  // de las repetidas, solo cuentan las que habrían cambiado de nombre
  const skipped = conflicts.reduce((a, c) => a + c.items.filter((i) => i.court !== nameOf.get(c.key)).length, 0);
  const merged = one(sp.unificadas);
  const undone = one(sp.deshechas);

  return (
    <div className="mx-auto max-w-reading space-y-6">
      <div className="relative pl-4 border-l-2 border-accent">
        <Link href="/sentencias" className="font-mono text-xs text-ink-muted hover:text-accent transition-colors">
          ← sentencias
        </Link>
        <h1 className="font-mono text-2xl font-bold mt-1" style={{ color: "var(--color-accent)" }}>
          Unificar nombres de tribunales
        </h1>
        <p className="font-mono text-xs text-ink-muted mt-1 leading-relaxed">
          La misma sede aparece escrita de varias formas («Tribunal Apelaciones Penal 1º Tº», «Trib.Apel. Penal 1 T»), y en el filtro
          de tribunal figura dos veces. Acá se ve qué nombres se juntarían y bajo cuál (el más usado). No cambia nada hasta que
          toques el botón, y se puede deshacer. Las sentencias nuevas ya se guardan con el nombre existente.
        </p>
      </div>

      {merged && (
        <p role="status" className="rounded border border-accent bg-accent-soft px-4 py-3 font-mono text-xs text-ink">
          Listo: {nf.format(Number(merged))} sentencia(s) quedaron con el nombre común de su tribunal.
        </p>
      )}
      {undone && (
        <p role="status" className="rounded border border-line bg-surface px-4 py-3 font-mono text-xs text-ink">
          Deshecho: {nf.format(Number(undone))} sentencia(s) volvieron a su nombre anterior.
        </p>
      )}

      {groups.length === 0 ? (
        <p className="font-mono text-sm text-ink">No hay tribunales con más de un nombre.</p>
      ) : (
        <>
          <p className="font-mono text-sm text-ink">
            {nf.format(groups.length)} tribunal(es) con más de un nombre; cambiarían de nombre {nf.format(total - skipped)}{" "}
            sentencia(s){skipped ? ` (${nf.format(skipped)} repetida(s) se dejan como están: ver abajo)` : ""}.
          </p>
          <ul className="space-y-3">
            {groups.map((g) => (
              <li key={g.key} className="rounded border border-line bg-surface px-4 py-3">
                <p className="font-mono text-sm font-semibold text-ink">
                  {g.name} <span className="font-normal text-ink-muted">· queda este nombre</span>
                </p>
                <ul className="mt-1 space-y-0.5 font-mono text-xs text-ink-muted">
                  {g.variants.map((v) => (
                    <li key={v.court}>
                      {v.court === g.name ? "✓" : "←"} «{v.court}»: {nf.format(v.n)} sentencia(s){v.court === g.name ? "" : " pasan al nombre común"}
                    </li>
                  ))}
                </ul>
              </li>
            ))}
          </ul>
          <form action={mergeCourtsAction}>
            <button type="submit" className={btn} style={{ borderColor: "var(--color-accent)", color: "var(--color-accent)" }}>
              Unificar los nombres
            </button>
          </form>
        </>
      )}

      {conflicts.length > 0 && (
        <details className="rounded border border-line bg-surface px-4 py-3">
          <summary className="cursor-pointer font-mono text-sm font-semibold text-ink">
            {nf.format(conflicts.length)} sentencia(s) cargada(s) dos veces con nombres distintos del tribunal
          </summary>
          <p className="mt-2 font-mono text-xs text-ink-muted leading-relaxed">
            Es la misma sentencia (mismo tribunal, número y año) guardada dos veces. No se tocan: abrí cada una, quedate con la que
            tenga tus notas o el texto mejor, y borrá la otra. Después, volvé a unificar.
          </p>
          <ul className="mt-2 space-y-1 font-mono text-xs">
            {conflicts.map((c) => (
              <li key={`${c.key}|${c.judgmentNumber}|${c.year}`}>
                N° {c.judgmentNumber} ({c.year}):{" "}
                {c.items.map((i, k) => (
                  <span key={i.documentId}>
                    {k > 0 && " · "}
                    <Link href={`/doc/${i.documentId}`} className="underline hover:text-accent">
                      {i.court}
                    </Link>
                  </span>
                ))}
              </li>
            ))}
          </ul>
        </details>
      )}

      {last && (
        <form action={undoCourtsAction} className="flex flex-wrap items-center gap-3 border-t border-line pt-4">
          <input type="hidden" name="batchId" value={last.batchId} />
          <span className="font-mono text-xs text-ink-muted">
            Última unificación: {nf.format(last.count)} sentencia(s), {last.at.toLocaleString("es-UY", { timeZone: "America/Montevideo" })}.
          </span>
          <button type="submit" className={btn} style={{ borderColor: "var(--color-line)" }}>
            Deshacer
          </button>
        </form>
      )}
    </div>
  );
}
