import type { Metadata } from "next";
import Link from "next/link";
import { marcarCambioVistoAction, setEstadoDeclaracionAction } from "@/app/actions";
import { DeclaracionForm } from "@/components/DeclaracionForm";
import { RevisarAhora } from "@/components/RevisarAhora";
import { getDb } from "@/db/client";
import { listDeclaraciones } from "@/lib/declaraciones";
import { circularesFaltantes, estadoPortal, publicaciones, revisadoTexto, type Publicacion } from "@/lib/revision";
import { aDMA, alcanceTexto, fechasTexto, fuenteTexto, localidades, type Declaracion, type EstadoDeclaracion } from "@/lib/inhabiles";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Días declarados inhábiles" };

const GRUPOS: Array<{ estado: EstadoDeclaracion; titulo: string; vacio: string }> = [
  { estado: "pendiente", titulo: "Pendientes: no cambian ningún cálculo", vacio: "No hay declaraciones pendientes." },
  { estado: "confirmado", titulo: "Confirmadas: se aplican en los plazos procesales", vacio: "Todavía no confirmaste ninguna." },
  { estado: "descartado", titulo: "Descartadas", vacio: "No hay descartadas." },
];

const summary = "cursor-pointer font-mono text-xs text-ink underline hover:text-accent";

function CambiarEstado({ d, estado, children }: { d: Declaracion; estado: "pendiente" | "descartado"; children: string }) {
  return (
    <form action={setEstadoDeclaracionAction}>
      <input type="hidden" name="id" value={d.id} />
      <input type="hidden" name="estado" value={estado} />
      <button type="submit" aria-label={`${children}: ${fechasTexto(d)}, ${alcanceTexto(d)}`} className="font-mono text-xs text-ink-muted underline hover:text-accent">{children}</button>
    </form>
  );
}

/** Lo que dice el portal, siempre como texto. */
const Cita = ({ children }: { children: string }) => <p className="whitespace-pre-line break-words border-l border-line pl-3 font-mono text-xs text-ink">{children}</p>;

/** Noticia o circular leída por la revisión automática: si abrió, y sus adjuntos. */
function Leida({ p }: { p: Publicacion }) {
  const adjuntos = p.attachments ?? [];
  const tipo = p.source === "circulares" ? "circular" : "noticia";
  return (
    <li className="space-y-1">
      <p>
        <a href={p.url} target="_blank" rel="noopener noreferrer" className="text-ink underline hover:text-accent">{p.title}</a> ({tipo} del {aDMA(p.publishedAt)})
      </p>
      {p.error && <p className="text-ink">No se pudo abrir la {tipo}: {p.error}.</p>}
      {!adjuntos.length && !p.error && <p className="text-ink">La {tipo} no tiene la resolución adjunta.</p>}
      {adjuntos.map((a) => (
        <p key={a.url}>
          Adjunto: <a href={a.url} target="_blank" rel="noopener noreferrer" className="text-ink underline hover:text-accent">{a.text}</a>
          {!a.opens && <span className="text-ink"> · no se pudo abrir</span>}
        </p>
      ))}
      {p.text && (
        <details>
          <summary className={summary}>Qué dice la {tipo}</summary>
          <Cita>{p.text}</Cita>
        </details>
      )}
    </li>
  );
}

function Ficha({ d, lugares, leidas }: { d: Declaracion; lugares: string[]; leidas: Publicacion[] }) {
  const origen = leidas.find((p) => p.url === d.enlace)?.source === "circulares" ? "la circular" : "la noticia";
  const tardia = d.publicado !== null && d.publicado > d.fechas[0];
  return (
    <li id={`d-${d.id}`} className="scroll-mt-20 rounded border border-line bg-surface p-4 space-y-2">
      <h3 className="font-mono text-sm font-bold text-ink">{fechasTexto(d)}</h3>
      {d.sinCotejar && <p className="border-l-2 border-accent pl-3 font-mono text-xs font-bold text-ink">Según {origen}, sin cotejar</p>}
      <p className="font-mono text-xs text-ink">{alcanceTexto(d)}</p>
      {leidas.some((p) => p.previousText !== null) && <p className="border-l-2 border-accent pl-3 font-mono text-xs text-ink">La publicación cambió después de leerla: mirá «Publicaciones que cambiaron», arriba. Esta ficha no se modificó.</p>}
      <p className="font-mono text-xs text-ink-muted">
        {fuenteTexto(d)}
        {d.fechaResolucion && `, del ${aDMA(d.fechaResolucion)}`}
        {d.publicado && ` · publicada el ${aDMA(d.publicado)}`}
        {tardia && " (después de iniciados los días declarados)"}
      </p>
      {d.nota && <p className="font-mono text-xs text-ink border-l border-line pl-3 whitespace-pre-line">{d.nota}</p>}
      <p className="flex flex-wrap gap-3 font-mono text-xs">
        {d.enlace && <a href={d.enlace} target="_blank" rel="noopener noreferrer" className="text-ink underline hover:text-accent">Publicación oficial</a>}
        {d.adjunto && <a href={d.adjunto} target="_blank" rel="noopener noreferrer" className="text-ink underline hover:text-accent">Resolución o circular (PDF)</a>}
      </p>
      {leidas.length > 0 && <ul className="space-y-2 font-mono text-xs text-ink-muted">{leidas.map((p) => <Leida key={p.url} p={p} />)}</ul>}
      {d.estado === "pendiente" ? (
        <>
          <details>
            <summary className={summary}>Revisar y confirmar</summary>
            <div className="pt-3"><DeclaracionForm d={d} localidades={lugares} /></div>
          </details>
          <CambiarEstado d={d} estado="descartado">Descartar</CambiarEstado>
        </>
      ) : (
        <CambiarEstado d={d} estado="pendiente">Volver a pendiente</CambiarEstado>
      )}
    </li>
  );
}

