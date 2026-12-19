import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getDb } from "@/db/client";
import { getDocument, type DocumentWithSections } from "@/lib/documents";
import { anchorFor } from "@/lib/search";
import { LEVEL_LABEL } from "@/lib/labels";
import { TreeBranch } from "@/components/TreeBranch";
import { isDerogated, vigencia } from "@/lib/vigencia";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: PageProps<"/doc/[id]/indice">): Promise<Metadata> {
  const { id } = await params;
  const data = getDocument(getDb(), id);
  return { title: data ? `Índice · ${data.doc.shortTitle ?? data.doc.title}` : "Índice" };
}

type Section = DocumentWithSections["sections"][number];
interface Node {
  section: Section;
  children: Node[];
  first?: string;
  last?: string;
  articles: number;
  derogated: number;
}

function buildTree(sections: Section[]): Node[] {
  const byId = new Map<string, Node>();
  const roots: Node[] = [];
  for (const s of sections) {
    if (s.sourceState === "missing_in_source" && s.level !== "articulo") continue;
    if (s.level === "articulo") {
      const gone = isDerogated(s.text, s.sourceNotes);
      for (let p = s.parentId ? byId.get(s.parentId) : undefined; p; p = p.section.parentId ? byId.get(p.section.parentId) : undefined) {
        p.first ??= s.number ?? undefined;
        p.last = s.number ?? undefined;
        p.articles++;
        if (gone) p.derogated++;
      }
      continue;
    }
    const node: Node = { section: s, children: [], articles: 0, derogated: 0 };
    byId.set(s.id, node);
    const parent = s.parentId ? byId.get(s.parentId) : undefined;
    (parent ? parent.children : roots).push(node);
  }
  return roots;
}

function Tree({ nodes, documentId, depth }: { nodes: Node[]; documentId: string; depth: number }) {
  return (
    <ul className={depth ? "ml-4 border-l border-line pl-3" : ""}>
      {nodes.map((n) => {
        const allDerogated = n.articles > 0 && n.derogated === n.articles;
        const label = (
          <>
            <span className="font-mono text-xs font-bold uppercase tracking-wide" style={{ color: depth === 0 ? "var(--color-cyan)" : "var(--color-accent)" }}>
              {`${LEVEL_LABEL[n.section.level] ?? ""} ${n.section.number ?? ""}`.trim()}
            </span>
            {n.section.heading && (
              <span className="ml-2 font-serif text-sm text-ink-muted"><span className="sr-only"> · </span>{n.section.heading}</span>
            )}
            {n.first && (
              <span className="ml-2 whitespace-nowrap font-mono text-xs text-ink-muted opacity-60">
                <span className="sr-only"> · </span>{n.first === n.last ? `art. ${n.first}` : `arts. ${n.first}–${n.last}`}
              </span>
            )}
            {allDerogated ? (
              <span
                className="ml-2 rounded px-1.5 font-mono text-xs font-bold"
                style={{ color: "var(--color-vig-derogado-text)", background: "var(--color-vig-derogado-bg)", border: "1px solid var(--color-vig-derogado-border)" }}
              >
                derogado
              </span>
            ) : n.articles > 0 && n.derogated > 0 ? (
              <span
                className="ml-2 rounded px-1.5 font-mono text-xs font-bold"
                style={{ color: "var(--color-vig-parcial-text)", background: "var(--color-vig-parcial-bg)", border: "1px solid var(--color-vig-parcial-border)" }}
              >
                parcial
              </span>
            ) : null}
          </>
        );
        const href = `/doc/${documentId}#${anchorFor(n.section.key)}`;
        return (
          <li key={n.section.id} className="py-0.5">
            {n.children.length ? (
              <TreeBranch
                name={`${LEVEL_LABEL[n.section.level] ?? ""} ${n.section.number ?? ""}`.trim()}
                defaultOpen={depth < 2}
                link={
                  <Link href={href} className="transition-colors hover:text-accent">
                    {label}
                  </Link>
                }
              >
                <Tree nodes={n.children} documentId={documentId} depth={depth + 1} />
              </TreeBranch>
            ) : (
              <Link href={href} className="ml-6 block transition-colors hover:text-accent">
                {label}
              </Link>
            )}
          </li>
        );
      })}
    </ul>
  );
}

export default async function IndexPage({ params }: PageProps<"/doc/[id]/indice">) {
  const { id } = await params;
  const data = getDocument(getDb(), id);
  if (!data) notFound();
  const tree = buildTree(data.sections);
  const { doc } = data;
  const articles = data.sections.filter((s) => s.level === "articulo" || s.level === "disposicion");

  return (
    <div className="mx-auto max-w-reading space-y-6">
      {/* Breadcrumb */}
      <div className="flex items-center gap-2 font-mono text-xs">
        <span style={{ color: "var(--color-accent)", opacity: 0.4 }}>//</span>
        <Link
          href={`/doc/${id}`}
          className="font-bold uppercase tracking-widest transition-colors hover:drop-shadow-[0_0_6px_rgba(var(--accent-c),0.5)]"
          style={{ color: "var(--color-accent)" }}
        >
          {doc.shortTitle ?? doc.title}
        </Link>
        <span className="text-ink-muted opacity-50">/</span>
        <span className="uppercase tracking-widest text-ink-muted">índice</span>
      </div>

      {/* Título */}
      <div className="border-b border-line pb-4">
        <h1 className="font-mono text-lg font-bold uppercase tracking-widest" style={{ color: "var(--color-cyan)" }}>
          Índice
        </h1>
        <p className="mt-1 font-serif text-sm text-ink-muted">{doc.title}</p>
      </div>

      {tree.length ? (
        <nav aria-label="Índice de la norma" className="rounded border border-line bg-surface px-4 py-3">
          <Tree nodes={tree} documentId={id} depth={0} />
        </nav>
      ) : articles.length ? (
        <nav aria-label="Índice de la norma" className="rounded border border-line bg-surface px-4 py-3">
          <ul className="space-y-0.5">
            {articles.map((s) => {
              const vig = vigencia(s.text, s.sourceNotes, s.sourceNoteLinks);
              const dotColor =
                vig.status === "derogado" ? "var(--color-vig-derogado)" :
                vig.status === "parcial"  ? "var(--color-vig-parcial)" : null;
              return (
                <li key={s.id}>
                  <Link
                    href={`/doc/${id}#${anchorFor(s.key)}`}
                    className="flex items-baseline gap-2 rounded px-2 py-1 font-mono text-xs transition-colors hover:bg-accent-soft hover:text-accent"
                  >
                    {dotColor ? (
                      <span
                        className="relative top-px inline-block shrink-0 rounded-full"
                        style={{ width: 6, height: 6, backgroundColor: dotColor }}
                        title={vig.status === "derogado" ? "Derogado" : "Parcialmente derogado"}
                      />
                    ) : (
                      <span className="inline-block shrink-0" style={{ width: 6 }} />
                    )}
                    <span className="font-bold" style={{ color: "var(--color-accent)" }}>
                      {s.level === "articulo" ? `Art. ${s.number ?? "—"}` : `Disp. ${s.number ?? "—"}`}
                    </span>
                    {s.heading && (
                      <span className="font-serif font-normal italic text-ink-muted">{s.heading}</span>
                    )}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
      ) : (
        <p className="font-mono text-xs text-ink-muted">
          // Esta norma no tiene artículos indexables.
        </p>
      )}
    </div>
  );
}
