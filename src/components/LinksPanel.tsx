import Link from "next/link";
import { deleteLinkAction } from "@/app/actions";
import { LinkForm } from "@/components/LinkForm";
import { RELATION_IN, RELATION_OUT, type ImpoRef, type LinkEnd, type ManualLinkView } from "@/lib/links";
import { docLabel } from "@/lib/labels";
import { anchorFor } from "@/lib/search";

function hrefFor(end: LinkEnd) {
  return `/doc/${end.documentId}${end.sectionKey && end.sectionKey !== "sentencia" ? `#${anchorFor(end.sectionKey)}` : ""}`;
}

function endLabel(end: LinkEnd) {
  const doc = docLabel({ kind: end.documentKind, shortTitle: end.shortTitle, number: end.documentNumber, title: end.documentTitle });
  return end.sectionNumber ? `${doc}, art. ${end.sectionNumber}` : doc;
}

interface Props {
  documentId: string;
  sectionId: string | null;
  impoRefs: ImpoRef[];
  /** artículos cuyo texto cita a este (detectado) */
  textRefs?: LinkEnd[];
  manual: ManualLinkView[];
  listId: string;
  defaultOpen?: boolean;
}

/** Vínculos de un artículo: los manuales (en ambos sentidos) y las remisiones que IMPO registra en otras normas. */
const SHOWN = 24;

export function LinksPanel({ documentId, sectionId, impoRefs, textRefs = [], manual, listId, defaultOpen }: Props) {
  // si IMPO ya registra la remisión, no se repite
  const known = new Set(impoRefs.map((r) => `${r.documentId}|${r.sectionKey}`));
  const cites = textRefs.filter((r) => !known.has(`${r.documentId}|${r.sectionKey}`));
  const total = impoRefs.length + manual.length + cites.length;
  return (
    <details className="mt-2 text-sm" open={defaultOpen}>
      <summary className={`${total === 0 ? "list-none " : ""}cursor-pointer font-mono text-xs uppercase tracking-widest text-ink-muted transition-colors hover:text-accent [&::-webkit-details-marker]:hidden`}>
        {total === 0 ? "+ Vínculo" : `Vínculos (${total})`}
      </summary>
      <div className="mt-2 space-y-4 border-l-2 border-line pl-3">
        {manual.length > 0 && (
          <ul className="space-y-1.5" aria-label="Vínculos propios">
            {manual.map((l) => (
              <li key={`${l.id}-${l.direction}`} className="flex flex-wrap items-baseline gap-x-2">
                <span className="font-mono text-xs text-ink-muted">
                  {(l.direction === "out" ? RELATION_OUT : RELATION_IN)[l.relation] ?? l.relation}
                </span>
                <Link href={hrefFor(l.other)} className="text-accent transition-colors hover:text-cyan hover:underline">
                  {endLabel(l.other)}
                </Link>
                {l.origin === "detectado" && (
                  <span className="font-mono text-xs text-ink-muted">(cita detectada)</span>
                )}
                {l.comment && <span className="italic text-ink-muted">— {l.comment}</span>}
                <form action={deleteLinkAction} className="ml-auto">
                  <input type="hidden" name="id" value={l.id} />
                  <input type="hidden" name="documentId" value={documentId} />
                  <input type="hidden" name="otherDocumentId" value={l.other.documentId} />
                  <button
                    type="submit"
                    className="font-mono text-xs text-ink-muted transition-colors hover:text-accent"
                    aria-label={`Quitar vínculo con ${endLabel(l.other)}`}
                  >
                    quitar
                  </button>
                </form>
              </li>
            ))}
          </ul>
        )}
        {impoRefs.length > 0 && (
          <div>
            <p className="font-mono text-xs uppercase tracking-widest text-cyan">// citado en notas IMPO por</p>
            <ul className="mt-1 flex flex-wrap gap-x-3 gap-y-1">
              {impoRefs.map((r) => (
                <li key={`${r.documentId}-${r.sectionKey}`}>
                  <Link href={hrefFor(r)} className="text-accent transition-colors hover:text-cyan hover:underline">
                    {endLabel(r)}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        )}
        {cites.length > 0 && (
          <div>
            <p className="font-mono text-xs uppercase tracking-widest text-cyan">// citado en el texto de</p>
            <ul className="mt-1 flex flex-wrap gap-x-3 gap-y-1">
              {cites.slice(0, SHOWN).map((r) => (
                <li key={`${r.documentId}-${r.sectionKey}`}>
                  <Link href={hrefFor(r)} className="text-accent transition-colors hover:text-cyan hover:underline">
                    {r.documentId === documentId && r.sectionNumber ? `art. ${r.sectionNumber}` : endLabel(r)}
                  </Link>
                </li>
              ))}
              {cites.length > SHOWN && (
                <li className="font-mono text-xs text-ink-muted">y {cites.length - SHOWN} más</li>
              )}
            </ul>
          </div>
        )}
        {total === 0 && (
          <p className="font-mono text-xs text-ink-muted">Sin vínculos todavía.</p>
        )}
        <LinkForm documentId={documentId} sectionId={sectionId} listId={listId} />
      </div>
    </details>
  );
}
