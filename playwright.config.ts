import { defineConfig, devices } from "@playwright/test";

const PORT = 3105;

// Pruebas de punta a punta contra la app compilada, con una base aparte (.e2e/) que cada prueba reinicia.
export default defineConfig({
  testDir: "e2e",
  fullyParallel: false,
  workers: 1, // una sola base compartida: las pruebas van en fila
  retries: 0,
  reporter: [["list"]],
  use: {
    baseURL: `http://127.0.0.1:${PORT}`,
    locale: "es-UY",
    timezoneId: "America/Montevideo",
    // la página ya asentada, sin cuadros intermedios de las animaciones de entrada
    reducedMotion: "reduce",
    trace: "off",
  },
  projects: [
    { name: "escritorio", use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 } } },
  ],
  webServer: {
    command: `npx next build && npx next start -H 127.0.0.1 -p ${PORT}`,
    url: `http://127.0.0.1:${PORT}`,
    timeout: 240_000,
    reuseExistingServer: !process.env.CI,
    env: { E2E: "1", DB_PATH: ".e2e/lector.db", NODE_NO_WARNINGS: "1" },
  },
});
