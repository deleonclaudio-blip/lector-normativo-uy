"use server";

import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { SESSION_COOKIE, SESSION_DAYS, authMode, checkPassword, createSessionToken, safeNext } from "@/lib/auth";
import { delayLoginFailure, loginBlocked, recordLoginFailure } from "@/lib/rateLimit";

export interface LoginState {
  error?: string;
}

export async function loginAction(_prev: LoginState, form: FormData): Promise<LoginState> {
  if (authMode() !== "on") return { error: "La contraseña no está configurada en el servidor." };
  const client = (await headers()).get("fly-client-ip") ?? "local";
  const blocked = loginBlocked(client);
  if (blocked) return { error: blocked };
  const password = form.get("password");
  if (typeof password !== "string" || !checkPassword(password)) {
    recordLoginFailure(client); // antes de la demora: los intentos simultáneos también cuentan
    await delayLoginFailure();
    return { error: "Contraseña incorrecta." };
  }
  (await cookies()).set(SESSION_COOKIE, createSessionToken(), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_DAYS * 86_400,
  });
  redirect(safeNext(form.get("next")));
}

export async function logoutAction(): Promise<void> {
  (await cookies()).delete(SESSION_COOKIE);
  redirect("/login");
}
