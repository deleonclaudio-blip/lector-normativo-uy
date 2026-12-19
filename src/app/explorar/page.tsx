import type { Metadata } from "next";
import Link from "next/link";
import { getDb } from "@/db/client";
import { listDocuments } from "@/lib/documents";
import { formatCivilDate } from "@/lib/format";
import { KIND_LABEL } from "@/lib/labels";
import { staleDays } from "@/lib/stale";
import { ExplorarItem, type ArticlePreview } from "@/components/ExplorarItem";
import { ExplorarUpdateButton } from "@/components/ExplorarUpdateButton";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Explorar" };

const KIND_ORDER = ["constitucion", "codigo", "texto_ordenado", "ley", "decreto_ley", "decreto", "resolucion", "acordada_scj", "sentencia", "otro"];
const PLURAL: Record<string, string> = {
  constitucion: "Constitución",
  codigo: "Códigos",
  texto_ordenado: "Textos ordenados",
  ley: "Leyes",
  decreto_ley: "Decretos-ley",
  decreto: "Decretos",
  resolucion: "Resoluciones",
  acordada_scj: "Acordadas de la SCJ",
  sentencia: "Sentencias",
  otro: "Otros",
};

type DocVig = "vigente" | "derogado" | "parcial";

const VIG_FILTER_VALUES = ["", "vigente", "parcial", "derogado"] as const;
type VigFilter = (typeof VIG_FILTER_VALUES)[number];
const VIG_FILTER_LABEL: Record<VigFilter, string> = {
  "": "Todos",
  vigente: "Vigentes",
  parcial: "Con cambios",
  derogado: "Derogados",
};

