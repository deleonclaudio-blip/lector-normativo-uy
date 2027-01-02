"use client";
import { useEffect, useState } from "react";
import { hoyLocal, pos, tasaFonasaPersonal } from "@/lib/calc";
import { APORTES, BPC, ESCALAS_REVISADAS_HASTA, GARANTIA, SENTENCIA_GARANTIA, TOPE_JUB, VALORES, fmtValor, mesTexto, uiEn, valorEn, type TasasFonasa, type Vigente } from "@/lib/valores";

const inp = "w-full rounded border border-line bg-paper px-3 py-2 font-mono text-sm text-ink focus:outline-none focus:border-accent focus:shadow-[0_0_0_1px_rgba(var(--accent-c),0.2)] transition-all";
const lbl = "block font-mono text-xs uppercase tracking-wide text-ink-muted mb-1";
const avisoCls = "font-mono text-xs text-ink border-l-2 border-accent pl-3 mt-2";

export const fechaCorta = (f: string) => f.split("-").reverse().join("/");
const num = (n: number) => n.toLocaleString("es-UY", { maximumFractionDigits: 3 });

/** Fecha del cálculo: hoy, salvo que se cambie. Se pone en el navegador porque la página se genera de antemano. */
export function useFechaCalculo() {
  const [fecha, setFecha] = useState("");
  useEffect(() => setFecha((f) => f || hoyLocal()), []);
  return [fecha, setFecha] as const;
}

export function CampoFecha({ id, label, fecha, setFecha }: { id: string; label: string; fecha: string; setFecha: (f: string) => void }) {
  return (
    <div>
      <label htmlFor={id} className={lbl}>{label}</label>
      <input id={id} className={inp} type="date" value={fecha} onChange={(e) => setFecha(e.target.value)} />
    </div>
  );
}

export function Fuente({ v }: { v: Pick<Vigente<unknown>, "norma" | "fuente" | "desde" | "revisado"> }) {
  return (
    <>
      <a href={v.fuente} target="_blank" rel="noreferrer" className="underline hover:text-accent">{v.norma}</a>, desde el {fechaCorta(v.desde)}
      {v.revisado && ` (última revisión: ${fechaCorta(v.revisado)})`}
    </>
  );
}

/** La BPC que rige en la fecha, o la que se escriba. `bpc` es 0 si falta: no se calcula. */
export function useBpc() {
  const [fecha, setFechaCruda] = useFechaCalculo();
  const [manual, setManual] = useState<string | null>(null);
  const v = valorEn(BPC, fecha);
  const texto = manual ?? (v ? String(v.valor) : "");
  const setFecha = (f: string) => {
    setFechaCruda(f);
    setManual(null); // lo escrito era para la otra fecha
  };
  return { fecha, setFecha, v, texto, setManual, bpc: pos(texto) || 0 };
}

export function CampoBpc({ id, b, label = "Fecha del cálculo" }: { id: string; b: ReturnType<typeof useBpc>; label?: string }) {
  return (
    <>
      <CampoFecha id={`${id}-fecha`} label={label} fecha={b.fecha} setFecha={b.setFecha} />
      <div>
        <label htmlFor={id} className={lbl}>BPC a esa fecha ($)</label>
        <input id={id} className={inp} type="number" min="0" value={b.texto} onChange={(e) => b.setManual(e.target.value)} />
        {b.v && Number(b.texto) === b.v.valor && <p className="font-mono text-xs text-ink-muted mt-1"><Fuente v={b.v} /></p>}
        {b.fecha && !b.v && (
          <p role="status" className={avisoCls}>
            Falta la BPC para el {fechaCorta(b.fecha)}: no hay un valor revisado. Buscala en{" "}
            <a href="https://www.impo.com.uy" target="_blank" rel="noreferrer" className="underline hover:text-accent">IMPO</a> y escribila acá.
          </p>
        )}
      </div>
    </>
  );
}

const CAMPOS = [
  ["jubilatorio", "Jubilatorio personal (%)"],
  ["fonasa", "FONASA personal, según tu situación (%)"],
  ["frl", "FRL personal (%)"],
  ["jubilatorioPatronal", "Jubilatorio patronal (%)"],
  ["fonasaPatronal", "FONASA patronal (%)"],
  ["frlPatronal", "FRL patronal (%)"],
  ["garantia", "Fondo de garantía (%)"],
] as const;
type Campo = (typeof CAMPOS)[number][0];

export interface TasasResueltas extends Record<Exclude<Campo, "fonasa">, number> {
  fonasaPersonal: (nominal: number, bpc: number, conyuge: boolean, hijos: boolean) => number;
}

