import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { authMode, safeNext } from "@/lib/auth";
import { hasSession } from "@/lib/session";
import { LoginForm } from "./LoginForm";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Entrar" };

export default async function LoginPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const next = safeNext(sp.next);
  const mode = authMode();
  if (mode === "off" || (mode === "on" && (await hasSession()))) redirect(next);
  return (
    <div className="mx-auto max-w-sm space-y-6 pt-8">
      <div className="flex items-center gap-2 border-b border-line pb-4">
        <span className="font-mono text-xs opacity-40" style={{ color: "var(--color-accent)" }}>//</span>
        <h1 className="font-mono text-lg font-bold uppercase tracking-widest" style={{ color: "var(--color-accent)" }}>
          Entrar
        </h1>
      </div>
      {mode === "misconfigured" ? (
        <p role="alert" className="font-mono text-sm text-ink">
          Falta configurar la contraseña en el servidor.
        </p>
      ) : (
        <LoginForm next={next} />
      )}
    </div>
  );
}
