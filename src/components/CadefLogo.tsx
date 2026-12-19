/**
 * Logo CADEF: hexágono doble con un § en degradé verde → celeste.
 * - full: hexágono + "CADEF" + "SENTENCIAS Y NORMAS" (inicio)
 * - compact: solo el hexágono (encabezado)
 * Los ids de degradé y filtro son distintos por variante, porque las dos
 * pueden estar en la misma página.
 */

interface LogoProps {
  variant?: "full" | "compact";
  className?: string;
}

const VERDE = "#00ff66";
const CELESTE = "#00d4ff";
const FUENTE = '"Outfit", "Plus Jakarta Sans", var(--font-inter), system-ui, sans-serif';

function Defs({ id }: { id: string }) {
  return (
    <defs>
      <linearGradient id={`${id}-grad`} x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stopColor={VERDE} />
        <stop offset="100%" stopColor={CELESTE} />
      </linearGradient>
      <filter id={`${id}-glow`} x="-40%" y="-40%" width="180%" height="180%">
        <feGaussianBlur stdDeviation="2.2" result="coloredBlur" />
        <feMerge>
          <feMergeNode in="coloredBlur" />
          <feMergeNode in="SourceGraphic" />
        </feMerge>
      </filter>
    </defs>
  );
}

/** Hexágono + § en un cuadro de 100×100. */
function Marca({ id }: { id: string }) {
  return (
    <>
      <polygon
        points="50,5 89,27.5 89,72.5 50,95 11,72.5 11,27.5"
        fill="none" stroke={VERDE} strokeWidth="3.4" strokeLinejoin="round"
      />
      <polygon
        points="50,13.5 81.5,31.8 81.5,68.2 50,86.5 18.5,68.2 18.5,31.8"
        fill="none" stroke={CELESTE} strokeWidth="1.8" strokeLinejoin="round" opacity="0.88"
      />
      <g
        transform="translate(50 50) scale(0.9) translate(-50 -50)"
        fill="none" stroke={`url(#${id}-grad)`} strokeWidth="5.2" strokeLinecap="round" strokeLinejoin="round"
      >
        <path d="M58.5 29.5 C58.5 23.2 53.7 19.5 47.4 19.5 C40.4 19.5 35.8 24 35.8 29.8 C35.8 38.2 44.5 41.2 50 43.8 C57.2 47.2 64.5 50.8 64.5 59.8 C64.5 67.2 58.6 72.2 50.2 72.2 C42.4 72.2 37.5 67.8 37.2 61.5" />
        <path d="M41.5 70.5 C41.5 76.8 46.3 80.5 52.6 80.5 C59.6 80.5 64.2 76 64.2 70.2 C64.2 61.8 55.5 58.8 50 56.2 C42.8 52.8 35.5 49.2 35.5 40.2 C35.5 32.8 41.4 27.8 49.8 27.8 C57.6 27.8 62.5 32.2 62.8 38.5" />
      </g>
    </>
  );
}

export function CadefLogo({ variant = "full", className = "" }: LogoProps) {
  if (variant === "compact") {
    const id = "cadef-compact";
    return (
      <svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg" className={className} aria-hidden="true">
        <Defs id={id} />
        <g filter={`url(#${id}-glow)`}>
          <Marca id={id} />
        </g>
      </svg>
    );
  }

  const id = "cadef-full";
  return (
    <svg
      viewBox="0 0 430 120"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      role="img"
      aria-label="CADEF — Sentencias y Normas"
    >
      <Defs id={id} />
      <g transform="translate(18 14) scale(0.92)" filter={`url(#${id}-glow)`}>
        <Marca id={id} />
      </g>
      <line x1="126" y1="28" x2="126" y2="92" stroke={VERDE} strokeOpacity="0.22" strokeWidth="1.2" />
      <text x="140" y="64" fill="#f2f7f4" fontFamily={FUENTE} fontSize="52" fontWeight="700" letterSpacing="6.5">
        CADEF
      </text>
      <text x="142" y="90" fill="#7dd3fc" fontFamily={FUENTE} fontSize="12.5" fontWeight="500" letterSpacing="4.6">
        SENTENCIAS Y NORMAS
      </text>
    </svg>
  );
}
