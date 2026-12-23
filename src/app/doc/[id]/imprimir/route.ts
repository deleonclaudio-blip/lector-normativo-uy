import { hasSession } from "@/lib/session";
import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { getDb } from "@/db/client";
import { getDocument } from "@/lib/documents";
import { vigencia } from "@/lib/vigencia";
import { formatCivilDate } from "@/lib/format";
import { impoSourceNote } from "@/lib/impoLicense";

export const dynamic = "force-dynamic";

function esc(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

function para(text: string): string {
  return text
    .split("\n\n")
    .map((p) => `<p>${esc(p.replace(/\n/g, " "))}</p>`)
    .join("\n");
}

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  // el filtro general ya lo exige; se vuelve a comprobar por si el filtro cambia
  if (!(await hasSession())) return new NextResponse("Necesitás entrar con la contraseña.", { status: 401 });
  const { id } = await params;
  const data = getDocument(getDb(), id);
  if (!data) return new NextResponse("Documento no encontrado", { status: 404 });
  const { doc, sections } = data;

  const today = new Date().toLocaleDateString("es-UY", { day: "2-digit", month: "2-digit", year: "numeric" });
  const docTitle = esc(doc.title);

  const artLines: string[] = [];
  for (const s of sections) {
    if (s.sourceState === "missing_in_source") continue;
    if (s.level === "articulo" || s.level === "disposicion") {
      const label = s.level === "articulo"
        ? (s.number ? `Artículo ${s.number}` : (s.heading ?? "Artículo"))
        : s.number ? `Disposición ${s.number}` : "Texto";
      const vig = s.level === "articulo" ? vigencia(s.text, s.sourceNotes, s.sourceNoteLinks) : null;
      const badge = vig && vig.status !== "vigente"
        ? `<span class="badge-${vig.status}">${vig.status === "derogado" ? "Derogado" : "Vigencia parcial"}</span>`
        : "";
      artLines.push(`<article>`);
      artLines.push(`  <h3>${esc(label)}${badge}${s.heading && label !== s.heading ? ` <span class="heading">${esc(s.heading)}</span>` : ""}</h3>`);
      if (s.text) artLines.push(`  <div class="text">${para(s.text)}</div>`);
      artLines.push(`</article>`);
    } else {
      const level = s.level;
      const tag = ["parte", "libro"].includes(level) ? "h2" : ["titulo"].includes(level) ? "h3" : "h4";
      const label = s.number ? `${level.toUpperCase()} ${s.number}` : level.toUpperCase();
      const heading = s.heading ? ` — ${esc(s.heading)}` : "";
      artLines.push(`<${tag} class="struct">${label}${heading}</${tag}>`);
    }
  }

  const metaLine = [
    doc.number ? `Nº ${doc.number}${doc.year ? `/${doc.year}` : ""}` : "",
    doc.promulgatedAt ? `Promulgada: ${formatCivilDate(doc.promulgatedAt)}` : "",
    doc.publishedAt ? `Publicada: ${formatCivilDate(doc.publishedAt)}` : "",
  ].filter(Boolean).join("  ·  ");

  const html = `<!DOCTYPE html>
<html lang="es-UY">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${docTitle}</title>
<style>
*, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }
body { font-family: Georgia, "Times New Roman", serif; font-size: 11pt; line-height: 1.6; color: #111; background: #fff; padding: 1.5cm 2cm; max-width: 21cm; margin: 0 auto; }
h1 { font-size: 16pt; font-weight: bold; margin-bottom: 0.4em; }
.meta { font-size: 9pt; color: #555; font-family: Arial, sans-serif; margin-bottom: 0.6em; }
.source { font-size: 8pt; color: #777; font-family: Arial, sans-serif; border-top: 1px solid #ccc; padding-top: 0.4em; margin-bottom: 1.2em; }
.print-btn { position: fixed; top: 1rem; right: 1rem; padding: 0.5rem 1rem; background: #000; color: #fff; border: none; cursor: pointer; font-family: monospace; font-size: 11pt; border-radius: 3px; }
@media print { .print-btn { display: none; } }
h2.struct { font-size: 12pt; font-weight: bold; text-transform: uppercase; letter-spacing: 0.08em; margin-top: 2em; margin-bottom: 0.5em; border-top: 1px solid #ccc; padding-top: 0.5em; }
h3.struct { font-size: 11pt; font-weight: bold; text-transform: uppercase; letter-spacing: 0.06em; margin-top: 1.5em; margin-bottom: 0.4em; }
h4.struct { font-size: 10pt; font-weight: bold; text-transform: uppercase; letter-spacing: 0.04em; margin-top: 1.2em; margin-bottom: 0.3em; color: #444; }
article { margin-top: 1em; padding-top: 0.8em; border-top: 1px solid #eee; break-inside: avoid; }
article h3 { font-family: Arial, sans-serif; font-size: 9pt; font-weight: bold; text-transform: uppercase; letter-spacing: 0.06em; color: #333; margin-bottom: 0.3em; }
.heading { font-style: italic; font-weight: normal; font-size: 10pt; text-transform: none; color: #444; }
.text p { margin-top: 0.4em; text-align: justify; }
.badge-derogado { margin-left: 0.4em; font-size: 7.5pt; font-weight: bold; color: #a00; border: 1px solid #a00; padding: 1px 4px; border-radius: 2px; vertical-align: middle; }
.badge-parcial { margin-left: 0.4em; font-size: 7.5pt; font-weight: bold; color: #a05000; border: 1px solid #a05000; padding: 1px 4px; border-radius: 2px; vertical-align: middle; }
</style>
</head>
<body>
<button class="print-btn" onclick="window.print()">Imprimir / guardar PDF</button>
<header>
  <h1>${docTitle}</h1>
  ${metaLine ? `<p class="meta">${esc(metaLine)}</p>` : ""}
  <p class="source">Texto no oficial · Impreso el ${today}</p>
  ${doc.source === "impo" ? `<p class="source">${esc(impoSourceNote(doc.sourceUrl))}</p>` : ""}
</header>
<main>
${artLines.join("\n")}
</main>
</body>
</html>`;

  return new NextResponse(html, {
    headers: { "Content-Type": "text/html; charset=utf-8" },
  });
}
