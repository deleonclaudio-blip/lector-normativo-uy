import type { Metadata } from "next";
import Link from "next/link";
import { getDb } from "@/db/client";
import { listDocuments } from "@/lib/documents";
import { formatCivilDate } from "@/lib/format";
import { KIND_LABEL } from "@/lib/labels";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Explorar" };

// Orden de los grupos: de la norma de mayor rango a la sentencia.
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

  const tab = (href: string, label: string, active: boolean) => (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={`rounded-full border px-3 py-1 text-sm ${active ? "border-accent bg-accent-soft text-accent" : "border-line text-ink-muted hover:border-accent"}`}
    >
      {label}
    </Link>
  );

  return (
    <div className="mx-auto max-w-reading space-y-6">
      <h1 className="font-serif text-2xl font-semibold">Explorar</h1>
      <nav aria-label="Agrupar" className="flex gap-2">
        {tab("/explorar", "Por tipo", !byYear)}
        {tab("/explorar?orden=anio", "Por año", byYear)}
      </nav>
      {docs.length === 0 ? (
        <p className="rounded border border-dashed border-line bg-surface p-5 text-ink-muted">Todavía no hay nada cargado.</p>
      ) : (
        keys.map((k) => (
          <section key={k} aria-labelledby={`g-${k}`} className="space-y-2">
            <h2 id={`g-${k}`} className="font-serif text-lg font-semibold">
              {byYear ? k : (PLURAL[k] ?? k)} <span className="text-sm font-normal text-ink-muted">({groups.get(k)!.length})</span>
            </h2>
            <ul className="divide-y divide-line rounded border border-line bg-surface">
              {groups.get(k)!.map((d) => (
                <li key={d.id}>
                  <Link href={`/doc/${d.id}`} className="flex flex-wrap items-baseline justify-between gap-2 px-4 py-2.5 hover:bg-accent-soft">
                    <span>
                      {d.shortTitle && d.kind !== "sentencia" ? <span className="mr-1 font-medium text-accent">{d.shortTitle}</span> : null}{" "}
                      {d.title}
                    </span>
                    <span className="text-sm text-ink-muted">
                      {byYear ? `${KIND_LABEL[d.kind] ?? d.kind} · ` : ""}
                      {d.promulgatedAt ? formatCivilDate(d.promulgatedAt) : ""}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ))
      )}
    </div>
  );
}
