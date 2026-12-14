import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "Calculadoras" };

const CALCS = [
  { href: "/calcular/liquidacion", label: "Liquidación de egreso", desc: "Indemnización, preaviso, aguinaldo, licencia y salario vacacional." },
  { href: "/calcular/salario", label: "Salario líquido", desc: "Aportes BPS, IRPF y costo total para el empleador." },
  { href: "/calcular/multas-no-registro", label: "Multas trabajo no registrado", desc: "Multas Ley 18.099 por trabajo no registrado o mal registrado." },
  { href: "/calcular/honorarios", label: "Honorarios profesionales", desc: "Rango arancelario mínimo, sugerido y máximo según materia y etapa." },
  { href: "/calcular/itp", label: "ITP compraventa", desc: "Impuesto a la Transmisión Patrimonial y arancel notarial." },
  { href: "/calcular/sucesion", label: "Sucesión", desc: "Legítima y porción disponible con descendientes y/o cónyuge." },
  { href: "/calcular/comision", label: "Comisión inmobiliaria", desc: "Comisión de intermediación en venta o arrendamiento." },
  { href: "/calcular/irpf-inmueble", label: "IRPF venta de inmueble", desc: "Retención del escribano: criterio ficto o real, exoneración vivienda permanente." },
  { href: "/calcular/irpf-independiente", label: "IRPF trabajo independiente", desc: "Anticipo bimestral: gastos fictos, deducciones y retenciones." },
  { href: "/calcular/iass", label: "IASS", desc: "Impuesto de Asistencia a la Seguridad Social sobre jubilaciones." },
  { href: "/calcular/patrimonio", label: "Impuesto al Patrimonio", desc: "Patrimonio neto de persona física, MNI y tasa aplicable." },
  { href: "/calcular/alquiler", label: "Reajuste de alquiler", desc: "Reajuste anual Ley 14.219: menor variación entre IPC y URA." },
  { href: "/calcular/valores", label: "Valores tributarios", desc: "BPC, salario mínimo, UI, IRAE mínimo y otros valores vigentes." },
];

export default function CalcIndex() {
  return (
    <div className="mx-auto max-w-reading space-y-6">
      <div className="relative pl-4 border-l-2 border-accent">
        <p className="font-mono text-xs tracking-widest uppercase mb-1" style={{ color: "var(--color-accent)", opacity: 0.6 }}>
          herramientas
        </p>
        <h1 className="font-mono text-2xl font-bold" style={{ color: "var(--color-accent)", textShadow: "0 0 12px rgba(0,255,65,0.4)" }}>
          Calculadoras
        </h1>
      </div>

      <ul className="grid gap-3 sm:grid-cols-2">
        {CALCS.map((c) => (
          <li key={c.href}>
            <Link
              href={c.href}
              className="flex flex-col gap-1 rounded border border-line bg-surface px-4 py-3 hover:border-accent hover:bg-accent-soft transition-all group"
            >
              <span className="font-mono text-sm font-semibold group-hover:drop-shadow-[0_0_6px_rgba(0,255,65,0.4)] transition-all" style={{ color: "var(--color-accent)" }}>
                {c.label}
              </span>
              <span className="font-mono text-xs text-ink-muted leading-relaxed">{c.desc}</span>
            </Link>
          </li>
        ))}
      </ul>

      <p className="font-mono text-xs text-ink-muted border-l border-line pl-3">
        Cálculos orientativos. Verificar con los valores oficiales vigentes antes de aplicar.
      </p>
    </div>
  );
}
