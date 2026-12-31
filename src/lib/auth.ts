// Acceso con una sola contraseña (app personal). Sin usuarios ni base: la sesión es una cookie firmada.
//
// Secretos en el servidor (fly secrets set):
//   APP_PASSWORD  la contraseña (8 caracteres o más)
//   AUTH_SECRET   texto al azar de 32 caracteres o más, para firmar la cookie
// Cambiar cualquiera de los dos cierra todas las sesiones abiertas.
//
// Sin esos secretos: en producción la app queda cerrada (nunca abierta por olvido);
// en desarrollo y en las pruebas de punta a punta queda abierta.
import { createHash, createHmac, timingSafeEqual } from "node:crypto";

export const SESSION_COOKIE = "cadef_sesion";
export const SESSION_DAYS = 30;

export type AuthMode = "on" | "off" | "misconfigured";

export function authMode(env: NodeJS.ProcessEnv = process.env): AuthMode {
  const password = env.APP_PASSWORD ?? "";
  const secret = env.AUTH_SECRET ?? "";
  if (password.length >= 8 && secret.length >= 32) return "on";
  if (password || secret) return "misconfigured"; // a medias: mejor cerrado que abierto
  return env.NODE_ENV === "production" && env.E2E !== "1" ? "misconfigured" : "off";
}

const sha256 = (s: string) => createHash("sha256").update(s, "utf8").digest();

// la clave depende también de la contraseña: cambiarla invalida las cookies viejas
function key(env: NodeJS.ProcessEnv) {
  return Buffer.concat([Buffer.from(env.AUTH_SECRET ?? "", "utf8"), sha256(env.APP_PASSWORD ?? "")]);
}

const sign = (payload: string, env: NodeJS.ProcessEnv) => createHmac("sha256", key(env)).update(`cadef:${payload}`).digest("base64url");

function sameBytes(a: Buffer, b: Buffer) {
  return a.length === b.length && timingSafeEqual(a, b);
}

export function checkPassword(input: string, env: NodeJS.ProcessEnv = process.env): boolean {
  if (authMode(env) !== "on" || typeof input !== "string") return false;
  // se comparan los resúmenes: mismo largo siempre y sin pistas por tiempo
  return sameBytes(sha256(input), sha256(env.APP_PASSWORD!));
}

/** Valor de la cookie: vencimiento (ms) y firma. */
export function createSessionToken(now = Date.now(), env: NodeJS.ProcessEnv = process.env): string {
  const exp = String(now + SESSION_DAYS * 86_400_000);
  return `${exp}.${sign(exp, env)}`;
}

export function verifySessionToken(token: string | undefined, now = Date.now(), env: NodeJS.ProcessEnv = process.env): boolean {
  if (!token || authMode(env) !== "on") return false;
  const [exp, mac, extra] = token.split(".");
  if (extra !== undefined || !/^\d{13,}$/.test(exp ?? "") || !mac) return false;
  if (Number(exp) <= now) return false;
  return sameBytes(Buffer.from(mac, "utf8"), Buffer.from(sign(exp, env), "utf8"));
}

/** ¿Puede pasar esta petición? Sirve igual para el filtro general, las acciones y las rutas de datos. */
export function isAllowed(token: string | undefined, env: NodeJS.ProcessEnv = process.env): boolean {
  const mode = authMode(env);
  return mode === "off" || (mode === "on" && verifySessionToken(token, Date.now(), env));
}

/** Destino seguro después de entrar: solo rutas propias. */
export function safeNext(next: unknown): string {
  if (typeof next !== "string" || !next.startsWith("/") || next.startsWith("/login")) return "/";
  // los navegadores ignoran tabulaciones y saltos de línea en una dirección: "/\t/otro.sitio" sería "//otro.sitio"
  if (/[\u0000-\u001f\u007f\\]/.test(next)) return "/";
  try {
    const base = "https://cadef.invalid";
    const u = new URL(next, base);
    const path = u.pathname + u.search + u.hash;
    // al normalizar, "/.//otro.sitio" queda "//otro.sitio": el navegador lo toma como otro sitio
    return u.origin === base && !/^\/[/\\]/.test(path) ? path : "/";
  } catch {
    return "/";
  }
}
