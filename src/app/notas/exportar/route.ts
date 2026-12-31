import { hasSession } from "@/lib/session";
import { type NextRequest, NextResponse } from "next/server";
import { getDb } from "@/db/client";
import { listNotes, NOTE_KIND_LABEL } from "@/lib/annotations";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  // el filtro general ya lo exige; se vuelve a comprobar por si el filtro cambia
  if (!(await hasSession())) return new NextResponse("Necesitás entrar con la contraseña.", { status: 401 });
  const withText = req.nextUrl.searchParams.get("texto") === "1";
  const db = getDb();
  const notes = listNotes(db);

  const today = new Date().toLocaleDateString("es-UY", { day: "2-digit", month: "2-digit", year: "numeric" });
  const lines: string[] = [
    "# Mis notas",
    `_Exportado el ${today} · ${notes.length} ${notes.length === 1 ? "nota" : "notas"}${withText ? " · con texto del artículo" : ""}_`,
    "",
  ];

  for (const n of notes) {
    const docTitle = n.shortTitle ?? n.documentTitle;
    const artRef = n.sectionNumber ? ` · Art. ${n.sectionNumber}` : " · toda la norma";
    const heading = n.sectionHeading ? ` — ${n.sectionHeading}` : "";
    lines.push(`## ${docTitle}${artRef}${heading}`);
    lines.push(`**Tipo:** ${NOTE_KIND_LABEL[n.kind as keyof typeof NOTE_KIND_LABEL] ?? n.kind}  `);
    lines.push(`**Actualizado:** ${new Date(n.updatedAt).toLocaleDateString("es-UY")}`);
    lines.push("");
    if (withText && n.sectionTextPreview) {
      const preview = n.sectionTextPreview.trim().replace(/\n/g, " ");
      lines.push(`> ${preview}${preview.length >= 198 ? "…" : ""}`);
      lines.push("");
    }
    lines.push(n.body.trim());
    lines.push("");
    lines.push("---");
    lines.push("");
  }

  const content = lines.join("\n");
  return new NextResponse(content, {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Content-Disposition": `attachment; filename="notas-${today.replace(/\//g, "-")}.md"`,
    },
  });
}
