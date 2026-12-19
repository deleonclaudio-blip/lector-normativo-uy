import Link from "next/link";

export const metadata = { title: "Trabajo no registrado" };

export default function MultasNoRegistroPage() {
  return (
    <div className="mx-auto max-w-reading space-y-6">
      <div className="relative pl-4 border-l-2 border-accent">
        <Link href="/calcular" className="font-mono text-xs text-ink-muted hover:text-accent transition-colors">← calculadoras</Link>
        <h1 className="font-mono text-2xl font-bold mt-1" style={{ color: "var(--color-accent)" }}>
          Trabajo no registrado
        </h1>
      </div>
      <p className="font-mono text-sm text-ink-muted border-l border-line pl-3">
        Esta calculadora fue retirada. Atribuía a la Ley 18.099 una multa de 5 BPC por mes de trabajo no registrado,
        pero esa ley regula la responsabilidad en la tercerización y no establece esa multa. Hasta reconstruirla con
        el régimen sancionatorio vigente (BPS y MTSS), no se ofrece un cálculo.
      </p>
    </div>
  );
}
