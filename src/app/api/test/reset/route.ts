import { getDb } from "@/db/client";
import { e2eEnabled, resetForTests } from "@/lib/testing";

export const dynamic = "force-dynamic";

export function POST() {
  if (!e2eEnabled()) return new Response("Not found", { status: 404 });
  resetForTests(getDb());
  return Response.json({ ok: true });
}
