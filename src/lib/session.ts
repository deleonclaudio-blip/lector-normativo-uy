// Comprobación de sesión dentro de las acciones y rutas de datos: no depender solo del filtro general (proxy.ts).
import { cookies } from "next/headers";
import { SESSION_COOKIE, isAllowed } from "@/lib/auth";

export async function hasSession(): Promise<boolean> {
  return isAllowed((await cookies()).get(SESSION_COOKIE)?.value);
}

export async function requireSession(): Promise<void> {
  if (!(await hasSession())) throw new Error("Necesitás entrar con la contraseña.");
}