export default async function ExplorePage({ searchParams }: PageProps<"/explorar">) {
  const { orden, vig: vigParam } = await searchParams;
  const byYear = orden === "anio";
  const vigFilter: VigFilter = VIG_FILTER_VALUES.includes(vigParam as VigFilter) ? (vigParam as VigFilter) : "";
  const db = getDb();
  // solo normas: las sentencias tienen su propia página (con 13.000, esta pesaba 18 MB)
  const docs = listDocuments(db);
  const totalSents = (db.$client.prepare("SELECT COUNT(*) AS n FROM documents WHERE kind = 'sentencia'").get() as { n: number }).n;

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

  const vigMap = new Map<string, DocVig>();
  for (const r of vigRows) {
    if (r.total === 0) continue;
    vigMap.set(r.document_id, r.derogated === 0 ? "vigente" : r.derogated >= r.total ? "derogado" : "parcial");
  }

  const VIG_DOT: Record<Exclude<DocVig, "vigente">, { color: string; label: string }> = {
    derogado: { color: "var(--color-vig-derogado)", label: "Derogado" },
    parcial:  { color: "var(--color-vig-parcial)",  label: "Parcialmente derogado" },
  };

  function explorarHref(o: { orden?: string; vig?: VigFilter }) {
    const p = new URLSearchParams();
    const ord = o.orden ?? (byYear ? "anio" : "");
    if (ord) p.set("orden", ord);
    const v = o.vig ?? vigFilter;
    if (v) p.set("vig", v);
    const s = p.toString();
    return s ? `/explorar?${s}` : "/explorar";
  }

  const visibleDocs = vigFilter
    ? docs.filter((d) => {
        const v = vigMap.get(d.id);
        if (vigFilter === "vigente") return v === "vigente" || v === undefined;
        return v === vigFilter;
      })
    : docs;

  const groups = new Map<string, typeof docs>();
  for (const d of visibleDocs) {
    const k = byYear ? String(d.promulgatedAt?.slice(0, 4) ?? d.year ?? "Sin fecha") : d.kind;
    const list = groups.get(k);
    if (list) list.push(d);
    else groups.set(k, [d]);
  }
  const keys = [...groups.keys()].sort(
    byYear ? (a, b) => b.localeCompare(a) : (a, b) => KIND_ORDER.indexOf(a) - KIND_ORDER.indexOf(b),
  );
  for (const list of groups.values()) {
    list.sort((a, b) => (b.promulgatedAt ?? "").localeCompare(a.promulgatedAt ?? "") || a.title.localeCompare(b.title, "es"));
  }

  const previewRows = db.$client
    .prepare(
      `SELECT document_id, number, heading, SUBSTR(text, 1, 160) AS preview
       FROM (
         SELECT document_id, number, heading, text,
                ROW_NUMBER() OVER (PARTITION BY document_id ORDER BY CAST(number AS REAL)) AS rn
         FROM sections WHERE level='articulo' AND text IS NOT NULL AND text != ''
       ) WHERE rn <= 3`,
    )
    .all() as Array<{ document_id: string; number: string | null; heading: string | null; preview: string }>;

  const previewMap = new Map<string, ArticlePreview[]>();
  for (const r of previewRows) {
    const list = previewMap.get(r.document_id) ?? [];
    list.push({ number: r.number, heading: r.heading, preview: r.preview });
    previewMap.set(r.document_id, list);
  }

  const totalDocs = visibleDocs.length;

  return (
    <div className="mx-auto max-w-reading space-y-6">
      {/* Header HUD */}
      <div className="border-b border-line pb-4">
        <div className="flex items-center gap-2">
          <span className="font-mono text-xs opacity-40" style={{ color: "var(--color-accent)" }}>//</span>
          <h1 className="font-mono text-lg font-bold uppercase tracking-widest" style={{ color: "var(--color-accent)" }}>
            Explorar
          </h1>
          {docs.length > 0 && (
            <span className="font-mono text-xs text-ink-muted">
              [{totalDocs}{vigFilter ? `/${docs.length}` : ""} normas]
            </span>
          )}
        </div>
        {totalSents > 0 && (
          <p className="mt-2 font-mono text-xs text-ink-muted">
            Las sentencias ({totalSents.toLocaleString("es-UY")}) están en{" "}
            <Link href="/sentencias" className="text-accent underline hover:no-underline">
              Sentencias
            </Link>
            , con búsqueda y filtros por tribunal y año.
          </p>
        )}
      </div>

      {/* Agrupar */}
      <nav aria-label="Agrupar" className="flex gap-2">
        <Link
          href={explorarHref({ orden: "" })}
          aria-current={!byYear ? "page" : undefined}
          className={`rounded border px-3 py-1 font-mono text-xs font-semibold uppercase tracking-wide transition-all ${
            !byYear
              ? "border-accent bg-accent-soft text-accent"
              : "border-line text-ink-muted hover:border-accent hover:text-accent"
          }`}
        >
          Por tipo
        </Link>
        <Link
          href={explorarHref({ orden: "anio" })}
          aria-current={byYear ? "page" : undefined}
          className={`rounded border px-3 py-1 font-mono text-xs font-semibold uppercase tracking-wide transition-all ${
            byYear
              ? "border-accent bg-accent-soft text-accent"
              : "border-line text-ink-muted hover:border-accent hover:text-accent"
          }`}
        >
          Por año
        </Link>
      </nav>

      {/* Filtro vigencia */}
      <nav aria-label="Filtrar por vigencia" className="flex flex-wrap gap-2">
        {VIG_FILTER_VALUES.map((v) => {
          const active = vigFilter === v;
          const dotColor = v === "derogado" ? "var(--color-vig-derogado)" : v === "parcial" ? "var(--color-vig-parcial)" : null;
          return (
            <Link
              key={v}
              href={explorarHref({ vig: v })}
              aria-current={active ? "page" : undefined}
              className={`inline-flex items-center gap-1.5 rounded border px-3 py-1 font-mono text-xs font-semibold uppercase tracking-wide transition-all ${
                active
                  ? "border-accent bg-accent-soft text-accent"
                  : "border-line text-ink-muted hover:border-accent hover:text-accent"
              }`}
            >
              {dotColor && (
                <span
                  className="inline-block rounded-full"
                  style={{ width: 6, height: 6, backgroundColor: dotColor, flexShrink: 0 }}
                />
              )}
              {VIG_FILTER_LABEL[v]}
            </Link>
          );
        })}
      </nav>

      {docs.length === 0 ? (
        <p className="rounded border border-dashed border-line bg-surface p-5 font-mono text-xs text-ink-muted">
          // Todavía no hay nada cargado.
        </p>
      ) : visibleDocs.length === 0 ? (
        <p className="rounded border border-dashed border-line bg-surface p-5 font-mono text-xs text-ink-muted">
          // No hay normas con ese estado de vigencia.
        </p>
      ) : (
        <div className="stagger-list space-y-6">
        {keys.map((k) => {
          const group = groups.get(k)!;
          return (
            <section key={k} aria-labelledby={`g-${k}`} className="space-y-2">
              {/* Section header */}
              <div className="reveal flex items-center gap-2">
                <span className="font-mono text-xs opacity-40" style={{ color: "var(--color-cyan)" }}>//</span>
                <h2
                  id={`g-${k}`}
                  className="font-mono text-xs font-bold uppercase tracking-widest"
                  style={{ color: "var(--color-cyan)" }}
                >
                  {byYear ? k : (PLURAL[k] ?? k)}
                </h2>
                <span className="font-mono text-xs text-ink-muted">[{group.length}]</span>
                <div className="flex-1 h-px bg-line" />
              </div>

              {/* Items */}
              <ul className="stagger-list space-y-1">
                {group.map((d) => (
                  <li key={d.id}>
                    <ExplorarItem previews={previewMap.get(d.id) ?? []}>
                    <Link
                      href={`/doc/${d.id}`}
                      className="calc-card group flex flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5 rounded border border-transparent px-3 py-2 hover:border-accent hover:bg-s1"
                    >
                      <span className="flex items-baseline gap-2 font-mono text-sm text-ink">
                        {(() => {
                          const v = vigMap.get(d.id);
                          const dot = v && v !== "vigente" ? VIG_DOT[v] : null;
                          return dot ? (
                            <span
                              className="relative top-px inline-block shrink-0 rounded-full"
                              style={{ width: 7, height: 7, backgroundColor: dot.color }}
                              title={dot.label}
                              aria-label={dot.label}
                            />
                          ) : null;
                        })()}
                        {d.shortTitle && d.kind !== "sentencia" ? (
                          <span className="font-bold transition-colors group-hover:drop-shadow-[0_0_6px_rgba(var(--accent-c),0.5)]" style={{ color: "var(--color-accent)" }}>
                            {d.shortTitle}
                          </span>
                        ) : null}
                        <span className="font-serif text-sm">{d.title}</span>
                      </span>
                      <span className="flex flex-wrap items-center gap-x-2 font-mono text-xs text-ink-muted">
                        <span>
                          {byYear ? `${KIND_LABEL[d.kind] ?? d.kind} · ` : ""}
                          {d.promulgatedAt ? formatCivilDate(d.promulgatedAt) : ""}
                        </span>
                        {d.source === "impo" && staleDays(d.fetchedAt) !== null && (
                          <span className="flex items-center gap-1.5">
                            <span
                              className="rounded px-1 font-mono text-[0.6rem] font-bold"
                              style={{ color: "var(--color-accent)", background: "rgba(var(--accent-c),0.08)", border: "1px solid rgba(var(--accent-c),0.2)" }}
                              title={`Sin verificar hace ${staleDays(d.fetchedAt)} días`}
                            >
                              {staleDays(d.fetchedAt)}d
                            </span>
                            {d.sourceUrl && (
                              <ExplorarUpdateButton sourceUrl={d.sourceUrl} />
                            )}
                          </span>
                        )}
                      </span>
                    </Link>
                    </ExplorarItem>
                  </li>
                ))}
              </ul>
            </section>
          );
        })}
        </div>
      )}
    </div>
  );
}
