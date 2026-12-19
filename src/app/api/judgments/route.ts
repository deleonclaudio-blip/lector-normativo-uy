import { hasSession } from "@/lib/session";
import { getDb } from "@/db/client";
import { documents, judgments } from "@/db/schema";
import { desc, eq, like, or, and, SQL } from "drizzle-orm";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  if (!(await hasSession())) return new Response("Necesitás entrar con la contraseña.", { status: 401 });
  const { searchParams } = new URL(req.url);
  const q = searchParams.get("q")?.trim() ?? "";
  const court = searchParams.get("court")?.trim() ?? "";
  const limit = Math.min(parseInt(searchParams.get("limit") ?? "20", 10), 100);

  const db = getDb();

  const filters: SQL[] = [];
  if (court) filters.push(like(judgments.court, `%${court}%`));
  if (q) {
    filters.push(
      or(
        like(judgments.matter, `%${q}%`),
        like(judgments.iue, `%${q}%`),
        like(judgments.judgmentNumber, `%${q}%`),
        like(documents.title, `%${q}%`),
      )!
    );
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
