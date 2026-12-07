import Link from "next/link";
import { resolveImpoHref } from "@/lib/impoLinks";

interface Props {
  text: string;
  links: Array<{ text: string; href: string }> | null;
  loaded: Map<string, string>;
}

/** Notas de IMPO con sus enlaces: a normas cargadas → lector local; al resto → IMPO. */
export function SourceNotes({ text, links, loaded }: Props) {
  const queue = [...(links ?? [])];
  return (
    <div className="mt-1 space-y-1 border-l-2 border-line pl-3 text-ink-muted">
      {text.split("\n").map((line, li) => {
        const parts: React.ReactNode[] = [];
        let cursor = 0;
        // Los enlaces vienen en el mismo orden que en el texto: se ubican de izquierda a derecha.
        while (queue.length) {
          const at = line.indexOf(queue[0].text, cursor);
          if (at === -1) break;
          const link = queue.shift()!;
          if (at > cursor) parts.push(line.slice(cursor, at));
          const r = resolveImpoHref(link.href, loaded);
          parts.push(
            r.internal ? (
              <Link key={parts.length} href={r.href} className="text-accent underline underline-offset-2">
                {link.text}
              </Link>
            ) : (
              <a key={parts.length} href={r.href} target="_blank" rel="noreferrer" className="underline underline-offset-2" title="Abre en IMPO">
                {link.text}
                <span aria-hidden="true">↗</span>
              </a>
            ),
          );
          cursor = at + link.text.length;
        }
        parts.push(line.slice(cursor));
        return <p key={li}>{parts}</p>;
      })}
    </div>
  );
}
