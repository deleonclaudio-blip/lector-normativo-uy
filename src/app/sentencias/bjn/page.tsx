import type { Metadata } from "next";
import Link from "next/link";
import { getDb } from "@/db/client";
import { bjnBackfillState, bjnPending } from "@/lib/bjnBackfill";
import { startBjnBackfillAction } from "@/app/actions";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Tipo y resumen desde la BJN" };

const nf = new Intl.NumberFormat("es-UY");
const when = (iso?: string) =>
  iso ? new Date(iso).toLocaleString("es-UY", { timeZone: "America/Montevideo", dateStyle: "short", timeStyle: "short" }) : "";

export default function BjnPage() {
  const db = getDb();
  const pending = bjnPending(db);
  const s = bjnBackfillState();
  const btn =
    "rounded border px-3 py-1.5 font-mono text-xs font-semibold uppercase tracking-wide transition-colors hover:bg-accent hover:text-paper";

  return (
    <div className="mx-auto max-w-reading space-y-6">
      {s.running && <meta httpEquiv="refresh" content="15" />}
      <div className="relative pl-4 border-l-2 border-accent">
        <Link href="/sentencias" className="font-mono text-xs text-ink-muted hover:text-accent transition-colors">
          ← sentencias
        </Link>
        <h1 className="font-mono text-2xl font-bold mt-1" style={{ color: "var(--color-accent)" }}>
          Tipo y resumen desde la BJN
        </h1>
        <p className="font-mono text-xs text-ink-muted mt-1 leading-relaxed">
          Trae de la Base de Jurisprudencia Nacional el tipo (definitiva o interlocutoria) y las voces temáticas que la BJN muestra como
          «Resumen», para las sentencias importadas de allí. Solo completa lo que falta: no cambia nada que hayas cargado. Consulta la BJN de a
          50 sentencias, una consulta cada 30 segundos, para que no la bloquee; si se corta, sigue desde la página en que quedó.
        </p>
      </div>

      {s.running ? (
        <p role="status" className="rounded border border-accent bg-surface px-4 py-2 font-mono text-xs text-ink">
          Trabajando{s.materia ? ` en ${s.materia.toLowerCase()}` : ""}
          {s.page && s.pages ? `, página ${nf.format(s.page)} de ${nf.format(s.pages)}` : ""}: {nf.format(s.matched)} encontrada(s),{" "}
          {nf.format(s.summaries)} resumen(es) y {nf.format(s.types)} tipo(s) completados. Esta página se actualiza sola; podés seguir usando
          CADEF.
        </p>
      ) : s.finishedAt ? (
        <p role="status" className="rounded border border-accent bg-surface px-4 py-2 font-mono text-xs text-ink">
          {s.error ? `Se detuvo: ${s.error} ` : "Terminó. "}
          {nf.format(s.matched)} sentencia(s) encontradas en la BJN; se completaron {nf.format(s.summaries)} resumen(es) y{" "}
          {nf.format(s.types)} tipo(s) ({when(s.finishedAt)}).
          {s.error ? " Lo hecho queda guardado y la próxima vez sigue desde donde quedó." : ""}
        </p>
      ) : null}

      <p className="font-mono text-sm text-ink">
        {pending === 0
          ? "No quedan sentencias de la BJN por revisar."
          : `${nf.format(pending)} sentencia(s) importadas de la BJN todavía sin revisar.`}
      </p>

      {pending > 0 && !s.running && (
        <form action={startBjnBackfillAction}>
          <button type="submit" className={btn} style={{ borderColor: "var(--color-accent)", color: "var(--color-accent)" }}>
            {s.finishedAt ? "Seguir con las que faltan" : "Completar desde la BJN"}
          </button>
        </form>
      )}
      <p className="font-mono text-xs text-ink-muted">
        Si una sentencia sigue sin resumen después de revisada, es porque la BJN no le cargó voces temáticas.
      </p>
    </div>
  );
}
