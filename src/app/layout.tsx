import type { Metadata } from "next";
import Link from "next/link";
import { SearchForm } from "@/components/SearchForm";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Lector normativo", template: "%s · Lector normativo" },
  description: "Lector anotado de normativa penal uruguaya, para uso personal.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es-UY">
      <body className="min-h-screen">
        <a href="#contenido" className="sr-only focus:not-sr-only focus:absolute focus:left-2 focus:top-2 focus:bg-surface focus:p-2">
          Ir al contenido
        </a>
        <header className="sticky top-0 z-10 border-b border-line bg-paper/95 backdrop-blur">
          <div className="mx-auto flex max-w-5xl items-center gap-4 px-4 py-3">
            <Link href="/" className="shrink-0 font-serif text-lg font-semibold text-ink">
              Lector normativo
            </Link>
            <div className="hidden flex-1 sm:block">
              <SearchForm />
            </div>
            <nav aria-label="Principal" className="ml-auto flex items-center gap-3 text-sm sm:ml-0">
              <Link href="/buscar" className="rounded border border-line px-3 py-1.5 sm:hidden">
                Buscar
              </Link>
              <Link href="/favoritos" className="hover:text-accent hover:underline">
                Favoritos
              </Link>
              <Link href="/notas" className="hover:text-accent hover:underline">
                Notas
              </Link>
            </nav>
          </div>
        </header>
        <main id="contenido" className="mx-auto max-w-5xl px-4 py-8">
          {children}
        </main>
      </body>
    </html>
  );
}
