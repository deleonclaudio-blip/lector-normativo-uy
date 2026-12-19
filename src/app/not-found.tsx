import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "Página no encontrada" };

export default function NotFound() {
  return (
    <div className="mx-auto max-w-reading space-y-3">
      <h1 className="font-serif text-2xl font-semibold">Esta página no existe</h1>
      <p className="text-ink-muted">Puede que el enlace esté mal escrito o que la página se haya movido.</p>
      <p className="flex gap-4">
        <Link href="/" className="text-accent underline">Volver al inicio</Link>
        <Link href="/buscar" className="text-accent underline">Buscar</Link>
      </p>
    </div>
  );
}
