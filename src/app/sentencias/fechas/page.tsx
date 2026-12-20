import type { Metadata } from "next";
import Link from "next/link";
import { getDb } from "@/db/client";
import { formatCivilDate } from "@/lib/format";
import { findDateMismatches, lastDateFixBatch, pendingHeaderDates, withContext } from "@/lib/dateFixes";
import { fixJudgmentDatesAction, undoJudgmentDatesAction } from "@/app/actions";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Fechas de sentencias a verificar" };

const PAGE = 200;
const one = (v: string | string[] | undefined) => (typeof v === "string" ? v.trim() : "");
const nf = new Intl.NumberFormat("es-UY");

export default async function DateFixesPage({ searchParams }: PageProps<"/sentencias/fechas">) {
  const sp = await searchParams;
  const db = getDb();
  const all = findDateMismatches(db);
  const clear = all.filter((m) => m.clear).length;
  const pages = Math.max(1, Math.ceil(all.length / PAGE));
  const page = Math.min(Math.max(1, Number(one(sp.pagina)) || 1), pages);
  const rows = withContext(db, all.slice((page - 1) * PAGE, page * PAGE));
  const pending = pendingHeaderDates(db);
  const last = lastDateFixBatch(db);
  const fixed = one(sp.corregidas);
  const undone = one(sp.deshechas);
  const btn =
    "rounded border px-3 py-1.5 font-mono text-xs font-semibold uppercase tracking-wide transition-colors hover:bg-accent hover:text-paper";

  return (
    <div className="mx-auto max-w-reading space-y-6">
      <div className="relative pl-4 border-l-2 border-accent">
        <Link href="/sentencias" className="font-mono text-xs text-ink-muted hover:text-accent transition-colors">
          ← sentencias
        </Link>
        <h1 className="font-mono text-2xl font-bold mt-1" style={{ color: "var(--color-accent)" }}>
          Fechas a verificar
        </h1>
        <p className="font-mono text-xs text-ink-muted mt-1 leading-relaxed">
          Sentencias cuya fecha registrada no coincide con la del encabezado del texto («Montevideo, 10 de setiembre de 2025»).
          Corregir pone la fecha del texto; la anterior queda guardada y se puede deshacer.
        </p>
      </div>

      {(fixed || undone) && (
        <p role="status" className="rounded border border-accent bg-surface px-4 py-2 font-mono text-xs text-ink">
          {fixed ? `Listo: ${nf.format(Number(fixed))} fecha(s) corregida(s).` : `Listo: ${nf.format(Number(undone))} fecha(s) volvieron a la anterior.`}
        </p>
      )}

      {pending > 0 && (
        <p role="status" className="rounded border border-line bg-surface px-4 py-2 font-mono text-xs text-ink-muted">
          Todavía estoy leyendo los encabezados de {nf.format(pending)} sentencia(s); la lista puede crecer. Recargá en un par de minutos.
        </p>
      )}

      {last && (
        <form action={undoJudgmentDatesAction} className="flex flex-wrap items-center gap-3 rounded border border-line bg-surface px-4 py-3">
          <input type="hidden" name="batchId" value={last.batchId} />
          <span className="font-mono text-xs text-ink-muted">
            Última corrección: {nf.format(last.count)} sentencia(s), el {last.fixedAt.toLocaleString("es-UY", { timeZone: "America/Montevideo", dateStyle: "short", timeStyle: "short" })}
          </span>
          <button type="submit" className={btn} style={{ borderColor: "var(--color-accent)", color: "var(--color-accent)" }}>
            Deshacer esa corrección
          </button>
        </form>
      )}

      {all.length === 0 ? (
        <p className="font-mono text-sm text-ink">No hay sentencias con la fecha a verificar.</p>
      ) : (
        <>
          <p className="font-mono text-xs text-ink-muted">
            {nf.format(all.length)} a verificar: {nf.format(clear)} {clear === 1 ? "caso claro" : "casos claros"} (la fecha sigue a la ciudad, es anterior a la registrada por
            menos de 120 días y coincide con el año del número) y {nf.format(all.length - clear)} para mirar una por una.
          </p>

          {clear > 0 && (
            <form action={fixJudgmentDatesAction}>
              <input type="hidden" name="todos" value="claros" />
              <button type="submit" className={btn} style={{ borderColor: "var(--color-accent)", color: "var(--color-accent)" }}>
                {clear === 1 ? "Corregir el caso claro" : `Corregir los ${nf.format(clear)} casos claros`}
              </button>
            </form>
          )}

          <form action={fixJudgmentDatesAction} className="space-y-3">
            <ul className="space-y-2">
              {rows.map((m) => (
                <li key={m.documentId} className="rounded border border-line bg-surface px-4 py-3">
                  <label className="flex gap-3">
                    <input type="checkbox" name="id" value={m.documentId} defaultChecked={m.clear} className="mt-1 accent-[var(--color-accent)]" />
                    <span className="min-w-0 space-y-1">
                      <span className="block font-mono text-xs text-ink">
                        <Link href={`/doc/${m.documentId}`} className="underline hover:text-accent">
                          {m.court} · Sentencia N° {m.judgmentNumber ?? "s/n"}
                        </Link>
                      </span>
                      <span className="block font-mono text-xs">
                        <span className="text-ink-muted">registrada:</span> {formatCivilDate(m.registered)}{" "}
                        <span className="text-ink-muted">→ texto:</span>{" "}
                        <strong style={{ color: "var(--color-accent)" }}>{formatCivilDate(m.header)}</strong>
                      </span>
                      <span className="block font-serif text-sm text-ink-muted break-words">{m.context}</span>
                      {m.reasons.length > 0 && <span className="block font-mono text-xs text-ink-muted">Mirar: {m.reasons.join("; ")}.</span>}
                    </span>
                  </label>
                </li>
              ))}
            </ul>
            <button type="submit" className={btn} style={{ borderColor: "var(--color-accent)", color: "var(--color-accent)" }}>
              Corregir las marcadas de esta página
            </button>
          </form>

          {pages > 1 && (
            <nav aria-label="Páginas" className="flex gap-3 font-mono text-xs">
              {page > 1 && <Link href={`/sentencias/fechas?pagina=${page - 1}`} className="underline hover:text-accent">← anterior</Link>}
              <span className="text-ink-muted">página {page} de {pages}</span>
              {page < pages && <Link href={`/sentencias/fechas?pagina=${page + 1}`} className="underline hover:text-accent">siguiente →</Link>}
            </nav>
          )}
        </>
      )}
    </div>
  );
}
