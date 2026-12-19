import { getDb } from "@/db/client";
import { ContinueReading } from "@/components/ContinueReading";
import { listDocuments } from "@/lib/documents";
import { HomeTabsView } from "@/components/HomeTabsView";
import { StatsBar } from "@/components/StatsBar";
import { SearchAutocomplete } from "@/components/SearchAutocomplete";
import { CadefLogo } from "@/components/CadefLogo";

export const dynamic = "force-dynamic";

export default function HomePage() {
  const db = getDb();
  const docs = listDocuments(db);

  const vigRows = db.$client
    .prepare(
      `SELECT document_id,
              COUNT(*) AS total,
              SUM(CASE WHEN
                (LOWER(source_notes) LIKE '%derogado por:%' OR LOWER(source_notes) LIKE '%derogada por:%'
                 OR LOWER(source_notes) LIKE '%suprimido por:%' OR LOWER(source_notes) LIKE '%suprimida por:%')
                AND LOWER(source_notes) NOT LIKE '%anteriormente derogado%'
                AND LOWER(source_notes) NOT LIKE '%anteriormente suprimido%'
              THEN 1 ELSE 0 END) AS derogated
       FROM sections WHERE level='articulo' GROUP BY document_id`,
    )
    .all() as Array<{ document_id: string; total: number; derogated: number }>;

  const vigMap = new Map<string, "vigente" | "derogado" | "parcial">();
  for (const r of vigRows) {
    if (r.total === 0) continue;
    vigMap.set(r.document_id, r.derogated === 0 ? "vigente" : r.derogated >= r.total ? "derogado" : "parcial");
  }

  const docsWithVig = docs.map((d) => ({ ...d, vigencia: vigMap.get(d.id) ?? ("vigente" as const) }));
  const totalNormas  = (db.$client.prepare("select count(*) from documents where kind != 'sentencia'").pluck().get() as number) ?? 0;
  const totalSents   = (db.$client.prepare("select count(*) from documents where kind = 'sentencia'").pluck().get() as number) ?? 0;
  const totalArts    = (db.$client.prepare("select count(*) from sections where level='articulo'").pluck().get() as number) ?? 0;
  const totalNotas   = (db.$client.prepare("select count(*) from notes").pluck().get() as number) ?? 0;
  const totalFavs    = (db.$client.prepare("select count(*) from favorites").pluck().get() as number) ?? 0;

  const stats = [
    { label: "normas",     value: totalNormas, href: "/explorar" },
    { label: "sentencias", value: totalSents,  href: "/sentencias" },
    { label: "artículos",  value: totalArts },
    { label: "notas",      value: totalNotas,  href: "/notas" },
    { label: "favoritos",  value: totalFavs,   href: "/favoritos" },
  ];

  return (
    <div className="mx-auto max-w-reading space-y-6">
      {/* Logo */}
      <div className="pt-2 pb-1 anim-float">
        <CadefLogo variant="full" className="w-full max-w-sm h-auto" />
      </div>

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
        <SearchAutocomplete docs={docsWithVig.map((d) => ({ id: d.id, title: d.title, shortTitle: d.shortTitle, number: d.number, year: d.year }))} />
        <p className="font-mono text-xs text-ink-muted leading-relaxed">
          <code className="text-accent opacity-70">"frase exacta"</code> ·{" "}
          <code className="text-accent opacity-70">pena*</code> prefijo ·{" "}
          <code className="text-accent opacity-70">cpp 266</code> ·{" "}
          <code className="text-accent opacity-70">sentencia 420/2020</code>
        </p>
      </section>

      {/* Stats HUD */}
      {totalNormas + totalSents > 0 && <StatsBar stats={stats} />}

      <ContinueReading />

      {/* Grid de normas y calculadoras */}
      <HomeTabsView docs={docsWithVig} />
    </div>
  );
}
