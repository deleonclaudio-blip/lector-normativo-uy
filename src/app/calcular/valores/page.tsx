import type { Metadata } from "next";
import Link from "next/link";
import {
  VALORES,
  vigente,
  uiDelDia,
  fmtValor,
  fechaTexto,
  mesTexto,
  type Valor,
} from "@/lib/valores";

export const metadata: Metadata = { title: "Valores tributarios" };

// BPC, salario mínimo, UI y UR salen de src/data/valores.json (lo actualiza la tarea de los lunes)
export const revalidate = 3600; // el salario mínimo de enero entra solo cuando llega su fecha

const rige = (v: Valor) => (v.desde ? `desde ${fechaTexto(v.desde)}` : "");

function lista() {
  const bpc = vigente(VALORES.bpc),
    smn = vigente(VALORES.smn),
    ui = uiDelDia(),
    ur = vigente(VALORES.ur);

  // valores ya fijados que todavía no rigen
  const futuros = (v: Valor, actual: Valor, label: string) =>
    (v.proximos ?? [])
      .filter((p) => p.desde && actual.desde && p.desde > actual.desde)
      .map((p) => ({
        label: `${label} — desde ${fechaTexto(p.desde!)}`,
        valor: `$ ${fmtValor(p.valor)}`,
        norma: p.norma,
        fuente: p.fuente,
      }));

  return [
    {
      label: "BPC (Base de Prestaciones y Contribuciones)",
      valor: `$ ${fmtValor(bpc.valor)}`,
      norma: `${bpc.norma} — ${rige(bpc)}`,
      fuente: bpc.fuente,
    },
    ...futuros(VALORES.bpc, bpc, "BPC"),
    {
      label: "Salario Mínimo Nacional",
      valor: `$ ${fmtValor(smn.valor)}`,
      norma: `${smn.norma} — ${rige(smn)}`,
      fuente: smn.fuente,
    },
    ...futuros(VALORES.smn, smn, "Salario Mínimo Nacional"),
    {
      label: "UI (Unidad Indexada) — referencia",
      valor: `$ ${fmtValor(ui.valor, 4)}`,
      norma: `INE ${fechaTexto(ui.fecha)} — varía diariamente`,
      fuente: VALORES.ui.fuente,
    },
    {
      label: "UR (Unidad Reajustable)",
      valor: `$ ${fmtValor(ur.valor, 2)}`,
      norma: `${ur.norma} — ${mesTexto(ur.mes!)} (varía cada mes)`,
      fuente: ur.fuente,
    },
    { label: "IVA tasa básica", valor: "22%", norma: "Título 10 T.O." },
    { label: "IVA tasa mínima", valor: "10%", norma: "Título 10 T.O." },
    { label: "IRAE tasa", valor: "25%", norma: "Título 4 T.O." },
    {
      label: "Mora tributaria — multa",
      valor:
        "5% (hasta 5 días hábiles) · 10% (hasta 90 días) · 20% (después), más recargo mensual fijado por el Poder Ejecutivo",
      norma: "Código Tributario art. 94",
    },
    {
      label: "IRPF Cat. II — franja exenta",
      valor: `7 BPC / mes ($ ${fmtValor(7 * bpc.valor)})`,
      norma: "Título 7 art. 48 T.O. 2023",
    },
    {
      label: "IASS — franja exenta",
      valor: `9 BPC / mes ($ ${fmtValor(9 * bpc.valor)})`,
      norma: "Título 12 art. 8 T.O. 2023",
    },
    {
      label: "Impuesto al Patrimonio — tasa personas físicas residentes",
      valor:
        "0,1% sobre el excedente del mínimo no imponible (fijado cada año)",
      norma: "Título 14 art. 53 T.O. 2023",
    },
    {
      label: "Aguinaldo",
      valor: "1/12 de lo percibido en el año",
      norma: "Ley 12.840 art. 2",
    },
    {
      label: "Licencia anual",
      valor:
        "20 días (sin computar feriados) + 1 día cada 4 años desde el quinto",
      norma: "Ley 12.590 arts. 1-2",
    },
  ];
}

export default function ValoresPage() {
  return (
    <div className="mx-auto max-w-reading space-y-6">
      <div className="relative pl-4 border-l-2 border-accent">
        <Link
          href="/calcular"
          className="font-mono text-xs text-ink-muted hover:text-accent transition-colors"
        >
          ← calculadoras
        </Link>
        <h1
          className="font-mono text-2xl font-bold mt-1"
          style={{
            color: "var(--color-accent)",
            textShadow: "0 0 12px rgba(var(--accent-c),0.4)",
          }}
        >
          Valores tributarios
        </h1>
        <p className="font-mono text-xs text-ink-muted mt-0.5">
          Revisados el {fechaTexto(VALORES.revisado)}
        </p>
      </div>

      <div className="rounded border border-line bg-surface overflow-hidden">
        <p
          className="px-4 py-3 font-mono text-xs uppercase tracking-widest border-b border-line"
          style={{ color: "var(--color-cyan)" }}
        >
          // valores vigentes
        </p>
        <ul className="divide-y divide-line">
          {lista().map((v) => (
            <li
              key={v.label}
              className="px-4 py-3 flex flex-col sm:flex-row sm:items-baseline sm:justify-between gap-1"
            >
              <span className="font-mono text-xs text-ink-muted">
                {v.label}
              </span>
              <div className="flex items-baseline gap-3">
                <span
                  className="font-mono text-sm font-semibold"
                  style={{ color: "var(--color-accent)" }}
                >
                  {v.valor}
                </span>
                {"fuente" in v && v.fuente ? (
                  <a
                    href={v.fuente}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-mono text-xs text-ink-muted underline decoration-dotted hover:text-accent"
                  >
                    {v.norma}
                  </a>
                ) : (
                  <span className="font-mono text-xs text-ink-muted">
                    {v.norma}
                  </span>
                )}
              </div>
            </li>
          ))}
        </ul>
      </div>

      <p className="font-mono text-xs text-ink-muted border-l border-line pl-3">
        BPC, salario mínimo, UI y UR se revisan cada lunes contra las fuentes
        oficiales (IMPO, INE, MTSS, BPS). El resto: verificar en DGI
        (dgi.gub.uy) y BPS (bps.gub.uy).
      </p>
    </div>
  );
}
