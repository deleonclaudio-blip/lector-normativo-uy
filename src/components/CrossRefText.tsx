import { findCrossRefs, articleAnchor } from "@/lib/crossRefs";
import { Highlighted } from "@/components/Highlighted";

interface Props {
  text: string;
  terms: string[];
  /** map from normalized article number → anchor id (without #) */
  articleAnchors: Map<string, string>;
  docId: string;
}

export function CrossRefText({ text, terms, articleAnchors, docId }: Props) {
  const spans = findCrossRefs(text);
  if (spans.length === 0) return <Highlighted text={text} terms={terms} />;

  const parts: React.ReactNode[] = [];
  let cursor = 0;

  for (const span of spans) {
    if (span.start > cursor) {
      parts.push(<Highlighted key={cursor} text={text.slice(cursor, span.start)} terms={terms} />);
    }
    const rawAnchor = articleAnchor(span.number);
    const anchor = articleAnchors.get(span.number.toLowerCase()) ?? rawAnchor;
    const matchingArticle = articleAnchors.has(span.number.toLowerCase());
    const fragment = text.slice(span.start, span.end);
    if (matchingArticle) {
      parts.push(
        <a
          key={span.start}
          href={`/doc/${docId}#${anchor}`}
          className="underline decoration-dotted hover:no-underline"
          style={{ color: "var(--color-accent)", opacity: 0.85 }}
          title={`Ir al artículo ${span.number}`}
        >
          {fragment}
        </a>,
      );
    } else {
      parts.push(<Highlighted key={span.start} text={fragment} terms={terms} />);
    }
    cursor = span.end;
  }

  if (cursor < text.length) {
    parts.push(<Highlighted key={cursor} text={text.slice(cursor)} terms={terms} />);
  }

  return <>{parts}</>;
}
