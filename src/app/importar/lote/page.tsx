import type { Metadata } from "next";
import Link from "next/link";
import { getDb } from "@/db/client";
import { batchRunning, readBatch, topUnloadedLaws, treatyStatus } from "@/lib/impoBatch";
import { loadBatchAction } from "@/app/actions";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Carga en lote" };

const when = (t: string) => new Date(t).toLocaleString("es-UY", { timeZone: "America/Montevideo", dateStyle: "short", timeStyle: "short" });
const GROUPS = { ddhh: "Derechos humanos", penal: "Derecho penal internacional", extradicion: "Extradición", cooperacion: "Cooperación penal y Mercosur" } as const;
const lawLabel = (n: string) => `Ley ${n.replace(/\B(?=(\d{3})+(?!\d))/g, ".")}`;

export default async function BatchPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const db = getDb();
  const treaties = treatyStatus(db);
  const laws = topUnloadedLaws(db);
  const running = batchRunning();
  const last = readBatch(db).last;
  const missing = treaties.filter((t) => !t.documentId).length + laws.length;

  return (
    <div className="mx-auto max-w-reading space-y-6">
      <div className="relative pl-4 border-l-2 border-accent">
        <Link href="/importar" className="font-mono text-xs text-ink-muted hover:text-accent transition-colors">
          ← importar norma
        </Link>
        <h1 className="font-mono text-2xl font-bold mt-1" style={{ color: "var(--color-accent)" }}>
          Carga en lote
        </h1>
        <p className="font-mono text-xs text-ink-muted mt-1 leading-relaxed">
          Tratados ratificados por Uruguay con texto en IMPO, y las leyes que más citan tus sentencias y todavía no están en la base. Se
          traen de IMPO de a una, despacio; después quedan en la revisión semanal como cualquier norma.
        </p>
      </div>

      <div role="status" className="rounded border border-line bg-surface px-4 py-3 font-mono text-xs text-ink-muted space-y-2 leading-relaxed">
        {running ? (
          <p className="text-ink">
            Cargando: {running.done} de {running.total} ({running.current}). Recargá la página para ver el avance.
          </p>
        ) : (
          <>
            {sp.iniciada && !last && <p>Carga iniciada.</p>}
            {last && (
              <p>
                Última carga: {when(last.at)} · {last.loaded.length} norma(s) cargadas
                {last.failed.length > 0 && ` · ${last.failed.length} sin cargar`}
              </p>
            )}
            {missing > 0 ? (
              <form action={loadBatchAction}>
                <button
                  type="submit"
                  className="rounded border border-accent bg-accent-soft px-4 py-2 font-mono text-xs font-semibold uppercase tracking-wider text-accent transition-all hover:bg-accent hover:text-paper"
                >
                  Cargar lo que falta ({missing})
                </button>
              </form>
            ) : (
              <p>Ya está todo cargado.</p>
            )}
          </>
        )}
        {last && last.failed.length > 0 && (
          <ul className="space-y-0.5">
            {last.failed.map((f) => (
              <li key={f.label}>
                ✗ {f.label}: {f.error}
              </li>
            ))}
          </ul>
        )}
      </div>

      {(Object.keys(GROUPS) as (keyof typeof GROUPS)[]).map((g) => (
        <section key={g} className="space-y-2">
          <h2 className="font-mono text-sm font-bold uppercase tracking-wide text-ink">{GROUPS[g]}</h2>
          <ul className="space-y-1 font-mono text-xs">
            {treaties
              .filter((t) => t.group === g)
              .map((t) => (
                <li key={t.path} className="flex gap-2">
                  <span aria-hidden>{t.documentId ? "✓" : "·"}</span>
                  {t.documentId ? (
                    <Link href={`/doc/${t.documentId}`} className="text-accent hover:underline">
                      {t.instruments[0].title}
                    </Link>
                  ) : (
                    <span className="text-ink-muted">{t.instruments[0].title} (falta)</span>
                  )}
                  {t.instruments.length > 1 && <span className="text-ink-muted">+ {t.instruments.length - 1} en la misma página</span>}
                </li>
              ))}
          </ul>
        </section>
      ))}

      <section className="space-y-2">
        <h2 className="font-mono text-sm font-bold uppercase tracking-wide text-ink">Leyes más citadas en tus sentencias que faltan</h2>
        {laws.length ? (
          <ul className="space-y-1 font-mono text-xs text-ink-muted">
            {laws.map((l) => (
              <li key={l.number}>
                {lawLabel(l.number)} · citada en {l.judgments} sentencia(s)
              </li>
            ))}
          </ul>
        ) : (
          <p className="font-mono text-xs text-ink-muted">Ninguna citada en 5 sentencias o más.</p>
        )}
      </section>

      <p className="font-mono text-xs text-ink-muted leading-relaxed">
        No están: las Reglas Mandela y otras reglas de la ONU (son resoluciones, no tratados, y no están en IMPO); las convenciones
        interamericanas contra la Corrupción y para Prevenir y Sancionar la Tortura (IMPO solo tiene la ley que las aprueba, sin el texto);
        y el tratado bilateral de extradición con Brasil (no lo encontré en IMPO; con Brasil rige el Acuerdo de Extradición del Mercosur, que sí está).
      </p>
    </div>
  );
}
