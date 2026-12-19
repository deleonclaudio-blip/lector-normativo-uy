import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "Calculadoras" };

const CALCS = [
  // Laboral
  { href: "/calcular/liquidacion",        label: "Liquidación de egreso",        desc: "Indemnización por despido, aguinaldo, licencia y salario vacacional.", grupo: "Laboral" },
  { href: "/calcular/salario",            label: "Salario líquido",              desc: "Aportes BPS, IRPF Cat. II y costo total para el empleador.", grupo: "Laboral" },
  { href: "/calcular/aportes-patronales", label: "Aportes patronales",           desc: "Costo total empleador: BPS, FONASA, BSE, FRL, con detalle por trabajador.", grupo: "Laboral" },
  { href: "/calcular/multas-no-registro", label: "Trabajo no registrado",        desc: "Multas Ley 18.099 por trabajo no registrado o mal registrado.", grupo: "Laboral" },
  // Tributario
  { href: "/calcular/iass",               label: "IASS",                         desc: "Impuesto de Asistencia a la Seguridad Social sobre jubilaciones.", grupo: "Tributario" },
  { href: "/calcular/irpf-inmueble",      label: "IRPF venta de inmueble",       desc: "Retención: criterio ficto o real, exoneración vivienda permanente.", grupo: "Tributario" },
  { href: "/calcular/irpf-independiente", label: "IRPF trabajo independiente",   desc: "Anticipo mensual: gastos fictos del 30%, deducciones y retenciones.", grupo: "Tributario" },
  { href: "/calcular/irpf-cat1",          label: "IRPF Categoría I",             desc: "Rentas de capital: dividendos (7%), intereses y ganancias (12%).", grupo: "Tributario" },
  { href: "/calcular/patrimonio",         label: "Impuesto al Patrimonio",       desc: "Patrimonio neto de persona física, MNI y tasa aplicable.", grupo: "Tributario" },
  { href: "/calcular/itp",                label: "ITP compraventa",              desc: "Impuesto a la Transmisión Patrimonial y arancel notarial.", grupo: "Tributario" },
  // Inmobiliario / civil
  { href: "/calcular/comision",           label: "Comisión inmobiliaria",        desc: "Comisión de intermediación en venta o arrendamiento.", grupo: "Inmobiliario" },
  { href: "/calcular/alquiler",           label: "Reajuste de alquiler",         desc: "Reajuste anual Ley 14.219: menor variación entre IPC y URA.", grupo: "Inmobiliario" },
  { href: "/calcular/sucesion",           label: "Sucesión",                     desc: "Legítima y porción disponible con descendientes y/o cónyuge.", grupo: "Civil" },
  { href: "/calcular/honorarios",         label: "Honorarios profesionales",     desc: "Rango arancelario mínimo, sugerido y máximo según materia y etapa.", grupo: "Civil" },
  // Financiero / deuda
  { href: "/calcular/intereses",          label: "Intereses moratorios",         desc: "Interés simple o compuesto sobre capital adeudado. Tasas DGI, BCU, BPS.", grupo: "Deuda" },
  { href: "/calcular/reajuste",           label: "Reajuste histórico IPC / UI",  desc: "Actualización de montos históricos por variación del IPC o de la UI.", grupo: "Deuda" },
  { href: "/calcular/horas-extra",         label: "Horas extra",                  desc: "Ley 15.996: recargo 100% día hábil, 150% feriado o descanso; nocturnidad.", grupo: "Laboral" },
  { href: "/calcular/desempleo",           label: "Subsidio por desempleo",       desc: "DL 15.180: escala 66% a 40% del promedio de 6 meses, topes en BPC.", grupo: "Laboral" },
  { href: "/calcular/bps-autonomo",        label: "BPS unipersonal",              desc: "Aporte mensual de una unipersonal sin dependientes, según la tabla oficial del BPS.", grupo: "Laboral" },
  // Tributario
  { href: "/calcular/irae",                label: "IRAE",                         desc: "25% sobre renta neta vs mínimo patrimonial 0.1%. El mayor de los dos.", grupo: "Tributario" },
  // Civil / Familia
  { href: "/calcular/pension-alimenticia", label: "Pensión alimenticia",          desc: "Rango orientativo según número de hijos e ingresos del obligado.", grupo: "Civil" },
  { href: "/calcular/gananciales",         label: "Liquidación de gananciales",   desc: "Sociedad conyugal: (activos − deudas) / 2 más bienes propios.", grupo: "Civil" },
  // Procesal
  { href: "/calcular/plazos",             label: "Plazos procesales",            desc: "Vencimiento de términos: CGP, CPP 2017, Laboral y Amparo.", grupo: "Procesal" },
  { href: "/calcular/prescripcion",        label: "Prescripción extintiva",       desc: "Civil, laboral, penal (CP art. 117) y TCA: fecha de prescripción.", grupo: "Procesal" },
  { href: "/calcular/computo-pena",        label: "Cómputo de pena",              desc: "Preventiva imputable, fechas de 1/3, 1/2, 2/3 y fin de condena.", grupo: "Procesal" },
  // Deuda / actualización
  { href: "/calcular/actualizacion-dl14500", label: "Actualización D.L. 14.500 (UI)", desc: "Ajuste de obligaciones por variación de la Unidad Indexada.", grupo: "Deuda" },
  { href: "/calcular/actualizacion-ur",      label: "Actualización por UR",            desc: "Ajuste de obligaciones por variación de la Unidad Reajustable.", grupo: "Deuda" },
  // Civil / sucesorio
  { href: "/calcular/usufructo",             label: "Usufructo / nuda propiedad",      desc: "Tabla fiscal DGI/ITP: valor del usufructo vitalicio o temporal y nuda propiedad.", grupo: "Civil" },
  { href: "/calcular/donacion-inoficiosa",   label: "Donación inoficiosa",             desc: "Ley 20.021 (2022): porción libre de disposición y exceso sobre la legítima.", grupo: "Civil" },
  { href: "/calcular/subrogacion-real",      label: "Subrogación real (soc. conyugal)", desc: "Crédito del cónyuge por fondos propios aportados a bien ganancial.", grupo: "Civil" },
  { href: "/calcular/milesimas-ph",          label: "Milésimas propiedad horizontal",  desc: "Leyes 10.751 y 13.728: reparto proporcional por superficie de cada unidad.", grupo: "Inmobiliario" },
  // Tributario
  { href: "/calcular/irpf-fraccionamiento",  label: "IRPF fraccionamiento inmueble",   desc: "Prorrateo del valor de adquisición por superficie vendida. Cat. I 12%.", grupo: "Tributario" },
  { href: "/calcular/honorarios-automotor",  label: "Honorarios automotores",          desc: "Arancel orientativo AEU: escala por valor del vehículo, con IVA.", grupo: "Civil" },
  // Herramientas
  { href: "/calcular/transcriptor",       label: "Transcriptor de audio",        desc: "Dictado en tiempo real: voz a texto con timestamps, descarga .txt y copia.", grupo: "Herramientas" },
  // Referencia
  { href: "/calcular/valores",            label: "Valores tributarios",          desc: "BPC, salario mínimo, UI, IRAE mínimo y otros valores vigentes.", grupo: "Referencia" },
];

