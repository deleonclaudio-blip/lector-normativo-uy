import { getDb } from "@/db/client";
import { BackupBusy, backupDownload } from "@/lib/download";
import { hasSession } from "@/lib/session";

export const dynamic = "force-dynamic";

const text = (body: string, status: number) => new Response(body, { status, headers: { "content-type": "text/plain; charset=utf-8" } });

export async function GET() {
  if (!(await hasSession())) return text("Necesitás entrar con la contraseña.", 401);
  try {
    const { stream, name } = await backupDownload(getDb());
    return new Response(stream, {
      headers: {
        "content-type": "application/gzip",
        "content-disposition": `attachment; filename="${name}"`,
        "cache-control": "no-store",
      },
    });
  } catch (e) {
    return text(e instanceof Error ? e.message : "No se pudo armar el respaldo.", e instanceof BackupBusy ? 409 : 500);
  }
}