/** Tasas de aportes a la fecha, en fracción (0,15). Null si no están revisadas y falta escribir alguna. */
export function useAportes(fecha: string) {
  const [escrito, setEscrito] = useState<{ fecha: string; t: Partial<Record<Campo, string>> }>({ fecha: "", t: {} });
  const manual = escrito.fecha === fecha ? escrito.t : {};
  const set = (k: Campo, x: string) => setEscrito({ fecha, t: { ...manual, [k]: x } });
  const v = valorEn(APORTES, fecha);
  const g = valorEn(GARANTIA, fecha);
  // las que no están revisadas para la fecha se piden a mano
  const faltan = CAMPOS.filter(([k]) => !(k === "garantia" ? g : v));
  const escritas = Object.fromEntries(faltan.map(([k]) => [k, pos(manual[k] ?? "")])) as Record<Campo, number>;
  let tasas: TasasResueltas | null = null;
  if (Object.values(escritas).every((x) => x >= 0 && x <= 100)) {
    const { fonasa, ...t } = { ...v?.valor, ...(g && { garantia: g.valor }), ...escritas } as Record<Exclude<Campo, "fonasa">, number> & { fonasa: number | TasasFonasa };
    tasas = { ...fraccion(t), fonasaPersonal: (n, b, c, h) => (typeof fonasa === "number" ? fonasa / 100 : tasaFonasaPersonal(n, b, c, h, fonasa)) };
  }
  return { fecha, v, g, faltan, manual, set, tasas };
}

const fraccion = <K extends string>(t: Record<K, number>) => Object.fromEntries(Object.entries<number>(t).map(([k, x]) => [k, x / 100])) as Record<K, number>;

export function CamposAportes({ id, a }: { id: string; a: ReturnType<typeof useAportes> }) {
  if (!a.fecha) return null;
  const ley = a.v && (
    <div className="space-y-2 font-mono text-xs text-ink-muted">
      <p>Tasas de aportes fijadas por ley: <Fuente v={a.v} />. {NOTA_FRL}</p>
      {a.g && (
        <p>
          Fondo de Garantía de Créditos Laborales, {num(a.g.valor)}% patronal: <Fuente v={a.g} />. Corresponde a los empleadores del ámbito del BPS, no a los afiliados
          a la Caja Bancaria o a la Caja Notarial (<a href={SENTENCIA_GARANTIA.fuente} target="_blank" rel="noreferrer" className="underline hover:text-accent">{SENTENCIA_GARANTIA.norma}</a>).
          El Poder Ejecutivo puede reducirlo o suspenderlo.
        </p>
      )}
    </div>
  );
  if (!a.faltan.length) return ley;
  const ultima = GARANTIA.findLast((x) => x.hasta < a.fecha);
  return (
    <div className="space-y-3">
      {ley}
      <p role="status" className={avisoCls}>
        {a.v ? "Falta la tasa del Fondo de Garantía" : "Faltan las tasas de aportes"} para el {fechaCorta(a.fecha)}: no hay un dato revisado para esa fecha. Confirmalo en{" "}
        <a href="https://www.bps.gub.uy" target="_blank" rel="noreferrer" className="underline hover:text-accent">bps.gub.uy</a> y escribilo.
      </p>
      <div className="grid gap-4 sm:grid-cols-2">
        {a.faltan.map(([k, label]) => (
          <div key={k}>
            <label htmlFor={`${id}-${k}`} className={lbl}>{label}</label>
            <input id={`${id}-${k}`} className={inp} type="number" min="0" max="100" step="any" value={a.manual[k] ?? ""} onChange={(e) => a.set(k, e.target.value)} />
            {k === "garantia" && ultima && <p className="font-mono text-xs text-ink-muted mt-1">Hasta el {fechaCorta(ultima.hasta)}: {num(ultima.valor)}% ({ultima.norma})</p>}
          </div>
        ))}
      </div>
    </div>
  );
}

/** Las escalas del IRPF y del IASS y las tasas legales no vencen, pero se avisa si no están revisadas para la fecha. */
export function AvisoEscalas({ fecha }: { fecha: string }) {
  if (!fecha || fecha <= ESCALAS_REVISADAS_HASTA) return null;
  return (
    <p role="status" className={avisoCls}>
      Las escalas y tasas impositivas son las revisadas hasta el {fechaCorta(ESCALAS_REVISADAS_HASTA)}: confirmá en IMPO o la DGI que sigan vigentes el {fechaCorta(fecha)}.
    </p>
  );
}

