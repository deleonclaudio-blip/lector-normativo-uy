import { describe, expect, it } from "vitest";
import { authMode, checkPassword, createSessionToken, isAllowed, safeNext, verifySessionToken } from "@/lib/auth";
import { loginBlocked, recordLoginFailure, resetLoginLimits } from "@/lib/rateLimit";

const ON = { APP_PASSWORD: "una clave larga", AUTH_SECRET: "x".repeat(40), NODE_ENV: "production" } as NodeJS.ProcessEnv;

describe("acceso con contraseña", () => {
  it("modo: abierto solo en desarrollo o pruebas sin secretos; en producción sin secretos, cerrado", () => {
    expect(authMode(ON)).toBe("on");
    expect(authMode({ NODE_ENV: "development" } as NodeJS.ProcessEnv)).toBe("off");
    expect(authMode({ NODE_ENV: "production", E2E: "1" } as NodeJS.ProcessEnv)).toBe("off");
    expect(authMode({ NODE_ENV: "production" } as NodeJS.ProcessEnv)).toBe("misconfigured");
    // a medias o débil: cerrado, nunca abierto
    expect(authMode({ NODE_ENV: "development", APP_PASSWORD: "corta", AUTH_SECRET: "x".repeat(40) } as NodeJS.ProcessEnv)).toBe("misconfigured");
    expect(authMode({ NODE_ENV: "development", APP_PASSWORD: "una clave larga" } as NodeJS.ProcessEnv)).toBe("misconfigured");
    expect(isAllowed(undefined, { NODE_ENV: "production" } as NodeJS.ProcessEnv)).toBe(false);
  });

  it("contraseña: solo la exacta", () => {
    expect(checkPassword("una clave larga", ON)).toBe(true);
    expect(checkPassword("una clave larga ", ON)).toBe(false);
    expect(checkPassword("", ON)).toBe(false);
  });

  it("sesión: válida 30 días, no se puede falsificar ni sobrevive a un cambio de contraseña o secreto", () => {
    const now = 1_800_000_000_000;
    const t = createSessionToken(now, ON);
    expect(verifySessionToken(t, now + 1000, ON)).toBe(true);
    expect(verifySessionToken(t, now + 31 * 86_400_000, ON)).toBe(false);
    const [exp, mac] = t.split(".");
    expect(verifySessionToken(`${Number(exp) + 86_400_000}.${mac}`, now, ON)).toBe(false); // alargar el vencimiento rompe la firma
    expect(verifySessionToken(`${exp}.${mac}x`, now, ON)).toBe(false);
    expect(verifySessionToken(`${t}.extra`, now, ON)).toBe(false);
    expect(verifySessionToken("basura", now, ON)).toBe(false);
    expect(verifySessionToken(t, now, { ...ON, APP_PASSWORD: "otra clave larga" })).toBe(false);
    expect(verifySessionToken(t, now, { ...ON, AUTH_SECRET: "y".repeat(40) })).toBe(false);
  });

  it("después de entrar solo se va a rutas propias", () => {
    expect(safeNext("/doc/1#art-3")).toBe("/doc/1#art-3");
    for (const bad of ["https://otro.com", "//otro.com", "/\\otro.com", "/\t/otro.com", "/\n/otro.com", "/\r//otro.com", "/login", 3, undefined]) expect(safeNext(bad)).toBe("/");
  });

  it("una ruta que al normalizarse apunta a otro sitio vuelve al inicio", () => {
    for (const bad of ["/.//evil.example/x", "/x/..//evil.example", "/%2e//evil.example", "/./%2E//evil.example", "//evil.example", "/\\evil.example", "/.\\/evil.example", "https://evil.example", ""]) {
      expect(safeNext(bad), JSON.stringify(bad)).toBe("/");
    }
    // la barra codificada no separa el sitio: sigue siendo una ruta propia
    expect(new URL(safeNext("/%2F/evil.example"), "https://cadef.uy").origin).toBe("https://cadef.uy");
  });

  it("las rutas propias con parámetros siguen funcionando", () => {
    for (const ok of ["/", "/buscar?q=pena&vista=normas", "/buscar?q=art%C3%ADculo%202&desde=2030", "/doc/1?x=//a#art-3", "/buscar?q=https://otro.com", "/calcular/irpf-inmueble"]) {
      expect(safeNext(ok)).toBe(ok);
    }
  });

  it("10 intentos fallidos por cliente en 15 minutos; después hay que esperar", () => {
    resetLoginLimits();
    const now = 1_000_000;
    for (let i = 0; i < 10; i++) {
      expect(loginBlocked("ip", now)).toBeNull();
      recordLoginFailure("ip", now);
    }
    expect(loginBlocked("ip", now)).toMatch(/15 minutos/);
    expect(loginBlocked("otra", now)).toBeNull();
    expect(loginBlocked("ip", now + 15 * 60_000 + 1)).toBeNull();
    resetLoginLimits();
  });
});
