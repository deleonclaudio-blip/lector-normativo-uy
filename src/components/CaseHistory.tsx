import Link from "next/link";
import { clearPreviousInstanceAction } from "@/app/actions";
import { InstanceButton, PreviousInstanceForm } from "@/components/InstanceForms";
import { formatCivilDate } from "@/lib/format";
import type { CaseNode } from "@/lib/history";

const INDENT = ["", "ml-5", "ml-10", "ml-14"];

interface Candidate {
  documentId: string;
  shortTitle: string | null;
  decidedAt: string | null;
  suggestion: "anterior" | "posterior";
}

interface Props {
  documentId: string;
  history: CaseNode[];
  candidates: Candidate[];
  previousId: string | null;
  previousLabel: string | null;
  decidedAt: string | null;
}

/** Las sentencias del mismo caso, de la primera instancia cargada a la última. */
export function CaseHistory({ documentId, history, candidates, previousId, previousLabel, decidedAt }: Props) {
  return (
    <section aria-labelledby="historia-caso" className="rounded border border-line bg-surface p-3 text-sm">
      <h2 id="historia-caso" className="font-mono text-xs font-bold uppercase tracking-widest text-cyan">
        // historia del caso
      </h2>
      {history.length ? (
        <ol className="mt-2 space-y-1">
          {history.map((n) => {
            const current = n.documentId === documentId;
            return (
              <li key={n.documentId} className={`${INDENT[Math.min(n.depth, INDENT.length - 1)]} flex flex-wrap items-baseline gap-x-2`}>
                {n.depth > 0 && <span aria-hidden="true" className="font-mono text-xs text-ink-muted">↳</span>}
                {current ? (
                  <strong aria-current="page" className="text-accent">{n.shortTitle} (esta sentencia)</strong>
                ) : (
                  <Link href={`/doc/${n.documentId}`} className="text-accent transition-colors hover:text-cyan hover:underline">
                    {n.shortTitle}
                  </Link>
                )}
                <span className="font-mono text-xs text-ink-muted">
                  {[n.instance, formatCivilDate(n.decidedAt)].filter(Boolean).join(" · ")}
                </span>
              </li>
            );
          })}
        </ol>
      ) : (
        <p className="mt-1 font-mono text-xs text-ink-muted">// sin instancias vinculadas todavía</p>
      )}

      {candidates.length > 0 && (
        <div className="mt-3">
          <h3 className="font-mono text-xs uppercase tracking-widest text-cyan">// con la misma IUE</h3>
          <ul className="mt-1 space-y-1">
            {candidates.map((c) => (
              <li key={c.documentId} className="flex flex-wrap items-baseline gap-x-2">
                <Link href={`/doc/${c.documentId}`} className="text-accent transition-colors hover:text-cyan hover:underline">
                  {c.shortTitle}
                </Link>
                <span className="font-mono text-xs text-ink-muted">{formatCivilDate(c.decidedAt)}</span>
                {c.suggestion === "anterior" ? (
                  <InstanceButton revisa={documentId} revisada={c.documentId} label="Es la instancia anterior" aria={`${c.shortTitle} es la instancia anterior`} />
                ) : (
                  <InstanceButton revisa={c.documentId} revisada={documentId} label="Es la instancia posterior" aria={`${c.shortTitle} es la instancia posterior`} />
                )}
              </li>
            ))}
          </ul>
        </div>
      )}

      <details className="mt-3">
        <summary className="cursor-pointer font-mono text-xs uppercase tracking-widest text-ink-muted transition-colors hover:text-accent [&::-webkit-details-marker]:hidden">
          {previousId ? "// cambiar instancia anterior" : "// indicar instancia anterior"}
        </summary>
        <div className="mt-2 space-y-2">
          <PreviousInstanceForm documentId={documentId} previousId={previousId} previousLabel={previousLabel} decidedAt={decidedAt} />
          {previousId && (
            <form action={clearPreviousInstanceAction}>
              <input type="hidden" name="documentId" value={documentId} />
              <button type="submit" className="font-mono text-xs text-ink-muted transition-colors hover:text-accent">
                quitar la instancia anterior
              </button>
            </form>
          )}
          <p className="font-mono text-xs text-ink-muted">Para una instancia posterior, abrí esa sentencia e indicá desde ahí que revisa a esta.</p>
        </div>
      </details>
    </section>
  );
}
