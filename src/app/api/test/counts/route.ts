import { getDb } from "@/db/client";
import { countsForTests, e2eEnabled } from "@/lib/testing";

export const dynamic = "force-dynamic";

export function GET() {
  if (!e2eEnabled()) return new Response("Not found", { status: 404 });
  return Response.json(countsForTests(getDb()));
}