const GRUPOS = [...new Set(CALCS.map(c => c.grupo))];

export default function CalcIndex() {
  return (
    <div className="mx-auto max-w-reading space-y-8">
      <div className="relative pl-4 border-l-2 border-accent">
        <p className="font-mono text-xs tracking-widest uppercase mb-1" style={{ color: "var(--color-accent)", opacity: 0.6 }}>
          herramientas
        </p>
        <h1 className="font-mono text-2xl font-bold" style={{ color: "var(--color-accent)", textShadow: "0 0 12px rgba(var(--accent-c),0.4)" }}>
          Calculadoras
        </h1>
      </div>

      {GRUPOS.map(grupo => (
        <section key={grupo} className="reveal space-y-2">
          <div className="flex items-center gap-3">
            <span className="font-mono text-xs opacity-50" style={{ color: "var(--color-accent)" }}>//</span>
            <h2 className="font-mono text-xs font-semibold tracking-widest uppercase" style={{ color: "var(--color-cyan)" }}>
              {grupo}
            </h2>
            <div className="flex-1 h-px bg-gradient-to-r from-line to-transparent" />
          </div>
          <ul className="stagger-list grid gap-2 sm:grid-cols-2">
            {CALCS.filter(c => c.grupo === grupo).map((c) => (
              <li key={c.href}>
                <Link
                  href={c.href}
                  className="calc-card flex flex-col gap-1 rounded border border-line bg-surface px-4 py-3 hover:border-accent hover:bg-accent-soft group"
                >
                  <span className="font-mono text-sm font-semibold group-hover:drop-shadow-[0_0_6px_rgba(var(--accent-c),0.4)] transition-all" style={{ color: "var(--color-accent)" }}>
                    {c.label}
                  </span>
                  <span className="font-mono text-xs text-ink-muted leading-relaxed">{c.desc}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ))}

      <p className="font-mono text-xs text-ink-muted border-l border-line pl-3">
        Cálculos orientativos. Verificar con valores oficiales vigentes antes de aplicar.
      </p>
    </div>
  );
}
