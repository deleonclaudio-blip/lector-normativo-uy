import type { NextConfig } from "next";

const CSP = [
  "default-src 'self'",
  // 'unsafe-inline' needed for the inline font-size script in layout.tsx
  "script-src 'self' 'unsafe-inline'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self'",
  "connect-src 'self'",
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
].join("; ");

const nextConfig: NextConfig = {
  output: "standalone",
  serverExternalPackages: ["better-sqlite3"],
  // subir el PDF de una sentencia (tope propio: 15 MB)
  // el filtro de acceso (proxy.ts) guarda el cuerpo de cada pedido: sin subir el tope, un PDF de más de 10 MB llegaría cortado
  experimental: { serverActions: { bodySizeLimit: "16mb" }, proxyClientMaxBodySize: "16mb" },
  // no anunciar con qué está hecha la app
  poweredByHeader: false,
  // el transcriptor estuvo dentro de las calculadoras
  async redirects() {
    return [{ source: "/calcular/transcriptor", destination: "/transcriptor", permanent: true }];
  },
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          { key: "X-Frame-Options", value: "DENY" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          // micrófono solo para el propio sitio: lo usa el transcriptor (reconocimiento de voz del navegador)
          { key: "Permissions-Policy", value: "camera=(), microphone=(self), geolocation=()" },
          { key: "Content-Security-Policy", value: CSP },
          // obliga al navegador a usar siempre https en este dominio durante un año
          { key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains" },
          // app personal: que ningún buscador la indexe (ni siquiera la pantalla de ingreso)
          { key: "X-Robots-Tag", value: "noindex, nofollow" },
        ],
      },
    ];
  },
};

export default nextConfig;
