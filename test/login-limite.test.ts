import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { clientKey, delayLoginFailure, LOGIN_DELAY_MS, loginBlocked, MAX_LOGIN_DELAYS, recordLoginFailure, resetLoginLimits } from "@/lib/rateLimit";

const pedido = vi.hoisted(() => ({ ip: "", cookies: [] as string[] }));
vi.mock("next/headers", () => ({
  headers: async () => new Headers({ "fly-client-ip": pedido.ip }),
  cookies: async () => ({ set: (name: string) => pedido.cookies.push(name) }),
}));
vi.mock("next/navigation", () => ({
  redirect: (to: string) => {
    throw new Error(`redirige a ${to}`);
  },
}));
import { loginAction } from "@/app/login/actions";

const CLAVE = "una clave larga";
const entrar = (ip: string, password: string) => {
  pedido.ip = ip;
  const form = new FormData();
  form.set("password", password);
  return loginAction({}, form);
};
const ataque = (n: number) => {
  for (let i = 0; i < n; i++) recordLoginFailure(`10.0.${i >> 8}.${i & 255}`);
};

beforeEach(() => {
  vi.useFakeTimers();
  resetLoginLimits();
  pedido.cookies = [];
  vi.stubEnv("APP_PASSWORD", CLAVE);
  vi.stubEnv("AUTH_SECRET", "x".repeat(40));
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  resetLoginLimits();
});

describe("ingreso con intentos fallidos de terceros", () => {
  it("con el límite general superado, la contraseña correcta entra enseguida", async () => {
    ataque(500);
    expect(loginBlocked("9.9.9.9")).toBeNull();
    // sin avanzar el reloj: si hubiera demora, esto no terminaría
    await expect(entrar("9.9.9.9", CLAVE)).rejects.toThrow("redirige a /");
    expect(pedido.cookies).toHaveLength(1);
  });

  it("por debajo del límite general, un error se contesta sin demora", async () => {
    ataque(10);
    expect(await entrar("9.9.9.9", "mala")).toEqual({ error: "Contraseña incorrecta." });
  });

  it("por encima, la respuesta al error se demora", async () => {
    ataque(50);
    let listo = false;
    const r = entrar("9.9.9.9", "mala").then((x) => ((listo = true), x));
    await vi.advanceTimersByTimeAsync(LOGIN_DELAY_MS - 1);
    expect(listo).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    expect(await r).toEqual({ error: "Contraseña incorrecta." });
  });

  it("las demoras simultáneas tienen tope, el sobrante se contesta enseguida y los lugares se liberan", async () => {
    ataque(50);
    const enEspera = Array.from({ length: MAX_LOGIN_DELAYS }, () => delayLoginFailure());
    expect(vi.getTimerCount()).toBe(MAX_LOGIN_DELAYS);
    expect(await delayLoginFailure()).toBe(false);
    await expect(entrar("9.9.9.9", CLAVE)).rejects.toThrow("redirige a /");
    await vi.advanceTimersByTimeAsync(LOGIN_DELAY_MS);
    expect(await Promise.all(enEspera)).toEqual(Array(MAX_LOGIN_DELAYS).fill(true));
    const otra = delayLoginFailure();
    expect(vi.getTimerCount()).toBe(1);
    await vi.advanceTimersByTimeAsync(LOGIN_DELAY_MS);
    expect(await otra).toBe(true);
  });

  it("el límite por dirección sigue: intentos simultáneos incluidos, y ni la correcta pasa desde ahí", async () => {
    const rs = await Promise.all(Array.from({ length: 15 }, () => entrar("6.6.6.6", "mala")));
    expect(rs.filter((r) => r.error === "Contraseña incorrecta.")).toHaveLength(10);
    expect((await entrar("6.6.6.6", CLAVE)).error).toMatch(/Demasiados intentos/);
    await expect(entrar("7.7.7.7", CLAVE)).rejects.toThrow("redirige a /");
  });

  it("IPv6: cuenta por red /64", () => {
    expect(clientKey("2001:db8:1:2:aaaa::1")).toBe(clientKey("2001:0DB8:1:2:3:4:5:6"));
    expect(clientKey("2001:db8:1:2::1")).not.toBe(clientKey("2001:db8:1:3::1"));
    expect(clientKey("2001:db8::1")).toBe("2001:db8:0:0::/64");
    expect(clientKey("1.2.3.4")).toBe("1.2.3.4");
    expect(clientKey("local")).toBe("local");
    for (let i = 0; i < 10; i++) recordLoginFailure(`2001:db8:1:2::${i}`);
    expect(loginBlocked("2001:db8:1:2:ffff::9")).toMatch(/Demasiados/);
  });
});
