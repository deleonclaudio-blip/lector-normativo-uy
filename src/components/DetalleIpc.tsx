import Link from "next/link";
import { IPC, nombreMes, type Actualizacion } from "@/lib/ipc";
import { fmtN } from "@/lib/calc";

/** Índice con las cifras necesarias para rehacer la cuenta: los de antes de 1990 son muy chicos. */
const fIndice = (n: number | null) => (n === null ? "sin publicar" : n.toLocaleString("es-UY", { maximumSignificantDigits: 8 }));

const Fila = ({ l, v }: { l: string; v: string }) => (
  <div className="flex justify-between items-baseline gap-4 py-1.5 border-b border-line">
    <span className="font-mono text-xs text-ink-muted">{l}</span>
    <span className="font-mono text-sm text-ink text-right">{v}</span>
  </div>
);

/** Los dos índices usados, el factor y los avisos. */
export function DetalleIpc({ a }: { a: Actualizacion }) {
  return (
    <>
      <Fila l={`IPC de ${nombreMes(a.mesInicial)}`} v={fIndice(a.indiceInicial)} />
      <Fila l={`IPC de ${nombreMes(a.mesFinal)}`} v={fIndice(a.indiceFinal)} />
      <Fila l="Factor de actualización" v={`× ${a.factor.toLocaleString("es-UY", { minimumFractionDigits: 4, maximumSignificantDigits: 8 })} (${fmtN((a.factor - 1) * 100, 2)}% de variación)`} />
      {a.mesInicial < "1993-03" && (
        <p role="status" className="border-l-2 border-accent pl-3 my-2 font-mono text-xs text-ink">
          Hasta el 28/2/1993 los montos estaban en otra moneda: ingresá el monto ya convertido a pesos uruguayos. N$ 1.000 = $ 1 (Ley 16.226 art. 498 y Decreto 636/992) y,
          antes del 1/7/1975, 1.000 pesos = N$ 1 (Decreto-Ley 14.316 art. 1). La app no convierte: el resultado queda en la moneda que ingresaste.
        </p>
      )}
      {a.sinVariacion && (
        <p role="status" className="border-l-2 border-accent pl-3 my-2 font-mono text-xs text-ink">
          El índice final no es posterior al del nacimiento o exigibilidad: no hay variación que aplicar y el monto queda igual.
        </p>
      )}
      {a.mesFaltante && (
        <p role="status" className="border-l-2 border-accent pl-3 my-2 font-mono text-xs text-ink">
          La serie de la app no tiene el índice de {nombreMes(a.mesFaltante)}: usé el último, {nombreMes(a.mesFinal)}. Si el INE ya publicó uno posterior, ingresá los dos
          índices en <Link href="/calcular/actualizacion-dl14500" className="text-cyan underline hover:text-accent">Actualización D.L. 14.500</Link>.
        </p>
      )}
    </>
  );
}

export function FuenteIpc() {
  return (
    <>
      Fuente:{" "}
      <a href={IPC.pagina} target="_blank" rel="noreferrer" className="text-cyan underline hover:text-accent">
        {IPC.fuente}
      </a>
      , base {IPC.base}. Último mes disponible: {nombreMes(IPC.ultimoMes)} (serie copiada el {IPC.copiado.split("-").reverse().join("/")}).
    </>
  );
}
