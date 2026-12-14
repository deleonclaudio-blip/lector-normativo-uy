import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { MobileMenu } from "@/components/MobileMenu";
import { SearchForm } from "@/components/SearchForm";
import { FONT_KEY, FONT_STEPS } from "@/lib/fontSize";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "CADEF", template: "%s · CADEF" },
  description: "Lector anotado de normativa penal uruguaya, para uso personal.",
};

const NAV = [
  { href: "/explorar", label: "Explorar" },
  { href: "/sentencias", label: "Sentencias" },
  { href: "/calcular", label: "Calcular" },
  { href: "/favoritos", label: "Favoritos" },
  { href: "/notas", label: "Notas" },
];

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es-UY" suppressHydrationWarning>
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html: `try{var i=localStorage.getItem(${JSON.stringify(FONT_KEY)});var s=${JSON.stringify(FONT_STEPS)};if(i!==null&&s[+i])document.documentElement.style.setProperty("--text-reading",s[+i]+"rem")}catch(e){}`,
          }}
        />
      </head>
      <body className="min-h-screen relative">
        <a
          href="#contenido"
          className="sr-only focus:not-sr-only focus:absolute focus:left-2 focus:top-2 focus:z-50 focus:bg-surface focus:p-2 focus:text-accent"
        >
          Ir al contenido
        </a>

        {/* Header */}
        <header className="sticky top-0 z-10 border-b border-line bg-paper/90 backdrop-blur-sm">
          {/* Línea de acento superior */}
          <div className="h-px bg-gradient-to-r from-transparent via-accent to-transparent opacity-60" />
          <div className="mx-auto flex max-w-5xl items-center gap-4 px-4 py-3">
            {/* Logo / título */}
            <Link href="/" className="shrink-0 group flex items-center gap-2">
              {/* Icono geométrico — rombo de justicia futurista */}
              <svg
                width="22"
                height="22"
                viewBox="0 0 22 22"
                fill="none"
                aria-hidden="true"
                className="text-accent opacity-80 group-hover:opacity-100 transition-opacity"
              >
                <polygon
                  points="11,1 21,11 11,21 1,11"
                  stroke="currentColor"
                  strokeWidth="1.2"
                  fill="none"
                />
                <polygon
                  points="11,5 17,11 11,17 5,11"
                  stroke="currentColor"
                  strokeWidth="0.6"
                  fill="none"
                  opacity="0.5"
                />
                <circle cx="11" cy="11" r="1.5" fill="currentColor" opacity="0.7" />
              </svg>
              <span
                className="font-mono text-sm font-semibold tracking-widest uppercase"
                style={{ color: "var(--color-accent)", textShadow: "0 0 10px rgba(0,255,65,0.4)" }}
              >
                CADEF
              </span>
            </Link>

            <div className="hidden flex-1 sm:block">
              <SearchForm />
            </div>

            <nav aria-label="Principal" className="ml-auto flex items-center gap-3 text-sm sm:ml-0">
              <Link
                href="/buscar"
                className="rounded border border-line px-3 py-1.5 font-mono text-xs tracking-wide text-ink-muted hover:border-accent hover:text-accent sm:hidden"
              >
                Buscar
              </Link>
              {NAV.map((l) => (
                <Link
                  key={l.href}
                  href={l.href}
                  className="hidden font-mono text-xs tracking-widest uppercase text-ink-muted hover:text-accent hover:drop-shadow-[0_0_6px_rgba(0,255,65,0.5)] transition-all sm:inline"
                >
                  {l.label}
                </Link>
              ))}
              <Suspense>
                <MobileMenu links={NAV} />
              </Suspense>
            </nav>
          </div>
        </header>

        <main id="contenido" className="relative z-10 mx-auto max-w-5xl px-4 py-8">
          {children}
        </main>

        <footer className="relative z-10 border-t border-line py-4">
          <p className="text-center font-mono text-xs text-ink-muted">
            CADEF &mdash; <span className="text-accent">Claudio de León Facchin</span>
          </p>
        </footer>

        {/* Decoración de fondo — formas geométricas */}
        <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-0 overflow-hidden">
          {/* Hexágono grande esquina superior derecha */}
          <svg
            className="absolute -top-24 -right-24 opacity-5"
            width="400"
            height="400"
            viewBox="0 0 400 400"
          >
            <polygon
              points="200,20 360,110 360,290 200,380 40,290 40,110"
              stroke="#00ff41"
              strokeWidth="1"
              fill="none"
            />
            <polygon
              points="200,60 330,130 330,270 200,340 70,270 70,130"
              stroke="#00ff41"
              strokeWidth="0.5"
              fill="none"
            />
          </svg>
          {/* Rejilla diagonal esquina inferior izquierda */}
          <svg
            className="absolute -bottom-16 -left-16 opacity-[0.04]"
            width="300"
            height="300"
            viewBox="0 0 300 300"
          >
            {Array.from({ length: 8 }).map((_, i) => (
              <line
                key={`h${i}`}
                x1="0"
                y1={i * 40}
                x2="300"
                y2={i * 40}
                stroke="#00ff41"
                strokeWidth="0.5"
              />
            ))}
            {Array.from({ length: 8 }).map((_, i) => (
              <line
                key={`v${i}`}
                x1={i * 40}
                y1="0"
                x2={i * 40}
                y2="300"
                stroke="#00ff41"
                strokeWidth="0.5"
              />
            ))}
          </svg>
          {/* Círculo concéntrico centro-derecha */}
          <svg
            className="absolute top-1/2 -right-32 opacity-[0.03] -translate-y-1/2"
            width="350"
            height="350"
            viewBox="0 0 350 350"
          >
            {[70, 120, 160].map((r) => (
              <circle key={r} cx="175" cy="175" r={r} stroke="#00d4ff" strokeWidth="0.8" fill="none" />
            ))}
          </svg>
        </div>
      </body>
    </html>
  );
}
