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
  manual: ManualLinkView[];
  listId: string;
  defaultOpen?: boolean;
}

/** Vínculos de un artículo: los manuales (en ambos sentidos) y las remisiones que IMPO registra en otras normas. */
export function LinksPanel({ documentId, sectionId, impoRefs, manual, listId, defaultOpen }: Props) {
  const total = impoRefs.length + manual.length;
  return (
    <details className="mt-2 text-sm" open={defaultOpen}>
      <summary className="cursor-pointer text-ink-muted">Vínculos ({total})</summary>
      <div className="mt-2 space-y-3 border-l-2 border-line pl-3">
        {manual.length > 0 && (
          <ul className="space-y-1" aria-label="Vínculos propios">
            {manual.map((l) => (
              <li key={`${l.id}-${l.direction}`} className="flex flex-wrap items-baseline gap-x-2">
                <span className="text-ink-muted">{(l.direction === "out" ? RELATION_OUT : RELATION_IN)[l.relation] ?? l.relation}</span>
                <Link href={hrefFor(l.other)} className="text-accent underline">
                  {endLabel(l.other)}
                </Link>
                {l.origin === "detectado" && <span className="text-xs text-ink-muted">(cita detectada)</span>}
                {l.comment && <span className="italic text-ink-muted">— {l.comment}</span>}
                <form action={deleteLinkAction} className="ml-auto">
                  <input type="hidden" name="id" value={l.id} />
                  <input type="hidden" name="documentId" value={documentId} />
                  <input type="hidden" name="otherDocumentId" value={l.other.documentId} />
                  <button type="submit" className="text-xs text-ink-muted hover:text-accent hover:underline" aria-label={`Quitar vínculo con ${endLabel(l.other)}`}>
                    Quitar
                  </button>
                </form>
              </li>
            ))}
          </ul>
        )}
        {impoRefs.length > 0 && (
          <div>
            <p className="text-xs uppercase tracking-wide text-ink-muted">Citado en notas de IMPO por</p>
            <ul className="mt-1 flex flex-wrap gap-x-3 gap-y-1">
              {impoRefs.map((r) => (
                <li key={`${r.documentId}-${r.sectionKey}`}>
                  <Link href={hrefFor(r)} className="text-accent underline">
                    {endLabel(r)}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        )}
        {total === 0 && <p className="text-ink-muted">Sin vínculos todavía.</p>}
        <LinkForm documentId={documentId} sectionId={sectionId} listId={listId} />
      </div>
    </details>
  );
}
