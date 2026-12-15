/**
 * Logo oficial CADEF — versión full (home) y compact (nav).
 * Los colores del SVG original son para fondo claro (#1E3A8A, #B45309).
 * En modo dark se usa azul claro (#93c5fd) y ámbar (#f59e0b).
 */

interface LogoProps {
  variant?: "full" | "compact";
  className?: string;
}

export function CadefLogo({ variant = "full", className = "" }: LogoProps) {
  if (variant === "compact") {
    // Solo la marca § en ámbar — para el nav
    return (
      <svg
        viewBox="0 0 76 76"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className={className}
        aria-hidden="true"
      >
        <g transform="translate(0, 0)" strokeLinecap="round" strokeLinejoin="round">
          {/* Corchete exterior ámbar */}
          <path d="M10 20 V11 H19" stroke="#f59e0b" strokeWidth="3" />
          <path d="M45 11 H54 V20" stroke="#f59e0b" strokeWidth="3" />
          <path d="M10 44 V53 H19" stroke="#f59e0b" strokeWidth="3" />
          <path d="M45 53 H54 V44" stroke="#f59e0b" strokeWidth="3" />
          {/* Símbolo § azul claro */}
          <path d="M38.5 18.5 C38.5 14.8 35.2 13 31.8 13 C27.8 13 25 15.4 25 18.8 C25 22.4 28.5 24 33 25.6 C37.2 27.1 39.5 28.8 39.5 32.2 C39.5 35.8 36.2 38.2 31.8 38.2 C27.2 38.2 24.5 35.6 24.5 32" stroke="#93c5fd" strokeWidth="3" />
          <path d="M39.5 32 C39.5 28.4 36.8 25.8 32.2 25.8 C27.8 25.8 24.5 28.2 24.5 31.8 C24.5 35.2 26.8 36.9 31 38.4 C35.5 40 39 41.6 39 45.2 C39 48.6 36.2 51 32.2 51 C28.8 51 25.5 49.2 25.5 45.5" stroke="#93c5fd" strokeWidth="3" />
          <circle cx="48" cy="17" r="2.2" fill="#f59e0b" />
        </g>
      </svg>
    );
  }

  // Versión full — para la home
  return (
    <svg
      viewBox="0 0 358 116"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      role="img"
      aria-label="CADEF — Sentencias y Normas"
    >
      <g transform="translate(24, 20) scale(1.1875)" strokeLinecap="round" strokeLinejoin="round">
        {/* Corchete exterior ámbar */}
        <path d="M10 20 V11 H19" stroke="#f59e0b" strokeWidth="3" />
        <path d="M45 11 H54 V20" stroke="#f59e0b" strokeWidth="3" />
        <path d="M10 44 V53 H19" stroke="#f59e0b" strokeWidth="3" />
        <path d="M45 53 H54 V44" stroke="#f59e0b" strokeWidth="3" />
        {/* Símbolo § azul claro */}
        <path d="M38.5 18.5 C38.5 14.8 35.2 13 31.8 13 C27.8 13 25 15.4 25 18.8 C25 22.4 28.5 24 33 25.6 C37.2 27.1 39.5 28.8 39.5 32.2 C39.5 35.8 36.2 38.2 31.8 38.2 C27.2 38.2 24.5 35.6 24.5 32" stroke="#93c5fd" strokeWidth="3" />
        <path d="M39.5 32 C39.5 28.4 36.8 25.8 32.2 25.8 C27.8 25.8 24.5 28.2 24.5 31.8 C24.5 35.2 26.8 36.9 31 38.4 C35.5 40 39 41.6 39 45.2 C39 48.6 36.2 51 32.2 51 C28.8 51 25.5 49.2 25.5 45.5" stroke="#93c5fd" strokeWidth="3" />
        <circle cx="48" cy="17" r="2.2" fill="#f59e0b" />
      </g>
      {/* Separador */}
      <line x1="108" y1="30" x2="108" y2="86" stroke="#93c5fd" strokeOpacity="0.3" strokeWidth="1.2" />
      {/* CADEF */}
      <text
        x="126"
        y="60"
        fill="#e2e8f0"
        style={{ fontFamily: '"Cormorant Garamond", Georgia, serif', fontSize: "35px", fontWeight: 700, letterSpacing: "-0.01em" }}
      >
        CADEF
      </text>
      {/* Subtítulo */}
      <text
        x="127"
        y="83"
        fill="#f59e0b"
        style={{ fontFamily: '"Plus Jakarta Sans", system-ui, sans-serif', fontSize: "11.5px", fontWeight: 600, letterSpacing: "0.14em" }}
      >
        SENTENCIAS Y NORMAS
      </text>
    </svg>
  );
}