/**
 * Tope de los aportes jubilatorios, personal y patronal: se aplica siempre, salvo que se marque el régimen de transición.
 * `base` es el sueldo sobre el que corren; null si falta el tope de la fecha.
 */
export function useTopeJub(fecha: string, sueldo: number) {
  const [escrito, setEscrito] = useState<{ fecha: string; x: string } | null>(null);
  const [transicion, setTransicion] = useState(false);
  const v = valorEn(TOPE_JUB, fecha);
  const texto = escrito?.fecha === fecha ? escrito.x : v ? String(v.valor) : "";
  const tope = pos(texto) || 0;
  const base = transicion ? sueldo : tope ? Math.min(sueldo, tope) : null;
  return { fecha, v, texto, setTexto: (x: string) => setEscrito({ fecha, x }), tope, transicion, setTransicion, base, topeado: base !== null && base < sueldo };
}

export function CampoTope({ id, t }: { id: string; t: ReturnType<typeof useTopeJub> }) {
  if (!t.fecha) return null;
  return (
    <div className="space-y-2">
      <label htmlFor={id} className={lbl}>Tope de los aportes jubilatorios ($)</label>
      <input id={id} className={inp} type="number" min="0" value={t.texto} disabled={t.transicion} onChange={(e) => t.setTexto(e.target.value)} />
      {t.v && t.tope === t.v.valor && <p className="font-mono text-xs text-ink-muted"><a href={t.v.fuente} target="_blank" rel="noreferrer" className="underline hover:text-accent">Valor del BPS</a>, desde el {fechaCorta(t.v.desde)}</p>}
      {!t.tope && !t.transicion && (
        <p role="status" className={avisoCls}>
          Falta el tope jubilatorio para el {fechaCorta(t.fecha)}{t.v ? "" : ": no hay un valor revisado"}. Está en{" "}
          <a href="https://www.bps.gub.uy/5478/valores-actuales.html" target="_blank" rel="noreferrer" className="underline hover:text-accent">«Valores actuales» del BPS</a>.
        </p>
      )}
      <label className="flex items-center gap-2 cursor-pointer">
        <input type="checkbox" checked={t.transicion} onChange={(e) => t.setTransicion(e.target.checked)} className="accent-accent" />
        <span className="font-mono text-xs text-ink-muted">Régimen de transición (Ley 16.713 art. 64 y Decreto 399/995 art. 57): aportes jubilatorios sin tope</span>
      </label>
    </div>
  );
}

export const NOTA_FRL = "El Poder Ejecutivo puede subir el FRL hasta 0,125% (Ley 19.689 art. 17).";

/** Las normas del tope, para la nota al pie. */
export const NOTA_TOPE =
  "Los aportes jubilatorios se calculan hasta el tope: el personal, por la Ley 16.713 art. 7, la Ley 20.130 art. 22 y el Decreto 399/995 art. 46; el patronal, por la Ley 16.713 art. 14 lit. A y el Decreto 399/995 art. 48. En el régimen de transición (Ley 16.713 art. 64) van sin tope, por el Decreto 399/995 art. 57. FONASA, FRL y Fondo de Garantía se calculan sobre el total del sueldo.";

const usarCls = "mt-1 font-mono text-xs text-ink underline hover:text-accent";

/** Ofrece la UI oficial de ese día exacto, si está cargada. No se completa sola. */
export function UsarUi({ fecha, usar }: { fecha: string | null; usar: (x: string) => void }) {
  if (!fecha) return null;
  const ui = uiEn(fecha);
  if (!ui)
    return (
      <p className="mt-1 font-mono text-xs text-ink-muted">
        La app no tiene la UI del {fechaCorta(fecha)}: buscala en el <a href={VALORES.ui.fuente} target="_blank" rel="noreferrer" className="underline hover:text-accent">INE</a>.
      </p>
    );
  return <button type="button" className={usarCls} onClick={() => usar(String(ui.valor))}>Usar {fmtValor(ui.valor, 4)} (INE, {fechaCorta(fecha)})</button>;
}

/** Ofrece la última UR publicada, con su mes a la vista. No se completa sola. */
export function UsarUr({ usar }: { usar: (x: string) => void }) {
  const { ur } = VALORES;
  return <button type="button" className={usarCls} onClick={() => usar(String(ur.valor))}>Usar {fmtValor(ur.valor, 2)} ({mesTexto(ur.mes!)}, {ur.norma}: la última cargada)</button>;
}
