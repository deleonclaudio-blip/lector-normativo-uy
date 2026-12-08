import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getDb } from "@/db/client";
import { getDocument, type DocumentWithSections } from "@/lib/documents";
import { anchorFor } from "@/lib/search";
import { LEVEL_LABEL } from "@/lib/labels";
import { TreeBranch } from "@/components/TreeBranch";
import { isDerogated } from "@/lib/vigencia";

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
  first?: string; // primer artículo bajo este título
  last?: string;
  articles: number;
  derogated: number; // si son todos, el tramo entero ya no rige
}

function buildTree(sections: Section[]): Node[] {
  const byId = new Map<string, Node>();
  const roots: Node[] = [];
  for (const s of sections) {
    if (s.sourceState === "missing_in_source" && s.level !== "articulo") continue;
    if (s.level === "articulo") {
      // sube por los ancestros registrando el rango de artículos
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
        const label = (
          <>
            <span className="font-medium">{`${LEVEL_LABEL[n.section.level] ?? ""} ${n.section.number ?? ""}`.trim()}</span>
            {n.section.heading && <span> · {n.section.heading}</span>}
            {n.first && (
              <span className="ml-2 whitespace-nowrap text-xs text-ink-muted">
                {n.first === n.last ? `art. ${n.first}` : `arts. ${n.first}–${n.last}`}
              </span>
            )}
            {n.articles > 0 && n.derogated === n.articles && (
              <span className="ml-2 rounded bg-accent-soft px-1.5 text-xs font-medium text-accent">derogado</span>
            )}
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
                  <Link href={href} className="hover:text-accent hover:underline">
                    {label}
                  </Link>
                }
              >
                <Tree nodes={n.children} documentId={documentId} depth={depth + 1} />
              </TreeBranch>
            ) : (
              <Link href={href} className="ml-6 block hover:text-accent hover:underline">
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
  return (
    <div className="mx-auto max-w-reading space-y-4">
      <p className="text-sm">
        <Link href={`/doc/${id}`} className="text-accent underline">
          ← {data.doc.shortTitle ?? data.doc.title}
        </Link>
      </p>
      <h1 className="font-serif text-2xl font-semibold">Índice</h1>
      {tree.length ? (
        <nav aria-label="Índice de la norma" className="font-serif">
          <Tree nodes={tree} documentId={id} depth={0} />
        </nav>
      ) : (
        <p className="text-ink-muted">Esta norma no tiene libros, títulos ni capítulos: es una lista corrida de artículos.</p>
      )}
    </div>
  );
}
