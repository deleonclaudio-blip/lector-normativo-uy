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
      hits.set(key, [...recent(key, now), now]);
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
const LOGIN_WINDOW = 15 * 60_000;
const loginPerClient = createLimiter({ limit: 10, windowMs: LOGIN_WINDOW });
const loginOverall = createLimiter({ limit: 50, windowMs: LOGIN_WINDOW });

/** Mensaje si hay que esperar antes de otro intento; null si se puede probar. */
export function loginBlocked(client: string, now = Date.now()): string | null {
  const wait = Math.max(loginPerClient.wait(client, now), loginOverall.wait("*", now));
  if (!wait) return null;
  const min = Math.ceil(wait / 60_000);
  return `Demasiados intentos fallidos. Probá de nuevo en ${min} ${min === 1 ? "minuto" : "minutos"}.`;
}

export function recordLoginFailure(client: string, now = Date.now()) {
  loginPerClient.record(client, now);
  loginOverall.record("*", now);
}

export function resetLoginLimits() {
  loginPerClient.reset();
  loginOverall.reset();
}
