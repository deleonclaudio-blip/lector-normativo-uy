import { getDb } from "@/db/client";
import { SearchForm } from "@/components/SearchForm";
import { ContinueReading } from "@/components/ContinueReading";
import { listDocuments } from "@/lib/documents";
import { HomeTabsView } from "@/components/HomeTabsView";
import { CountUp } from "@/components/CountUp";

export const dynamic = "force-dynamic";

export default function HomePage() {
  const db = getDb();
  const docs = listDocuments(db);
  const known = db.$client.prepare("select id from documents").pluck().all() as string[];

  const totalNormas  = (db.$client.prepare("select count(*) from documents").pluck().get() as number) ?? 0;
  const totalArts    = (db.$client.prepare("select count(*) from sections where level='articulo'").pluck().get() as number) ?? 0;
  const totalNotas   = (db.$client.prepare("select count(*) from notes").pluck().get() as number) ?? 0;
  const totalFavs    = (db.$client.prepare("select count(*) from favorites").pluck().get() as number) ?? 0;

  const stats = [
    { label: "normas",    value: totalNormas },
    { label: "artículos", value: totalArts   },
    { label: "notas",     value: totalNotas  },
    { label: "favoritos", value: totalFavs   },
  ];

  return (
    <div className="mx-auto max-w-reading space-y-6">
      {/* Búsqueda */}
      <section className="space-y-3">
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
          <code className="text-accent opacity-70">"frase exacta"</code> ·{" "}
          <code className="text-accent opacity-70">pena*</code> prefijo ·{" "}
          <code className="text-accent opacity-70">cpp 266</code> ·{" "}
          <code className="text-accent opacity-70">sentencia 420/2020</code>
        </p>
      </section>

      {/* Stats HUD */}
      {totalNormas > 0 && (
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {stats.map((s) => (
            <div
              key={s.label}
              className="rounded border border-line bg-surface px-3 py-2.5 text-center"
              style={{ boxShadow: "inset 0 0 0 1px rgba(0,255,65,0.04)" }}
            >
              <p
                className="font-mono text-lg font-bold tabular-nums leading-none"
                style={{ color: "var(--color-accent)", textShadow: "0 0 10px rgba(0,255,65,0.45)" }}
              >
                <CountUp value={s.value} />
              </p>
              <p className="mt-1 font-mono text-xs uppercase tracking-widest text-ink-muted">
                {s.label}
              </p>
            </div>
          ))}
        </div>
      )}

      <ContinueReading known={known} />

      {/* Grid de normas y calculadoras */}
      <HomeTabsView docs={docs} />
    </div>
  );
}
