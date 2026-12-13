import Link from "next/link";
import { resolveImpoHref } from "@/lib/impoLinks";
import { noteLines, type NoteLine } from "@/lib/vigencia";

interface Props {
  text: string;
  links: Array<{ text: string; href: string }> | null;
  loaded: Map<string, string>;
}

/** Una línea de las notas con sus enlaces: a normas cargadas → lector local; al resto → IMPO. */
export function NoteLineView({ line, loaded }: { line: NoteLine; loaded: Map<string, string> }) {
  const parts: React.ReactNode[] = [];
  let cursor = 0;
  for (const link of line.links) {
    if (link.at > cursor) parts.push(line.text.slice(cursor, link.at));
    const r = resolveImpoHref(link.href, loaded);
    parts.push(
      r.internal ? (
        <Link key={parts.length} href={r.href} className="text-accent underline underline-offset-2 transition-colors hover:text-cyan">
          {link.text}
        </Link>
      ) : (
        <a key={parts.length} href={r.href} target="_blank" rel="noreferrer" className="text-ink-muted underline underline-offset-2 transition-colors hover:text-ink" title="Abre en IMPO">
          {link.text}
          <span aria-hidden="true">↗</span>
        </a>
      ),
    );
    cursor = link.at + link.text.length;
  }
  parts.push(line.text.slice(cursor));
  return <>{parts}</>;
}

/** Notas de IMPO con sus enlaces. */
export function SourceNotes({ text, links, loaded }: Props) {
  return (
    <div className="mt-1 space-y-1 border-l-2 border-line pl-3 font-mono text-xs text-ink-muted">
      {noteLines(text, links).map((line, li) => (
        <p key={li}>
          <NoteLineView line={line} loaded={loaded} />
        </p>
      ))}
    </div>
  );
}
