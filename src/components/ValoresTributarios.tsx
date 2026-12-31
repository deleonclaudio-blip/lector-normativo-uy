"use client";
import type { ReactNode } from "react";
import { AvisoEscalas, CampoBpc, fechaCorta, Fuente, useBpc } from "@/components/Valores";
import { BPC, SMN, TOPE_JUB, VALORES, fechaTexto, fmtValor, mesTexto, uiEn, valorEn, type Vigente } from "@/lib/valores";

const pesos = (n: number) => `$ ${n.toLocaleString("es-UY")}`;

export function ValoresTributarios() {
  const b = useBpc();
  const smn = valorEn(SMN, b.fecha);
  const oficial = !!b.v && b.bpc === b.v.valor;
  const falta = "Falta";
  const tope = valorEn(TOPE_JUB, b.fecha);
  const ui = uiEn(b.fecha);
  const { ur } = VALORES;
  // ya fijados, que rigen después de la fecha elegida
  const futuros = (serie: Vigente<number>[], label: string) =>
    b.fecha ? serie.filter((v) => v.desde > b.fecha).map((v) => ({ label: `${label} — desde ${fechaTexto(v.desde)}`, valor: pesos(v.valor), norma: <Fuente v={v} /> })) : [];
  const filas: Array<{ label: string; valor: string; norma: ReactNode }> = [
    { label: "BPC (Base de Prestaciones y Contribuciones)", valor: b.bpc ? pesos(b.bpc) : falta, norma: oficial ? <Fuente v={b.v!} /> : b.bpc ? "ingresada a mano" : "sin valor revisado a esa fecha" },
    ...futuros(BPC, "BPC"),
    { label: "Salario Mínimo Nacional", valor: smn ? pesos(smn.valor) : falta, norma: smn ? <Fuente v={smn} /> : <>sin valor revisado a esa fecha: ver <a href="https://www.impo.com.uy" target="_blank" rel="noreferrer" className="underline hover:text-accent">IMPO</a></> },
    ...futuros(SMN, "Salario Mínimo Nacional"),
    { label: "Tope de los aportes jubilatorios", valor: tope ? pesos(tope.valor) : falta, norma: tope ? <a href={tope.fuente} target="_blank" rel="noreferrer" className="underline hover:text-accent">BPS, desde el {fechaTexto(tope.desde)}</a> : "sin valor revisado a esa fecha" },
    { label: "UI (Unidad Indexada)", valor: ui ? `$ ${fmtValor(ui.valor, 4)}` : falta, norma: <a href={VALORES.ui.fuente} target="_blank" rel="noreferrer" className="underline hover:text-accent">{ui ? `INE, ${fechaTexto(ui.fecha)}: cambia cada día` : "no está cargada la de ese día: ver INE"}</a> },
    { label: `UR (Unidad Reajustable) de ${mesTexto(ur.mes!)}`, valor: `$ ${fmtValor(ur.valor, 2)}`, norma: <><a href={ur.fuente} target="_blank" rel="noreferrer" className="underline hover:text-accent">{ur.norma}</a>{b.fecha && b.fecha.slice(0, 7) !== ur.mes ? `: es la última cargada, no la de ${mesTexto(b.fecha.slice(0, 7))}` : ""}</> },
    { label: "IVA tasa básica", valor: "22%", norma: "Título 10 T.O." },
    { label: "IVA tasa mínima", valor: "10%", norma: "Título 10 T.O." },
    { label: "IRAE tasa", valor: "25%", norma: "Título 4 T.O." },
    { label: "Mora tributaria — multa", valor: "5% (hasta 5 días hábiles) · 10% (hasta 90 días) · 20% (después), más recargo mensual fijado por el Poder Ejecutivo", norma: "Código Tributario art. 94" },
    { label: "IRPF Cat. II — franja exenta", valor: `7 BPC / mes${b.bpc ? ` (${pesos(7 * b.bpc)})` : ""}`, norma: "Título 7 art. 48 T.O. 2023" },
    { label: "IASS — franja exenta", valor: `9 BPC / mes${b.bpc ? ` (${pesos(9 * b.bpc)})` : ""}`, norma: "Título 12 art. 8 T.O. 2023" },
    { label: "Impuesto al Patrimonio — tasa personas físicas residentes", valor: "0,1% sobre el excedente del mínimo no imponible (fijado cada año)", norma: "Título 14 art. 53 T.O. 2023" },
    { label: "Aguinaldo", valor: "1/12 de lo percibido en el año", norma: "Ley 12.840 art. 2" },
    { label: "Licencia anual", valor: "20 días (sin computar feriados) + 1 día cada 4 años desde el quinto", norma: "Ley 12.590 arts. 1-2" },
  ];

  return (
    <>
      <div className="rounded border border-line bg-surface p-4 space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <CampoBpc id="valores-bpc" b={b} label="Fecha" />
        </div>
        <AvisoEscalas fecha={b.fecha} />
      </div>

      <div className="rounded border border-line bg-surface overflow-hidden">
        <p className="px-4 py-3 font-mono text-xs uppercase tracking-widest border-b border-line" style={{ color: "var(--color-cyan)" }}>// valores{b.fecha && ` al ${fechaCorta(b.fecha)}`}</p>
        <ul className="divide-y divide-line">
          {filas.map((v) => (
            <li key={v.label} className="px-4 py-3 flex flex-col sm:flex-row sm:items-baseline sm:justify-between gap-1">
              <span className="font-mono text-xs text-ink-muted">{v.label}</span>
              <div className="flex items-baseline gap-3">
                <span className="font-mono text-sm font-semibold" style={{ color: "var(--color-accent)" }}>{v.valor}</span>
                <span className="font-mono text-xs text-ink-muted">{v.norma}</span>
              </div>
            </li>
          ))}
        </ul>
      </div>
    </>
  );
}
