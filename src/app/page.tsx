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

      {/* Hero — búsqueda */}
      <section className="space-y-5">
        <div className="relative pl-4 border-l-2 border-accent">
          <p
            className="font-mono text-xs tracking-widest uppercase mb-1"
            style={{ color: "var(--color-accent)", opacity: 0.6 }}
          >
            Sistema de consulta normativa &gt; Uruguay
          </p>
          <h1
            className="font-mono text-2xl font-bold leading-tight"
            style={{
              color: "var(--color-accent)",
              textShadow: "0 0 12px rgba(0,255,65,0.5), 0 0 30px rgba(0,255,65,0.2)",
            }}
          >
            ¿Qué norma buscás?
          </h1>
        </div>
        <SearchForm size="lg" />
        <p className="font-mono text-xs text-ink-muted leading-relaxed">
          Todas las palabras deben aparecer.{" "}
          <code className="text-accent opacity-70">"frase exacta"</code> ·{" "}
          <code className="text-accent opacity-70">pena*</code> para prefijo ·{" "}
          <code className="text-accent opacity-70">cpp 266</code> ·{" "}
          <code className="text-accent opacity-70">cp 310 bis</code>
        </p>
      </section>

      <ContinueReading known={known} />

      {/* Normas cargadas */}
      <section aria-labelledby="normas" className="space-y-3">
        <div className="flex items-center gap-3">
          <span
            className="font-mono text-xs tracking-widest uppercase"
            style={{ color: "var(--color-accent)", opacity: 0.5 }}
          >
            //
          </span>
          <h2
            id="normas"
            className="font-mono text-sm font-semibold tracking-widest uppercase"
            style={{ color: "var(--color-cyan)" }}
          >
            Corpus normativo
          </h2>
          <div className="flex-1 h-px bg-gradient-to-r from-line to-transparent" />
          {docs.length > 0 && (
            <span className="font-mono text-xs text-ink-muted">
              {docs.length} norma{docs.length !== 1 ? "s" : ""}
            </span>
          )}
        </div>

        {docs.length === 0 ? (
          <div className="rounded border border-line bg-surface p-5 font-mono text-xs">
            <p className="text-accent mb-1">// Sin normas cargadas</p>
            <p className="text-ink-muted">Importá el corpus desde IMPO en la terminal:</p>
            <code className="block mt-2 text-accent opacity-70 break-all">npm run import -- --corpus</code>
          </div>
        ) : (
          <ul className="divide-y divide-line rounded border border-line bg-surface overflow-hidden">
            {docs.map((d) => (
              <li key={d.id}>
                <Link
                  href={`/doc/${d.id}`}
                  className="flex flex-wrap items-baseline justify-between gap-2 px-4 py-3 transition-colors hover:bg-accent-soft group"
                >
                  <span className="font-mono text-sm">
                    {d.shortTitle ? (
                      <span
                        className="mr-2 font-bold group-hover:drop-shadow-[0_0_6px_rgba(0,255,65,0.5)]"
                        style={{ color: "var(--color-accent)" }}
                      >
                        {d.shortTitle}
                      </span>
                    ) : null}
                    <span className="text-ink">{d.title}</span>
                  </span>
                  <span className="font-mono text-xs text-ink-muted">
                    {formatInstant(d.fetchedAt)}
                    {d.source === "impo" && staleDays(d.fetchedAt) !== null ? (
                      <span
                        className="ml-2 rounded px-1.5 font-bold"
                        style={{
                          color: "var(--color-accent)",
                          background: "var(--color-accent-soft)",
                          border: "1px solid rgba(0,255,65,0.2)",
                        }}
                      >
                        verificar
                      </span>
                    ) : null}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Panel de acceso rápido */}
      <section aria-labelledby="accesos" className="space-y-3">
        <div className="flex items-center gap-3">
          <span className="font-mono text-xs opacity-50" style={{ color: "var(--color-accent)" }}>//</span>
          <h2
            id="accesos"
            className="font-mono text-sm font-semibold tracking-widest uppercase"
            style={{ color: "var(--color-cyan)" }}
          >
            Accesos rápidos
          </h2>
          <div className="flex-1 h-px bg-gradient-to-r from-line to-transparent" />
        </div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {[
            { href: "/explorar", label: "Explorar", sub: "normas", icon: "◈" },
            { href: "/sentencias", label: "Sentencias", sub: "jurisprudencia", icon: "⬡" },
            { href: "/favoritos", label: "Favoritos", sub: "guardados", icon: "◇" },
            { href: "/notas", label: "Notas", sub: "anotaciones", icon: "◻" },
          ].map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="group flex flex-col items-start gap-1 rounded border border-line bg-surface p-4 transition-all hover:border-accent hover:bg-accent-soft"
            >
              <span
                className="font-mono text-lg leading-none group-hover:drop-shadow-[0_0_8px_rgba(0,255,65,0.6)] transition-all"
                style={{ color: "var(--color-accent)", opacity: 0.5 }}
              >
                {item.icon}
              </span>
              <span className="font-mono text-xs font-semibold uppercase tracking-wider text-ink group-hover:text-accent transition-colors">
                {item.label}
              </span>
              <span className="font-mono text-xs text-ink-muted">{item.sub}</span>
            </Link>
          ))}
        </div>
      </section>
    </div>
  );
}
