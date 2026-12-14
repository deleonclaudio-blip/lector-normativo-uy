import type { Metadata } from "next";
import Link from "next/link";
import { getDb } from "@/db/client";
import { listDocuments } from "@/lib/documents";
import { formatCivilDate } from "@/lib/format";
import { KIND_LABEL } from "@/lib/labels";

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

export default async function ExplorePage({ searchParams }: PageProps<"/explorar">) {
  const { orden } = await searchParams;
  const byYear = orden === "anio";
  const docs = listDocuments(getDb(), { withJudgments: true });

  const groups = new Map<string, typeof docs>();
  for (const d of docs) {
    const k = byYear ? String(d.promulgatedAt?.slice(0, 4) ?? d.year ?? "Sin fecha") : d.kind;
    groups.set(k, [...(groups.get(k) ?? []), d]);
  }
  const keys = [...groups.keys()].sort(
    byYear ? (a, b) => b.localeCompare(a) : (a, b) => KIND_ORDER.indexOf(a) - KIND_ORDER.indexOf(b),
  );
  for (const list of groups.values()) {
    list.sort((a, b) => (b.promulgatedAt ?? "").localeCompare(a.promulgatedAt ?? "") || a.title.localeCompare(b.title, "es"));
  }

  const totalDocs = docs.length;

  return (
    <div className="mx-auto max-w-reading space-y-6">
      {/* Header HUD */}
      <div className="border-b border-line pb-4">
        <div className="flex items-center gap-2">
          <span className="font-mono text-xs opacity-40" style={{ color: "var(--color-accent)" }}>//</span>
          <h1 className="font-mono text-lg font-bold uppercase tracking-widest" style={{ color: "var(--color-accent)" }}>
            Explorar
          </h1>
          {totalDocs > 0 && (
            <span className="font-mono text-xs text-ink-muted">[{totalDocs} normas]</span>
          )}
        </div>
      </div>

      {/* Tabs */}
      <nav aria-label="Agrupar" className="flex gap-2">
        <Link
          href="/explorar"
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
          href="/explorar?orden=anio"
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

      {docs.length === 0 ? (
        <p className="rounded border border-dashed border-line bg-surface p-5 font-mono text-xs text-ink-muted">
          // Todavía no hay nada cargado.
        </p>
      ) : (
        keys.map((k) => {
          const group = groups.get(k)!;
          return (
            <section key={k} aria-labelledby={`g-${k}`} className="space-y-2">
              {/* Section header */}
              <div className="flex items-center gap-2">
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
                    <Link
                      href={`/doc/${d.id}`}
                      className="calc-card group flex flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5 rounded border border-transparent px-3 py-2 hover:border-accent hover:bg-surface"
                    >
                      <span className="font-mono text-sm text-ink">
                        {d.shortTitle && d.kind !== "sentencia" ? (
                          <span className="mr-2 font-bold transition-colors group-hover:drop-shadow-[0_0_6px_rgba(0,255,65,0.5)]" style={{ color: "var(--color-accent)" }}>
                            {d.shortTitle}
                          </span>
                        ) : null}
                        <span className="font-serif text-sm">{d.title}</span>
                      </span>
                      <span className="font-mono text-xs text-ink-muted">
                        {byYear ? `${KIND_LABEL[d.kind] ?? d.kind} · ` : ""}
                        {d.promulgatedAt ? formatCivilDate(d.promulgatedAt) : ""}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          );
        })
      )}
    </div>
  );
}
