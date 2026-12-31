import { globSync } from "node:fs";
import path from "node:path";
import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { openDb } from "@/db/client";
import { migrateDb } from "@/db/migrate";
import { createSessionToken } from "@/lib/auth";
import { proxy } from "@/proxy";

// Cada ruta de datos comprueba la sesión por su cuenta, aunque el filtro general (proxy.ts) no estuviera.
const { sesion, getDb } = vi.hoisted(() => ({ sesion: { token: undefined as string | undefined }, getDb: vi.fn() }));
vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => (sesion.token ? { value: sesion.token } : undefined) }) }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/db/client", async (original) => ({ ...(await original<typeof import("@/db/client")>()), getDb }));

const APP = path.resolve(import.meta.dirname, "../src/app");
// las de api/test solo existen con E2E=1 y una base aparte (e2eEnabled)
const RUTAS = globSync("**/route.ts", { cwd: APP }).map((r) => r.replaceAll("\\", "/")).filter((r) => !r.startsWith("api/test/")).sort();
const CONECTOR = "api/mcp/route.ts"; // no usa la sesión: tiene su propia clave

const pedir = async (ruta: string) => {
  const { GET } = await import(path.join(APP, ruta));
  return (await GET(new NextRequest("https://cadef.uy/x"), { params: Promise.resolve({ id: "no-existe" }) })) as Response;
};

beforeEach(() => {
  vi.stubEnv("APP_PASSWORD", "una clave larga");
  vi.stubEnv("AUTH_SECRET", "x".repeat(40));
  sesion.token = undefined;
  getDb.mockReset().mockImplementation(() => {
    const db = openDb(":memory:");
    migrateDb(db);
    return db;
  });
});
afterEach(() => vi.unstubAllEnvs());

describe("rutas de datos sin sesión", () => {
  it("encuentra las rutas", () => {
    expect(RUTAS).toContain("notas/exportar/route.ts");
    expect(RUTAS.length).toBeGreaterThanOrEqual(6);
  });
  it.each(RUTAS.filter((r) => r !== CONECTOR))("%s: 401 y no abre la base", async (ruta) => {
    for (const token of [undefined, "1.falsa"]) {
      sesion.token = token;
      expect((await pedir(ruta)).status).toBe(401);
    }
    expect(getDb).not.toHaveBeenCalled();
  });
  it("el conector: sin su clave no abre la base, ni siquiera con sesión; con ella lee la base de la app", async () => {
    vi.stubEnv("MCP_TOKEN", "t".repeat(40));
    sesion.token = createSessionToken();
    const { GET, POST } = await import(path.join(APP, CONECTOR));
    const pedido = (clave?: string) =>
      POST(new Request("https://cadef.uy/api/mcp", { method: "POST", headers: clave ? { authorization: `Bearer ${clave}` } : {}, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "buscar_sentencias", arguments: {} } }) }));
    expect((await GET()).status).toBe(405);
    expect((await pedido()).status).toBe(401);
    expect((await pedido("otra")).status).toBe(401);
    expect(getDb).not.toHaveBeenCalled();
    expect((await pedido("t".repeat(40))).status).toBe(200);
    expect(getDb).toHaveBeenCalledTimes(1);
  });
  it("exportar notas con sesión sigue funcionando", async () => {
    sesion.token = createSessionToken();
    const r = await pedir("notas/exportar/route.ts");
    expect(r.status).toBe(200);
    expect(await r.text()).toContain("# Mis notas");
  });
});

describe("días inhábiles sin sesión", () => {
  it("las acciones fallan sin abrir la base ni pedir nada al portal", async () => {
    const red = vi.fn();
    vi.stubGlobal("fetch", red);
    const a = await import("@/app/actions");
    const f = new FormData();
    for (const token of [undefined, "1.falsa"]) {
      sesion.token = token;
      await expect(a.revisarPortalAction({}, f)).rejects.toThrow(/contraseña/);
      await expect(a.marcarCambioVistoAction(f)).rejects.toThrow(/contraseña/);
      await expect(a.saveDeclaracionAction({ ok: false }, f)).rejects.toThrow(/contraseña/);
      await expect(a.setEstadoDeclaracionAction(f)).rejects.toThrow(/contraseña/);
    }
    expect(getDb).not.toHaveBeenCalled();
    expect(red).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
  });
  it.each(["/calcular/plazos", "/calcular/plazos/inhabiles"])("%s manda a la entrada", (ruta) => {
    const r = proxy(new NextRequest(`https://cadef.uy${ruta}`));
    expect(r.status).toBe(307);
    expect(new URL(r.headers.get("location")!).pathname).toBe("/login");
  });
});
