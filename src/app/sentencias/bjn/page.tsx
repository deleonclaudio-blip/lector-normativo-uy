import type { Metadata } from "next";
import Link from "next/link";
import { getDb } from "@/db/client";
import { bjnBackfillState, bjnNotFoundList, bjnPending } from "@/lib/bjnBackfill";
import { readWeekly } from "@/lib/bjnWeekly";
import { bjnBusy, bjnNewState } from "@/lib/bjnNew";
import { startBjnBackfillAction, startBjnNewAction } from "@/app/actions";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "BJN: tipo, resumen y sentencias nuevas" };

const nf = new Intl.NumberFormat("es-UY");
const when = (iso?: string) =>
  iso ? new Date(iso).toLocaleString("es-UY", { timeZone: "America/Montevideo", dateStyle: "short", timeStyle: "short" }) : "";

export default function BjnPage() {
  const db = getDb();
  const pending = bjnPending(db);
  const s = bjnBackfillState();
  const n = bjnNewState();
  const busy = bjnBusy();
  const missing = bjnNotFoundList(db);
  const weekly = readWeekly(db);
  const btn =
    "rounded border px-3 py-1.5 font-mono text-xs font-semibold uppercase tracking-wide transition-colors hover:bg-accent hover:text-paper";

  return (
    <div className="mx-auto max-w-reading space-y-6">
      {busy && <meta httpEquiv="refresh" content="15" />}
      <div className="relative pl-4 border-l-2 border-accent">
        <Link href="/sentencias" className="font-mono text-xs text-ink-muted hover:text-accent transition-colors">
          ← sentencias
        </Link>
        <h1 className="font-mono text-2xl font-bold mt-1" style={{ color: "var(--color-accent)" }}>
          BJN: tipo, resumen y sentencias nuevas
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
          {s.notFound ? ` ${nf.format(s.notFound)} no aparecen en la BJN ni buscándolas por número.` : ""}
          {s.error ? " Lo hecho queda guardado y la próxima vez sigue desde donde quedó." : ""}
        </p>
      ) : null}

      <p className="font-mono text-sm text-ink">
        {pending === 0
          ? "No quedan sentencias de la BJN por revisar."
          : `${nf.format(pending)} sentencia(s) importadas de la BJN todavía sin revisar.`}
      </p>

      {pending > 0 && !busy && (
        <form action={startBjnBackfillAction}>
          <button type="submit" className={btn} style={{ borderColor: "var(--color-accent)", color: "var(--color-accent)" }}>
            {s.finishedAt ? "Seguir con las que faltan" : "Completar desde la BJN"}
          </button>
        </form>
      )}
      <p className="font-mono text-xs text-ink-muted">
        Si una sentencia sigue sin resumen después de revisada, es porque la BJN no le cargó voces temáticas.
      </p>

      {missing.length > 0 && (
        <details className="rounded border border-line bg-surface px-4 py-3">
          <summary className="cursor-pointer font-mono text-xs text-ink">
            {nf.format(missing.length)}
            {missing.length === 50 ? " o más" : ""} sentencia(s) que la BJN no devuelve (ni por su número)
          </summary>
          <p className="mt-2 font-mono text-xs text-ink-muted">
            Puede que la BJN las haya quitado o que figuren con otro número. Si querés, cargales el tipo y el resumen a mano.
          </p>
          <ul className="mt-2 space-y-1 font-mono text-xs">
            {missing.map((m) => (
              <li key={m.id}>
                <Link href={`/doc/${m.id}`} className="underline hover:text-accent">
                  {m.title}
                </Link>
              </li>
            ))}
          </ul>
        </details>
      )}

      <section aria-labelledby="nuevas" className="space-y-3 border-t border-line pt-6">
        <h2 id="nuevas" className="font-mono text-lg font-bold" style={{ color: "var(--color-accent)" }}>
          Sentencias nuevas de la BJN
        </h2>
        <p className="font-mono text-xs text-ink-muted leading-relaxed">
          Busca en la BJN las sentencias de derecho penal y procesal penal que todavía no están en CADEF y las guarda, con tipo y resumen.
          Va de las más nuevas a las más viejas y para después de 3 páginas seguidas sin novedades. El recorrido completo revisa todo lo
          que la BJN deja ver (unas 10.000 por materia, varias horas) para rellenar huecos viejos. La fecha es la que figura en la BJN:
          si no coincide con la del texto, la sentencia aparece en «revisar y corregir».
        </p>
        {n.running ? (
          <p role="status" className="rounded border border-accent bg-surface px-4 py-2 font-mono text-xs text-ink">
            {n.full ? "Recorrido completo" : "Buscando"}
            {n.materia ? ` en ${n.materia.toLowerCase()}` : ""}
            {n.page && n.pages ? `, página ${nf.format(n.page)} de ${nf.format(n.pages)}` : ""}: {nf.format(n.saved)} nueva(s) guardada(s),{" "}
            {nf.format(n.known)} ya estaban. Esta página se actualiza sola.
          </p>
        ) : n.finishedAt ? (
          <p role="status" className="rounded border border-accent bg-surface px-4 py-2 font-mono text-xs text-ink">
            {n.error ? `Se detuvo: ${n.error} ` : "Terminó. "}
            {nf.format(n.saved)} sentencia(s) nueva(s) guardada(s); {nf.format(n.known)} ya estaban
            {n.incomplete ? `; ${nf.format(n.incomplete)} sin sede, número, fecha o texto en la BJN (no se guardaron)` : ""}
            {n.failed ? `; ${nf.format(n.failed)} con error al guardar` : ""} ({when(n.finishedAt)}).
          </p>
        ) : null}
        <p className="font-mono text-xs text-ink-muted">
          Búsqueda automática: una vez por semana, de madrugada.{" "}
          {weekly.lastOkAt
            ? `La última fue el ${when(weekly.lastOkAt)} (${nf.format(weekly.lastSaved ?? 0)} nueva(s)).`
            : "Todavía no corrió."}
          {weekly.lastError && weekly.lastAttemptAt && (!weekly.lastOkAt || weekly.lastAttemptAt > weekly.lastOkAt)
            ? ` El último intento (${when(weekly.lastAttemptAt)}) se detuvo: ${weekly.lastError} Se reintenta al día siguiente.`
            : ""}
        </p>
        {busy ? (
          !n.running && (
            <p className="font-mono text-xs text-ink-muted">
              Disponible cuando termine la carga de tipo y resumen: las dos juntas harían que la BJN bloquee.
            </p>
          )
        ) : (
          <div className="flex flex-wrap gap-3">
            <form action={startBjnNewAction}>
              <button type="submit" className={btn} style={{ borderColor: "var(--color-accent)", color: "var(--color-accent)" }}>
                Buscar sentencias nuevas
              </button>
            </form>
            <form action={startBjnNewAction}>
              <input type="hidden" name="completo" value="si" />
              <button type="submit" className={`${btn} border-line text-ink-muted`}>
                Recorrido completo
              </button>
            </form>
          </div>
        )}
      </section>
    </div>
  );
}
