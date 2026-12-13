import Link from "next/link";
import { Disclosure } from "@/components/Disclosure";
import { confirmCitationsAction, dismissCitationAction, restoreCitationAction } from "@/app/actions";
import type { Proposal } from "@/lib/citations";

function KeyForm({
  action,
  documentId,
  keys,
  label,
  aria,
  primary,
}: {
  action: (form: FormData) => Promise<void>;
  documentId: string;
  keys: string[];
  label: string;
  aria?: string;
  primary?: boolean;
}) {
  return (
    <form action={action}>
      <input type="hidden" name="documentId" value={documentId} />
      {keys.map((k) => (
        <input key={k} type="hidden" name="key" value={k} />
      ))}
      <button
        type="submit"
        aria-label={aria}
        className={
          primary
            ? "rounded border border-accent px-2 py-0.5 font-mono text-xs uppercase tracking-widest text-accent transition-colors hover:bg-accent hover:text-paper"
            : "font-mono text-xs text-ink-muted transition-colors hover:text-accent"
        }
      >
        {label}
      </button>
    </form>
  );
}

function Target({ p }: { p: Proposal }) {
  return p.href ? (
    <Link href={p.href} className="text-accent transition-colors hover:text-cyan hover:underline">
      {p.label}
    </Link>
  ) : (
    <span>{p.label}</span>
  );
}

const times = (n: number) => (n > 1 ? ` · ${n} veces` : "");

/** Citas que la detección encontró en el texto de la sentencia, para confirmar o descartar una por una. */
export function CitationsPanel({ documentId, proposals }: { documentId: string; proposals: Proposal[] }) {
  const pending = proposals.filter((p) => p.status === "propuesta");
  const linked = proposals.filter((p) => p.status === "vinculada");
  const dismissed = proposals.filter((p) => p.status === "descartada");
  const missing = proposals.filter((p) => p.status === "no_cargada" || p.status === "sin_articulo");
  return (
    <Disclosure
      className="mt-2 text-sm"
      defaultOpen={pending.length > 0}
      summary={
        <>
          citas detectadas ({proposals.length})
          {pending.length > 0 && <strong className="text-accent">{` · ${pending.length} por revisar`}</strong>}
        </>
      }
    >
      <div className="mt-2 space-y-3 border-l-2 border-line pl-3">
        {proposals.length === 0 ? (
          <p className="font-mono text-xs text-ink-muted">
            No encontré citas a normas en el texto. Se reconocen formas como «art. 266 del CPP», «artículo 5 de la Ley N° 19.580» o «Código Penal, art. 310».
          </p>
        ) : (
          <p className="font-mono text-xs text-ink-muted">Detección automática: revisá cada cita antes de vincularla. Las vinculadas aparecen en los artículos citados.</p>
        )}
        {pending.length > 0 && (
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="font-mono text-xs uppercase tracking-widest text-cyan">// por revisar</h3>
              {pending.length > 1 && (
                <KeyForm action={confirmCitationsAction} documentId={documentId} keys={pending.map((p) => p.key)} label={`vincular las ${pending.length}`} primary />
              )}
            </div>
            <ul className="mt-1 space-y-1">
              {pending.map((p) => (
                <li key={p.key} className="flex flex-wrap items-baseline gap-x-2">
                  <Target p={p} />
                  <span className="font-mono text-xs text-ink-muted">
                    «{p.sample}»{times(p.count)}
                  </span>
                  <span className="ml-auto flex gap-3">
                    <KeyForm action={confirmCitationsAction} documentId={documentId} keys={[p.key]} label="vincular" aria={`Vincular ${p.label}`} primary />
                    <KeyForm action={dismissCitationAction} documentId={documentId} keys={[p.key]} label="descartar" aria={`Descartar ${p.label}`} />
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}
        {linked.length > 0 && (
          <div>
            <h3 className="font-mono text-xs uppercase tracking-widest text-cyan">// ya vinculadas</h3>
            <ul className="mt-1 flex flex-wrap gap-x-3 gap-y-1">
              {linked.map((p) => (
                <li key={p.key}>
                  <Target p={p} />
                </li>
              ))}
            </ul>
          </div>
        )}
        {missing.length > 0 && (
          <div>
            <h3 className="font-mono text-xs uppercase tracking-widest text-cyan">// sin destino en la base</h3>
            <ul className="mt-1 space-y-1 font-mono text-xs text-ink-muted">
              {missing.map((p) => (
                <li key={p.key}>
                  <Target p={p} /> — {p.status === "no_cargada" ? "la norma no está cargada" : "ese artículo no figura en la norma cargada"}
                  {times(p.count)}
                </li>
              ))}
            </ul>
          </div>
        )}
        {dismissed.length > 0 && (
          <div>
            <h3 className="font-mono text-xs uppercase tracking-widest text-cyan">// descartadas</h3>
            <ul className="mt-1 space-y-1">
              {dismissed.map((p) => (
                <li key={p.key} className="flex flex-wrap items-baseline gap-x-2 font-mono text-xs text-ink-muted">
                  <span className="line-through">{p.label}</span>
                  <KeyForm action={restoreCitationAction} documentId={documentId} keys={[p.key]} label="restaurar" aria={`Restaurar ${p.label}`} />
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </Disclosure>
  );
}
