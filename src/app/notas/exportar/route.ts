import { getDb } from "@/db/client";
import { exportNotesMarkdown } from "@/lib/export";

export const dynamic = "force-dynamic";

export function GET(request: Request) {
  const withText = new URL(request.url).searchParams.get("texto") === "1";
  const md = exportNotesMarkdown(getDb(), { withText });
  const date = new Date().toISOString().slice(0, 10);
  return new Response(md, {
    headers: {
      "Content-Type": "text/markdown; charset=utf-8",
      "Content-Disposition": `attachment; filename="notas-${date}.md"`,
    },
  });
}
