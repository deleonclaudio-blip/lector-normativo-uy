import Link from "next/link";
import { Highlighted } from "@/components/Highlighted";
import type { CitationSpan } from "@/lib/citations";

/** Un párrafo con las citas detectadas convertidas en enlaces. offset: dónde empieza el párrafo en el texto completo. */
export function CitedText({ text, offset, spans, terms }: { text: string; offset: number; spans: CitationSpan[]; terms: string[] }) {
  const end = offset + text.length;
  const inside = spans.filter((s) => s.start >= offset && s.end <= end);
  if (!inside.length) return <Highlighted text={text} terms={terms} />;
  const parts: React.ReactNode[] = [];
  let pos = 0;
  inside.forEach((s, i) => {
    const a = s.start - offset;
    const b = s.end - offset;
    if (a > pos) parts.push(<Highlighted key={`t${i}`} text={text.slice(pos, a)} terms={terms} />);
    const piece = <Highlighted text={text.slice(a, b)} terms={terms} />;
    parts.push(
      s.href ? (
        <Link key={`c${i}`} href={s.href} title={s.title} className="text-accent underline decoration-dotted underline-offset-2 transition-colors hover:text-cyan">
          {piece}
          {s.derogated && (
            <span className="ml-0.5 rounded border border-accent/40 bg-accent-soft px-1 align-[0.1em] font-mono text-[0.65em] font-medium no-underline text-accent">
              derogado
            </span>
          )}
        </Link>
      ) : (
        <span key={`c${i}`} title={s.title} className="underline decoration-line decoration-dotted underline-offset-2">
          {piece}
        </span>
      ),
    );
    pos = b;
  });
  if (pos < text.length) parts.push(<Highlighted key="fin" text={text.slice(pos)} terms={terms} />);
  return <>{parts}</>;
}
