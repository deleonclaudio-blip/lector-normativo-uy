import type { Metadata } from "next";
import Link from "next/link";
import { ValoresTributarios } from "@/components/ValoresTributarios";
import { VALORES, fechaTexto } from "@/lib/valores";

export const metadata: Metadata = { title: "Valores tributarios" };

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
        <p className="font-mono text-xs text-ink-muted mt-0.5">Los que rigen en la fecha que elijas, con su norma · revisados el {fechaTexto(VALORES.revisado)}</p>
        {!!VALORES.sinConfirmar?.length && (
          <p role="status" className="font-mono text-xs text-ink mt-2">
            En esa revisión no se pudo confirmar: {VALORES.sinConfirmar.join(", ")}. Queda el último valor confirmado; verificalo en la fuente.
          </p>
        )}
      </div>

      <ValoresTributarios />

      <p className="nota-calc">
        BPC, tope jubilatorio, UI y UR se revisan cada lunes contra las fuentes oficiales (IMPO, INE, BPS). El resto: verificar en DGI (dgi.gub.uy) y BPS (bps.gub.uy).
      </p>
    </div>
  );
}
