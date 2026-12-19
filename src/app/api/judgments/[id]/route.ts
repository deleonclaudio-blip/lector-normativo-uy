import { hasSession } from "@/lib/session";
import { getDb } from "@/db/client";
import { documents, judgments, sections } from "@/db/schema";
import { eq, asc } from "drizzle-orm";

export const dynamic = "force-dynamic";

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!(await hasSession())) return new Response("Necesitás entrar con la contraseña.", { status: 401 });
  const { id } = await params;
  const db = getDb();

  const judgment = db
    .select({
      documentId: documents.id,
      title: documents.title,
      court: judgments.court,
      judgmentNumber: judgments.judgmentNumber,
      decidedAt: judgments.decidedAt,
      matter: judgments.matter,
      iue: judgments.iue,
      judges: judgments.judges,
      cpp: judgments.cpp,
    })
    .from(judgments)
    .innerJoin(documents, eq(judgments.documentId, documents.id))
    .where(eq(documents.id, id))
    .get();

  if (!judgment) return new Response("Not found", { status: 404 });

  const textSections = db
    .select({ text: sections.text })
    .from(sections)
    .where(eq(sections.documentId, id))
    .orderBy(asc(sections.id))
    .all();

  const fullText = textSections
    .map((s) => s.text ?? "")
    .filter(Boolean)
    .join("\n\n");

  return Response.json({ ...judgment, text: fullText });
}
