import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "Valores tributarios" };

// Valores 2026 — BPC enero 2026, SMN desde 1/7/2026, UI 12/12/2026, UR noviembre 2026
const VALORES = [
  { label: "BPC (Base de Prestaciones y Contribuciones)", valor: "$ 6.864", norma: "Decreto 11/026 — desde enero 2026" },
  { label: "Salario Mínimo Nacional", valor: "$ 25.383", norma: "Decreto — desde 1/7/2026" },
  { label: "UI (Unidad Indexada) — referencia", valor: "$ 6,7337", norma: "BCU 12/12/2026 — varía diariamente" },
  { label: "UR (Unidad Reajustable)", valor: "$ 1.948,97", norma: "Decreto 299/026 — noviembre 2026 (varía cada mes)" },
  { label: "IVA tasa básica", valor: "22%", norma: "Título 10 T.O." },
  { label: "IVA tasa mínima", valor: "10%", norma: "Título 10 T.O." },
  { label: "IRAE tasa", valor: "25%", norma: "Título 4 T.O." },
  { label: "Mora tributaria — multa", valor: "5% (hasta 5 días hábiles) · 10% (hasta 90 días) · 20% (después), más recargo mensual fijado por el Poder Ejecutivo", norma: "Código Tributario art. 94" },
  { label: "IRPF Cat. II — franja exenta", valor: "7 BPC / mes ($ 48.048)", norma: "Título 7 art. 48 T.O. 2023" },
  { label: "IASS — franja exenta", valor: "9 BPC / mes ($ 61.776)", norma: "Título 12 art. 8 T.O. 2023" },
  { label: "Impuesto al Patrimonio — tasa personas físicas residentes", valor: "0,1% sobre el excedente del mínimo no imponible (fijado cada año)", norma: "Título 14 art. 53 T.O. 2023" },
  { label: "Aguinaldo", valor: "1/12 de lo percibido en el año", norma: "Ley 12.840 art. 2" },
  { label: "Licencia anual", valor: "20 días (sin computar feriados) + 1 día cada 4 años desde el quinto", norma: "Ley 12.590 arts. 1-2" },
];

export default function ValoresPage() {
  return (
    <div className="mx-auto max-w-reading space-y-6">
      <div className="relative pl-4 border-l-2 border-accent">
        <Link href="/calcular" className="font-mono text-xs text-ink-muted hover:text-accent transition-colors">← calculadoras</Link>
        <h1 className="font-mono text-2xl font-bold mt-1" style={{ color: "var(--color-accent)", textShadow: "0 0 12px rgba(var(--accent-c),0.4)" }}>
          Valores tributarios
        </h1>
        <p className="font-mono text-xs text-ink-muted mt-0.5">Referencia 2026</p>
      </div>

      <div className="rounded border border-line bg-surface overflow-hidden">
        <p className="px-4 py-3 font-mono text-xs uppercase tracking-widest border-b border-line" style={{ color: "var(--color-cyan)" }}>// valores vigentes</p>
        <ul className="divide-y divide-line">
          {VALORES.map((v) => (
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

      <p className="font-mono text-xs text-ink-muted border-l border-line pl-3">
        Valores vigentes 2026. Verificar actualizaciones en DGI (dgi.gub.uy), BPS (bps.gub.uy) y BCU (bcu.gub.uy).
      </p>
    </div>
  );
}
