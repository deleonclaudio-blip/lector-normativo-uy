import Link from "next/link";
import { getDb } from "@/db/client";
import { SearchForm } from "@/components/SearchForm";
import { listDocuments } from "@/lib/documents";
import { formatInstant } from "@/lib/format";

export const dynamic = "force-dynamic";

export default function HomePage() {
  const docs = listDocuments(getDb());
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

      <section aria-labelledby="normas" className="space-y-3">
        <h2 id="normas" className="font-serif text-xl font-semibold">
          Normas cargadas
        </h2>
        {docs.length === 0 ? (
          <div className="rounded border border-dashed border-line bg-surface p-5 text-ink-muted">
            <p className="font-medium text-ink">Todavía no hay normas cargadas.</p>
            <p className="mt-2 text-sm">
              Importá una desde IMPO en la terminal, por ejemplo:
              <br />
              <code className="break-all">npm run import -- https://www.impo.com.uy/bases/codigo-penal/9155-1933</code>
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
                  <span className="text-sm text-ink-muted">Actualizada al {formatInstant(d.fetchedAt)}</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
