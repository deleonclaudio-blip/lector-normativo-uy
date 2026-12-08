import Link from "next/link";
import { getDb } from "@/db/client";
import { SearchForm } from "@/components/SearchForm";
import { ContinueReading } from "@/components/ContinueReading";
import { listDocuments } from "@/lib/documents";
import { formatInstant } from "@/lib/format";
import { staleDays } from "@/lib/stale";

export const dynamic = "force-dynamic";

export default function HomePage() {
  const db = getDb();
  const docs = listDocuments(db);
  const known = db.$client.prepare("select id from documents").pluck().all() as string[];
  return (
    <div className="mx-auto max-w-reading space-y-10">
      <section className="space-y-4">
        <h1 className="font-serif text-3xl font-semibold">¿Qué norma buscás?</h1>
        <SearchForm size="lg" />
        <p className="text-sm text-ink-muted">
          Todas las palabras deben aparecer. Usá comillas para una frase exacta, <code>pena*</code> para buscar por
          prefijo, o escribí directamente <code>cpp 266</code>, <code>cp 310 bis</code> o <code>ley 19.293</code>.
        </p>
      </section>

      <ContinueReading known={known} />

      <section aria-labelledby="normas" className="space-y-3">
        <h2 id="normas" className="font-serif text-xl font-semibold">
          Normas cargadas
        </h2>
        {docs.length === 0 ? (
          <div className="rounded border border-dashed border-line bg-surface p-5 text-ink-muted">
            <p className="font-medium text-ink">Todavía no hay normas cargadas.</p>
            <p className="mt-2 text-sm">
              Cargá el corpus desde IMPO en la terminal (tarda un par de minutos):
              <br />
              <code className="break-all">npm run import -- --corpus</code>
            </p>
          </div>
        ) : (
          <ul className="divide-y divide-line rounded border border-line bg-surface">
            {docs.map((d) => (
              <li key={d.id}>
                <Link href={`/doc/${d.id}`} className="flex flex-wrap items-baseline justify-between gap-2 px-4 py-3 hover:bg-accent-soft">
                  <span className="font-medium">
                    {d.shortTitle ? <span className="mr-1 text-accent">{d.shortTitle}</span> : null}{" "}
                    {d.title}
                  </span>
                  <span className="text-sm text-ink-muted">
                    Texto al {formatInstant(d.fetchedAt)}
                    {d.source === "impo" && staleDays(d.fetchedAt) !== null ? (
                      <span className="ml-2 rounded bg-accent-soft px-1.5 font-medium text-accent">verificar</span>
                    ) : null}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
