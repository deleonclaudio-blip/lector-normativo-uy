"use client";

import { useActionState, useState } from "react";
import { saveDeclaracionAction, type ActionState } from "@/app/actions";
import { submitWithoutReset } from "@/lib/forms";
import { ALCANCES, aDMA, type Alcance, type Declaracion } from "@/lib/inhabiles";

const input = "mt-1 w-full rounded border border-line bg-paper px-3 py-2 font-mono text-sm text-ink focus:border-accent focus:outline-none";
const label = "block font-mono text-xs text-ink-muted";
const button = "rounded border border-line px-3 py-1.5 font-mono text-xs text-ink transition-colors hover:border-accent hover:text-accent disabled:opacity-50";

/** Alta de una declaración, o revisión de una pendiente. */
export function DeclaracionForm({ d, localidades }: { d?: Declaracion; localidades: string[] }) {
  const [state, action, pending] = useActionState<ActionState, FormData>(saveDeclaracionAction, { ok: false });
  const [alcance, setAlcance] = useState<Alcance>(d?.alcance ?? "a_confirmar");
  const lista = `localidades-${d?.id ?? "nueva"}`;
  return (
    <form onSubmit={submitWithoutReset(action)} className="space-y-3">
      {d && <input type="hidden" name="id" value={d.id} />}
      <label className={label}>
        Fechas (día/mes/año, separadas por comas)
        <input name="fechas" required className={input} defaultValue={d?.fechas.map(aDMA).join(", ")} placeholder="24/12/2026" />
      </label>
      <label className={label}>
        Alcance
        <select name="alcance" className={input} value={alcance} onChange={(e) => setAlcance(e.target.value as Alcance)}>
          {Object.entries(ALCANCES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
      </label>
      {(alcance === "ciudad" || alcance === "sedes") && (
        <label className={label}>
          Localidad de la sede (si abarca varias ciudades, cargá una declaración por ciudad)
          <input name="localidad" required list={lista} className={input} defaultValue={d?.localidad ?? ""} />
          <datalist id={lista}>{localidades.map((l) => <option key={l} value={l} />)}</datalist>
        </label>
      )}
      {alcance === "sedes" && (
        <label className={label}>
          Sedes, una por renglón
          <textarea name="sedes" required rows={Math.max(3, d?.sedes.length ?? 0)} className={input} defaultValue={d?.sedes.join("\n")} placeholder="Juzgado Letrado de Paysandú de 1º Turno" />
        </label>
      )}
      <label className={label}>
        Quién lo resolvió
        <input name="organo" required className={input} defaultValue={d?.organo ?? "Suprema Corte de Justicia"} />
      </label>
      <div className="grid gap-3 sm:grid-cols-3">
        <label className={label}>
          Resolución
          <input name="resolucion" className={input} defaultValue={d?.resolucion ?? ""} placeholder="1598/2026" />
        </label>
        <label className={label}>
          Fecha de la resolución
          <input name="fechaResolucion" type="date" className={input} defaultValue={d?.fechaResolucion ?? ""} />
        </label>
        <label className={label}>
          Publicación
          <input name="publicado" type="date" className={input} defaultValue={d?.publicado ?? ""} />
        </label>
      </div>
      <label className={label}>
        Enlace a la publicación oficial
        <input name="enlace" type="url" className={input} defaultValue={d?.enlace ?? ""} />
      </label>
      <label className={label}>
        Enlace a la resolución o circular
        <input name="adjunto" type="url" className={input} defaultValue={d?.adjunto ?? ""} />
      </label>
      <label className={label}>
        Nota
        <textarea name="nota" rows={2} className={input} defaultValue={d?.nota ?? ""} />
      </label>
      {d && (
        <label className="flex items-start gap-2 font-mono text-xs text-ink">
          <input type="checkbox" name="revisado" value="1" className="mt-0.5" />
          Leí la resolución y cotejé las fechas y el alcance.
        </label>
      )}
      {state.error && <p role="alert" className="font-mono text-xs text-accent">{state.error}</p>}
      <div className="flex flex-wrap gap-2">
        <button type="submit" name="intent" value="guardar" disabled={pending} className={button}>Guardar como pendiente</button>
        {d && <button type="submit" name="intent" value="confirmar" disabled={pending} className={`${button} border-accent font-semibold`}>Confirmar</button>}
      </div>
    </form>
  );
}
