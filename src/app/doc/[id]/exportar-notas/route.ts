import { hasSession } from "@/lib/session";
import { NextResponse } from "next/server";
import { getDb } from "@/db/client";
import { getDocument } from "@/lib/documents";
import { notesForDocument } from "@/lib/annotations";
import { formatCivilDate, formatInstant } from "@/lib/format";
import { anchorFor } from "@/lib/search";

export const dynamic = "force-dynamic";

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  // el filtro general ya lo exige; se vuelve a comprobar por si el filtro cambia
  if (!(await hasSession())) return new NextResponse("Necesitás entrar con la contraseña.", { status: 401 });
  const { id } = await params;
  const db = getDb();
  const data = getDocument(db, id);
  if (!data)
    return new NextResponse("Documento no encontrado.", { status: 404, headers: { "Content-Type": "text/plain; charset=utf-8" } });

  const { doc, sections } = data;
  const sectionMap = new Map(sections.map((s) => [s.id, s]));
  const allNotes = notesForDocument(db, id);

  if (allNotes.length === 0)
    return new NextResponse("No hay notas para esta norma.", { status: 200, headers: { "Content-Type": "text/plain; charset=utf-8" } });

  const lines: string[] = [];
  lines.push(`# Notas — ${doc.title}`);
  if (doc.number) lines.push(`Número: ${doc.number}${doc.year ? ` (${doc.year})` : ""}`);
  if (doc.promulgatedAt) lines.push(`Promulgación: ${formatCivilDate(doc.promulgatedAt)}`);
  lines.push(`Exportado: ${formatInstant(new Date())}`);
  lines.push("");

  const docNotes = allNotes.filter((n) => !n.sectionId);
  if (docNotes.length > 0) {
    lines.push("## Sobre la norma");
    lines.push("");
    for (const n of docNotes) {
      lines.push(`[${n.kind}] ${n.body}`);
      lines.push("");
    }
  }

  const bySection = new Map<string, typeof allNotes>();
  for (const n of allNotes) {
    if (!n.sectionId) continue;
    bySection.set(n.sectionId, [...(bySection.get(n.sectionId) ?? []), n]);
  }

  for (const [sid, notes] of bySection) {
    const s = sectionMap.get(sid);
    const label = s
      ? s.level === "articulo"
        ? `Artículo ${s.number ?? ""}`.trim()
        : `Disposición ${s.number ?? ""}`.trim()
      : sid;
    const anchor = s ? anchorFor(s.key) : "";
    lines.push(`## ${label}${s?.heading ? ` — ${s.heading}` : ""}`);
    if (anchor) lines.push(`anchor: #${anchor}`);
    lines.push("");
    for (const n of notes) {
      lines.push(`[${n.kind}] ${n.body}`);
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
  const filename = `notas_${slug || doc.id}.md`;

  return new NextResponse(text, {
    headers: {
      "Content-Type": "text/markdown; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
    },
  });
}
