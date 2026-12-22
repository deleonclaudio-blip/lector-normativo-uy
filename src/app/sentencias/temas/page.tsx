import type { Metadata } from "next";
import Link from "next/link";
import { getDb } from "@/db/client";
import { pliegue } from "@/lib/courts";
import { topicFacets } from "@/lib/judgmentTopics";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Temas de las sentencias" };

const nf = new Intl.NumberFormat("es-UY");
const one = (v: string | string[] | undefined) => (typeof v === "string" ? v.trim() : "");

export default async function TopicsPage({ searchParams }: PageProps<"/sentencias/temas">) {
  const sp = await searchParams;
  const filtro = one(sp.f).slice(0, 80);
  const all = topicFacets(getDb());
  const f = pliegue(filtro);
  const list = f ? all.filter((t) => pliegue(t.topic).includes(f)) : all;

  return (
    <div className="mx-auto max-w-reading space-y-6">
      <div className="relative pl-4 border-l-2 border-accent">
        <Link href="/sentencias" className="font-mono text-xs text-ink-muted hover:text-accent transition-colors">
          ← sentencias
        </Link>
        <h1 className="font-mono text-2xl font-bold mt-1" style={{ color: "var(--color-accent)" }}>
          Temas
        </h1>
        <p className="font-mono text-xs text-ink-muted mt-1 leading-relaxed">
          Las voces temáticas con que la BJN clasifica las sentencias, con cuántas tiene cada una. Tocá una para ver sus sentencias; en la
          lista podés sumar filtros de tribunal, año o tipo.
        </p>
      </div>

      <form method="get" action="/sentencias/temas" role="search" className="flex flex-wrap items-end gap-2">
        <label className="flex flex-1 flex-col gap-1">
          <span className="font-mono text-xs uppercase tracking-widest text-ink-muted">Buscar un tema</span>
          <input
            type="search"
            name="f"
            defaultValue={filtro}
            placeholder="Ej.: preventiva"
            className="rounded border border-line bg-paper px-2 py-1.5 font-mono text-xs text-ink placeholder:text-ink-muted focus:border-accent focus:outline-none"
          />
        </label>
        <button
          type="submit"
          className="rounded border border-accent px-3 py-1.5 font-mono text-xs uppercase tracking-widest text-accent transition-colors hover:bg-accent hover:text-paper"
        >
          Buscar
        </button>
      </form>

      <p className="font-mono text-xs text-ink-muted" aria-live="polite">
        {all.length === 0
          ? "Todavía no hay sentencias con voces temáticas."
          : `${nf.format(list.length)} tema(s)${f ? ` con «${filtro}»` : ""}, de los más usados a los menos.`}
      </p>

      {list.length > 0 && (
        <ul className="divide-y divide-line rounded border border-line bg-surface">
          {list.slice(0, 1000).map((t) => (
            <li key={t.topic}>
              <Link
                href={`/sentencias?tema=${encodeURIComponent(t.topic)}`}
                className="flex items-baseline justify-between gap-4 px-4 py-2 font-mono text-xs text-ink hover:bg-accent-soft hover:text-accent"
              >
                <span>{t.topic}</span>
                <span className="shrink-0 text-ink-muted">{nf.format(t.n)}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
      {list.length > 1000 && <p className="font-mono text-xs text-ink-muted">Se muestran los primeros 1.000: buscá para acotar.</p>}
    </div>
  );
}
