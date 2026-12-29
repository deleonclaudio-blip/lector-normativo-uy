import type { Metadata } from "next";
import Link from "next/link";
import { Suspense, ViewTransition } from "react";
import { Inter } from "next/font/google";
import { MobileMenu } from "@/components/MobileMenu";
import { SearchForm } from "@/components/SearchForm";
import { OutsideHome } from "@/components/OutsideHome";
import { CadefLogo } from "@/components/CadefLogo";
import { FONT_KEY, FONT_STEPS } from "@/lib/fontSize";
import { logoutAction } from "@/app/login/actions";
import { authMode } from "@/lib/auth";
import { hasSession } from "@/lib/session";
import "./globals.css";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter" });

export const metadata: Metadata = {
  title: { default: "CADEF", template: "%s · CADEF" },
  description: "Lector anotado de normativa penal uruguaya, para uso personal.",
};

const NAV = [
  { href: "/explorar", label: "Explorar" },
  { href: "/sentencias", label: "Sentencias" },
  { href: "/calcular", label: "Calcular" },
  { href: "/transcriptor", label: "Transcriptor" },
  { href: "/favoritos", label: "Favoritos" },
  { href: "/notas", label: "Notas" },
  { href: "/importar", label: "Importar" },
];

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  // «Salir» solo con contraseña configurada y sesión abierta
  const signedIn = authMode() === "on" && (await hasSession());
  return (
    <html lang="es-UY" className={inter.variable} suppressHydrationWarning>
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
        <header className="site-header sticky top-0 z-30 border-b border-line bg-paper/90 backdrop-blur-[14px]">
          {/* Línea de acento superior animada */}
          <div className="h-px accent-flow" />
          <div className="mx-auto flex max-w-5xl items-center gap-4 px-4 py-3">
            {/* Logo / título */}
            <Link href="/" className="shrink-0 group flex items-center gap-2" aria-label="CADEF — inicio">
              <CadefLogo variant="compact" className="w-10 h-10" />
              <span
                className="font-mono text-sm font-semibold tracking-widest uppercase"
                style={{
                  color: "var(--color-accent)",
                  textShadow: "0 0 10px rgba(var(--accent-c),0.4)",
                }}
              >
                CADEF
              </span>
            </Link>

            <div className="hidden flex-1 sm:block">
              <OutsideHome>
                <SearchForm />
              </OutsideHome>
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
                  className="nav-link hidden font-mono text-xs tracking-widest uppercase text-ink-muted hover:text-accent lg:inline-block"
                >
                  {l.label}
                </Link>
              ))}
              <Suspense>
                <MobileMenu links={NAV} />
              </Suspense>
              {signedIn && (
                <form action={logoutAction}>
                  <button
                    type="submit"
                    className="font-mono text-xs tracking-widest uppercase text-ink-muted hover:text-accent"
                    title="Cerrar la sesión en este dispositivo"
                  >
                    Salir
                  </button>
                </form>
              )}
            </nav>
          </div>
        </header>

        <main id="contenido" className="relative z-10 mx-auto max-w-5xl px-4 py-8" style={{ animation: "fade-up 0.38s ease-out" }}>
          <ViewTransition default="pagina">{children}</ViewTransition>
        </main>

        <footer className="relative z-10 border-t border-line py-4">
          <div className="flex flex-col items-center gap-1">
            <span className="flex gap-4">
              <Link href="/" className="font-mono text-xs text-ink-muted hover:text-accent transition-colors tracking-widest uppercase">↑ Inicio</Link>
              <Link href="/novedades" className="font-mono text-xs text-ink-muted hover:text-accent transition-colors tracking-widest uppercase">Novedades</Link>
              <Link href="/respaldo" className="font-mono text-xs text-ink-muted hover:text-accent transition-colors tracking-widest uppercase">Respaldo</Link>
            </span>
            <p className="text-center font-mono text-xs text-ink-muted">
              CADEF &mdash; <span className="text-accent">Claudio De León Facchín</span>
            </p>
          </div>
        </footer>

        {/* Decoración de fondo — HUD sci-fi */}
        <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-0 overflow-hidden">

          {/* Línea de escaneo horizontal */}
          <div
            style={{
              position: "absolute",
              top: 0,
              left: 0,
              right: 0,
              height: "1px",
              background:
                "linear-gradient(90deg, transparent, rgba(var(--accent-c),0.18) 20%, rgba(var(--accent-c),0.32) 50%, rgba(var(--accent-c),0.18) 80%, transparent)",
              animation: "scan-sweep 40s linear infinite",
            }}
          />

          {/* Rejilla de perspectiva — base inferior tipo Tron */}
          <svg
            className="text-accent"
            style={{ position: "absolute", bottom: 0, left: 0, width: "100%", height: "360px", opacity: 0.055 }}
            viewBox="0 0 1440 360"
            preserveAspectRatio="none"
          >
            {/* Horizontales con espaciado perspectivo */}
            {[358, 290, 228, 174, 128, 90, 60, 38, 22, 11, 4].map((y, i) => (
              <line key={`h${i}`} x1="0" y1={y} x2="1440" y2={y} stroke="currentColor" strokeWidth={i < 6 ? 0.6 : 0.35} />
            ))}
            {/* Radiales desde punto de fuga central */}
            {Array.from({ length: 26 }, (_, i) => {
              const x = (i / 25) * 1440;
              return <line key={`r${i}`} x1={720} y1={0} x2={x} y2={360} stroke="currentColor" strokeWidth="0.4" />;
            })}
          </svg>

          {/* Circuito hexagonal con trazas y nodos — esquina superior derecha */}
          <svg
            className="text-accent absolute -top-10 -right-10 opacity-[0.09]"
            width="500"
            height="500"
            viewBox="0 0 500 500"
          >
            <polygon points="250,18 422,113 422,303 250,398 78,303 78,113" stroke="currentColor" strokeWidth="1" fill="none" />
            <polygon points="250,54 390,134 390,278 250,358 110,278 110,134" stroke="currentColor" strokeWidth="0.5" fill="none" opacity="0.4" />
            <polygon points="250,90 358,155 358,253 250,318 142,253 142,155" stroke="#00d4ff" strokeWidth="0.4" fill="none" opacity="0.3" />
            {/* Trazas */}
            <line x1="250" y1="398" x2="250" y2="460" stroke="currentColor" strokeWidth="0.8" />
            <line x1="250" y1="460" x2="168" y2="460" stroke="currentColor" strokeWidth="0.8" />
            <line x1="422" y1="208" x2="474" y2="208" stroke="currentColor" strokeWidth="0.8" />
            <line x1="474" y1="208" x2="474" y2="148" stroke="currentColor" strokeWidth="0.8" />
            <line x1="78"  y1="208" x2="26"  y2="208" stroke="#00d4ff" strokeWidth="0.8" />
            <line x1="26"  y1="208" x2="26"  y2="268" stroke="#00d4ff" strokeWidth="0.8" />
            <line x1="336" y1="65"  x2="380" y2="28"  stroke="currentColor" strokeWidth="0.6" />
            <line x1="164" y1="65"  x2="120" y2="28"  stroke="#00d4ff" strokeWidth="0.6" />
            {/* Nodos pulsantes */}
            <circle cx="168" cy="460" r="4" fill="none" stroke="currentColor" strokeWidth="1"
              style={{ animation: "node-pulse 3s ease-in-out infinite" }} />
            <circle cx="474" cy="148" r="4" fill="none" stroke="#00d4ff" strokeWidth="1"
              style={{ animation: "node-pulse 4s ease-in-out infinite 1.2s" }} />
            <circle cx="26"  cy="268" r="4" fill="none" stroke="#00d4ff" strokeWidth="1"
              style={{ animation: "node-pulse 3.5s ease-in-out infinite 2s" }} />
            <circle cx="380" cy="28"  r="3" fill="currentColor" stroke="none" opacity="0.5"
              style={{ animation: "node-pulse 5s ease-in-out infinite 0.5s" }} />
            <circle cx="120" cy="28"  r="3" fill="#00d4ff" stroke="none" opacity="0.4"
              style={{ animation: "node-pulse 4.5s ease-in-out infinite 1.8s" }} />
            <circle cx="250" cy="18"  r="2.5" fill="currentColor" stroke="none" opacity="0.7"
              style={{ animation: "node-pulse 6s ease-in-out infinite" }} />
          </svg>

          {/* Líneas topográficas — esquina inferior izquierda */}
          <svg
            className="text-accent absolute -bottom-24 -left-20 opacity-[0.07]"
            width="400"
            height="400"
            viewBox="0 0 400 400"
          >
            <ellipse cx="200" cy="200" rx="180" ry="152" stroke="#00d4ff" strokeWidth="0.5" fill="none" />
            <ellipse cx="200" cy="200" rx="148" ry="124" stroke="#00d4ff" strokeWidth="0.5" fill="none" />
            <ellipse cx="200" cy="200" rx="116" ry="97"  stroke="#00d4ff" strokeWidth="0.5" fill="none" />
            <ellipse cx="200" cy="200" rx="84"  ry="70"  stroke="currentColor" strokeWidth="0.6" fill="none" />
            <ellipse cx="200" cy="200" rx="54"  ry="44"  stroke="currentColor" strokeWidth="0.7" fill="none" />
            <ellipse cx="200" cy="200" rx="26"  ry="21"  stroke="currentColor" strokeWidth="0.8" fill="none" opacity="0.9" />
            <circle  cx="200" cy="200" r="4"              fill="none"      stroke="currentColor" strokeWidth="0.8" opacity="0.7" />
          </svg>

          {/* Radar con crosshair — centro derecho */}
          <svg
            className="text-accent absolute top-1/3 -right-24 opacity-[0.055]"
            width="280"
            height="280"
            viewBox="0 0 280 280"
          >
            {[52, 88, 124].map((r, i) => (
              <circle key={r} cx="140" cy="140" r={r} stroke="#00d4ff" strokeWidth="0.8" fill="none"
                style={{ animation: `node-pulse ${3 + i * 1.5}s ease-in-out infinite ${i * 0.9}s` }}
              />
            ))}
            <circle cx="140" cy="140" r="3" fill="#00d4ff" opacity="0.6" />
            <line x1="140" y1="8"   x2="140" y2="42"  stroke="#00d4ff" strokeWidth="0.5" opacity="0.6" />
            <line x1="140" y1="238" x2="140" y2="272" stroke="#00d4ff" strokeWidth="0.5" opacity="0.6" />
            <line x1="8"   y1="140" x2="42"  y2="140" stroke="#00d4ff" strokeWidth="0.5" opacity="0.6" />
            <line x1="238" y1="140" x2="272" y2="140" stroke="#00d4ff" strokeWidth="0.5" opacity="0.6" />
          </svg>

        </div>
      </body>
    </html>
  );
}