export default function InhabilesPage() {
  const db = getDb();
  const todas = listDeclaraciones(db);
  const leidas = publicaciones(db);
  const cambiadas = leidas.filter((p) => p.previousText !== null);
  const faltan = circularesFaltantes(db);
  const estado = estadoPortal(db);
  const lugares = localidades(todas);
  return (
    <div className="mx-auto max-w-reading space-y-6">
      <div className="relative pl-4 border-l-2 border-accent">
        <Link href="/calcular/plazos" className="font-mono text-xs text-ink-muted hover:text-accent transition-colors">← plazos procesales</Link>
        <h1 className="font-mono text-2xl font-bold mt-1" style={{ color: "var(--color-accent)" }}>Días declarados inhábiles</h1>
        <p className="font-mono text-xs text-ink-muted mt-0.5">Noticias y circulares del Poder Judicial desde 2026</p>
      </div>
      <section aria-label="Revisión del portal" className="space-y-2 rounded border border-line bg-surface p-4 font-mono text-xs text-ink-muted">
        {estado.map((e) => (
          <p key={e.fuente}>
            {revisadoTexto(e)}
            {e.enCurso && " · revisión en curso"}
            {e.problema && <span className="font-bold text-ink"> · Problema: {e.problema}</span>}
            {" · "}
            <a href={e.enlace} target="_blank" rel="noopener noreferrer" className="underline hover:text-accent">ver en el portal</a>
          </p>
        ))}
        {faltan.length > 0 && (
          <p className="border-l-2 border-accent pl-3 text-ink">
            No se {faltan.length === 1 ? "pudo revisar la circular" : "pudieron revisar las circulares"} {faltan.slice(0, 20).join(", ")}{faltan.length > 20 && ` y ${faltan.length - 20} más`}: no {faltan.length === 1 ? "aparece" : "aparecen"} en el listado del portal.
          </p>
        )}
        <p>Se revisa sola cada 24 horas, al iniciar la app o abrir la calculadora. Solo agrega pendientes y avisa cambios. Reconoce las publicaciones cuyo título o copete habla de días inhábiles.</p>
        <RevisarAhora />
      </section>
      {cambiadas.length > 0 && (
        <section className="space-y-3">
          <h2 className="font-mono text-xs font-semibold uppercase tracking-widest" style={{ color: "var(--color-cyan)" }}>Publicaciones que cambiaron [{cambiadas.length}]</h2>
          <ul className="space-y-3">
            {cambiadas.map((p) => (
              <li key={p.url} className="space-y-2 rounded border border-accent bg-surface p-4 font-mono text-xs text-ink-muted">
                <h3 className="text-sm font-bold text-ink">{p.title}</h3>
                <p>Las declaraciones cargadas no se modificaron. Si el cambio importa, volvé la declaración a pendiente y corregila.</p>
                <p>Antes:</p>
                <Cita>{p.previousText!}</Cita>
                <p>Ahora:</p>
                <Cita>{p.text!}</Cita>
                <form action={marcarCambioVistoAction}>
                  <input type="hidden" name="url" value={p.url} />
                  <button type="submit" aria-label={`Marcar como visto: ${p.title}`} className="text-ink underline hover:text-accent">Marcar como visto</button>
                </form>
              </li>
            ))}
          </ul>
        </section>
      )}
      <p className="font-mono text-xs text-ink-muted">
        Confirmá solo si una resolución declara inhábil el día, o si consta que las oficinas no atendieron al público al menos cuatro horas (CGP art. 96.1). Un feriado local no alcanza por sí solo. No se aplican al cómputo de pena, a la prescripción ni a la caducidad ante el TCA.
      </p>
      {GRUPOS.map(({ estado, titulo, vacio }) => {
        const ds = todas.filter((d) => d.estado === estado);
        return (
          <section key={estado} className="space-y-3">
            <h2 className="font-mono text-xs font-semibold uppercase tracking-widest" style={{ color: "var(--color-cyan)" }}>{titulo} [{ds.length}]</h2>
            {ds.length ? <ul className="space-y-3">{ds.map((d) => <Ficha key={d.id} d={d} lugares={lugares} leidas={leidas.filter((p) => p.declarationIds?.includes(d.id))} />)}</ul> : <p className="font-mono text-xs text-ink-muted">{vacio}</p>}
          </section>
        );
      })}
      <details className="rounded border border-line bg-surface p-4">
        <summary className={summary}>Cargar otra declaración</summary>
        <div className="pt-3"><DeclaracionForm key={todas.length} localidades={lugares} /></div>
      </details>
    </div>
  );
}
