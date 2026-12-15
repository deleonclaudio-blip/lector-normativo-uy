import { NextResponse } from "next/server";
import { getDb } from "@/db/client";
import { getDocument } from "@/lib/documents";
import { formatCivilDate } from "@/lib/format";
import { LEVEL_LABEL } from "@/lib/labels";

export const dynamic = "force-dynamic";

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const data = getDocument(getDb(), id);
  if (!data)
    return new NextResponse("Norma no encontrada.", { status: 404, headers: { "Content-Type": "text/plain; charset=utf-8" } });

  const { doc, sections } = data;
  const lines: string[] = [];

  lines.push(doc.title);
  lines.push("=".repeat(Math.min(doc.title.length, 72)));
  if (doc.number) lines.push(`Número: ${doc.number}${doc.year ? ` (${doc.year})` : ""}`);
  if (doc.promulgatedAt) lines.push(`Promulgación: ${formatCivilDate(doc.promulgatedAt)}`);
  if (doc.publishedAt) lines.push(`Publicación: ${formatCivilDate(doc.publishedAt)}`);
  if (doc.sourceUrl) lines.push(`Fuente: ${doc.sourceUrl}`);
  lines.push("Versión no oficial.");
  lines.push("");

  for (const s of sections) {
    if (s.sourceState === "missing_in_source" && s.level !== "articulo") continue;

    if (s.level === "articulo" || s.level === "disposicion") {
      const label =
        s.level === "articulo"
          ? `Artículo ${s.number ?? ""}`.trim()
          : `Disposición ${s.number ?? ""}`.trim();
      lines.push(label + (s.heading ? ` — ${s.heading}` : ""));
      if (s.text) {
        for (const p of s.text.split("\n\n")) {
          const t = p.trim();
          if (t) lines.push(t);
        }
      }
      lines.push("");
    } else {
      const levelLabel = LEVEL_LABEL[s.level] ?? s.level;
      const heading = `${levelLabel} ${s.number ?? ""}${s.heading ? ` — ${s.heading}` : ""}`.trim();
      lines.push(`\n--- ${heading} ---`);
      lines.push("");
    }
  }

  const text = lines.join("\n");
  const slug = (doc.shortTitle ?? doc.number ?? doc.id)
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^\w\s.-]/g, "")
    .replace(/\s+/g, "_")
    .slice(0, 60);
  const filename = `${slug || doc.id}.txt`;

  return new NextResponse(text, {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
    },
  });
}
