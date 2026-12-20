import { hasSession } from "@/lib/session";
import { getDb } from "@/db/client";
import { documents, judgments } from "@/db/schema";
import { desc, eq, and, sql, type SQL } from "drizzle-orm";
import { judgmentQuerySql } from "@/lib/judgments";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  if (!(await hasSession())) return new Response("Necesitás entrar con la contraseña.", { status: 401 });
  const { searchParams } = new URL(req.url);
  const q = searchParams.get("q")?.trim() ?? "";
  const court = searchParams.get("court")?.trim() ?? "";
  const asked = parseInt(searchParams.get("limit") ?? "20", 10);
  // entre 1 y 100: un número inválido o negativo (en SQLite, LIMIT -1 es «sin límite») vuelve al valor por defecto
  const limit = Number.isFinite(asked) && asked > 0 ? Math.min(asked, 100) : 20;

  const db = getDb();

  // misma lógica que la página Sentencias: número, IUE, sede (larga o abreviada), redactor, materia o texto
  const filters: SQL[] = [];
  const text = [q, court].filter(Boolean).join(" ");
  if (text) {
    const parts = judgmentQuerySql(text);
    filters.push(...(parts.length ? parts : [sql`0`]));
  }

  const rows = db
    .select({
      documentId: documents.id,
      title: documents.title,
      court: judgments.court,
      judgmentNumber: judgments.judgmentNumber,
      decidedAt: judgments.decidedAt,
      matter: judgments.matter,
      iue: judgments.iue,
      cpp: judgments.cpp,
    })
    .from(judgments)
    .innerJoin(documents, eq(judgments.documentId, documents.id))
    .where(filters.length ? and(...filters) : undefined)
    .orderBy(desc(judgments.decidedAt))
    .limit(limit)
    .all();

  return Response.json({ results: rows, count: rows.length });
}
