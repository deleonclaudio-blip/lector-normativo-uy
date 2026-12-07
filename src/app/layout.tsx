import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { MobileMenu } from "@/components/MobileMenu";
import { SearchForm } from "@/components/SearchForm";
import { FONT_KEY, FONT_STEPS } from "@/lib/fontSize";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Lector normativo", template: "%s · Lector normativo" },
  description: "Lector anotado de normativa penal uruguaya, para uso personal.",
};

const NAV = [
  { href: "/explorar", label: "Explorar" },
  { href: "/sentencias", label: "Sentencias" },
  { href: "/favoritos", label: "Favoritos" },
  { href: "/notas", label: "Notas" },
];

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es-UY" suppressHydrationWarning>
      <head>
        {/* aplica el tamaño de letra guardado antes del primer pintado */}
        <script
          dangerouslySetInnerHTML={{
            __html: `try{var i=localStorage.getItem(${JSON.stringify(FONT_KEY)});var s=${JSON.stringify(FONT_STEPS)};if(i!==null&&s[+i])document.documentElement.style.setProperty("--text-reading",s[+i]+"rem")}catch(e){}`,
          }}
        />
      </head>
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
              {NAV.map((l) => (
                <Link key={l.href} href={l.href} className="hidden hover:text-accent hover:underline sm:inline">
                  {l.label}
                </Link>
              ))}
              <Suspense>
                <MobileMenu links={NAV} />
              </Suspense>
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
