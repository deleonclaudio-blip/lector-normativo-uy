// Contador en memoria: alcanza porque la app corre en una sola máquina (la base vive en un volumen de Fly).

export function createLimiter({ limit, windowMs }: { limit: number; windowMs: number }) {
  const hits = new Map<string, number[]>();

  const recent = (key: string, now: number) => (hits.get(key) ?? []).filter((t) => t > now - windowMs);

  return {
    /** Milisegundos que faltan para que haya lugar; 0 si lo hay ya. */
    wait(key: string, now = Date.now()) {
      const list = recent(key, now);
      return list.length < limit ? 0 : list[list.length - limit] + windowMs - now;
    },
    record(key: string, now = Date.now()) {
      if (hits.size > 5000) for (const k of hits.keys()) if (!recent(k, now).length) hits.delete(k);
      // alcanza con los últimos `limit`: la lista no crece aunque sigan llegando
      hits.set(key, [...recent(key, now), now].slice(-limit));
    },
    reset() {
      hits.clear();
    },
  };
}

const WINDOW = 10 * 60_000;
const perClient = createLimiter({ limit: 20, windowMs: WINDOW });
const overall = createLimiter({ limit: 60, windowMs: WINDOW });

/** Reserva un turno de importación. Devuelve el mensaje para el usuario si no hay lugar. */
export function takeImportSlot(client: string, now = Date.now()): string | null {
  const wait = Math.max(perClient.wait(client, now), overall.wait("*", now));
  if (wait > 0) {
    const min = Math.ceil(wait / 60_000);
    return `Demasiadas importaciones seguidas. Probá de nuevo en ${min} ${min === 1 ? "minuto" : "minutos"}.`;
  }
  perClient.record(client, now);
  overall.record("*", now);
  return null;
}

export function resetImportLimits() {
  perClient.reset();
  overall.reset();
}

// Entrada con contraseña: se cuentan solo los intentos fallidos.
// - Por dirección: 10 en 15 minutos y esa dirección espera.
// - Entre todas: pasadas 50, la respuesta a cada contraseña equivocada se demora. Nunca se bloquea ni se demora a quien
//   pone la correcta: si no, cualquiera podría dejar afuera al dueño fallando desde muchas direcciones.
const LOGIN_WINDOW = 15 * 60_000;
const loginPerClient = createLimiter({ limit: 10, windowMs: LOGIN_WINDOW });
const loginOverall = createLimiter({ limit: 50, windowMs: LOGIN_WINDOW });

/** En IPv6 cada conexión dispone de una red /64 entera: se cuenta por red, o cambiar de dirección evitaría el límite. */
export function clientKey(ip: string): string {
  const s = ip.trim().toLowerCase();
  if (!s.includes(":") || s.includes(".")) return s; // IPv4 (también escrita como ::ffff:1.2.3.4)
  const [head, tail] = s.split("::");
  const a = head ? head.split(":") : [];
  const b = tail ? tail.split(":") : [];
  const full = tail === undefined ? a : [...a, ...Array(Math.max(0, 8 - a.length - b.length)).fill("0"), ...b];
  return `${full.slice(0, 4).map((g) => g.replace(/^0+(?=.)/, "")).join(":")}::/64`;
}

/** Mensaje si esa dirección tiene que esperar antes de otro intento; null si puede probar. */
export function loginBlocked(client: string, now = Date.now()): string | null {
  const wait = loginPerClient.wait(clientKey(client), now);
  if (!wait) return null;
  const min = Math.ceil(wait / 60_000);
  return `Demasiados intentos fallidos. Probá de nuevo en ${min} ${min === 1 ? "minuto" : "minutos"}.`;
}

export function recordLoginFailure(client: string, now = Date.now()) {
  loginPerClient.record(clientKey(client), now);
  loginOverall.record("*", now);
}

export const LOGIN_DELAY_MS = 3000;
export const MAX_LOGIN_DELAYS = 20;
let delaying = 0;

/**
 * Demora la respuesta a un intento fallido si se pasó el límite general. Devuelve si demoró.
 * Con MAX_LOGIN_DELAYS respuestas ya en espera no agrega otra: contesta enseguida, para no juntar conexiones abiertas.
 */
export async function delayLoginFailure(now = Date.now()): Promise<boolean> {
  if (!loginOverall.wait("*", now) || delaying >= MAX_LOGIN_DELAYS) return false;
  delaying++;
  try {
    await new Promise((r) => setTimeout(r, LOGIN_DELAY_MS));
  } finally {
    delaying--;
  }
  return true;
}

export function resetLoginLimits() {
  loginPerClient.reset();
  loginOverall.reset();
}
