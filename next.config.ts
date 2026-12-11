import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  serverExternalPackages: ["better-sqlite3"],
  // subir el PDF de una sentencia (tope propio: 15 MB)
  experimental: { serverActions: { bodySizeLimit: "16mb" } },
};

export default nextConfig;
