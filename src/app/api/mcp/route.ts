// Conector MCP para Claude: solo lectura, protegido con su propia clave (MCP_TOKEN), distinta de la contraseña.
import { getDb } from "@/db/client";
import { handleRpc, mcpToken, validKey } from "@/lib/mcp";
import { createLimiter } from "@/lib/rateLimit";

export const dynamic = "force-dynamic";

const MAX_BODY = 64 * 1024;
const limiter = createLimiter({ limit: 300, windowMs: 10 * 60_000 });
const failures = createLimiter({ limit: 20, windowMs: 10 * 60_000 });

const json = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", "cache-control": "no-store", ...headers } });
const rpcError = (status: number, code: number, message: string, headers: Record<string, string> = {}) =>
  json({ jsonrpc: "2.0", id: null, error: { code, message } }, status, headers);

export async function POST(req: Request) {
  const token = mcpToken();
  if (!token) return new Response("No encontrado", { status: 404 });

  // muchos intentos con una clave equivocada: se corta un rato
  if (failures.wait("*") > 0) return rpcError(429, -32000, "Demasiados intentos fallidos. Probá más tarde.", { "retry-after": "600" });
  if (!validKey(req.headers, token)) {
    failures.record("*");
    return rpcError(401, -32001, "Falta la clave del conector o no es correcta.", { "www-authenticate": 'Bearer realm="cadef"' });
  }
  if (limiter.wait("*") > 0) return rpcError(429, -32000, "Demasiados pedidos seguidos. Probá en unos minutos.", { "retry-after": "60" });
  limiter.record("*");

  const raw = await req.text();
  if (raw.length > MAX_BODY) return rpcError(413, -32600, "Pedido demasiado grande.");
  let msg: unknown;
  try {
    msg = JSON.parse(raw);
  } catch {
    return rpcError(400, -32700, "JSON inválido.");
  }
  const db = getDb();
  const batch = Array.isArray(msg) ? msg.slice(0, 20) : [msg];
  const replies = batch.map((m) => handleRpc(db, m as never)).filter((r) => r !== null);
  if (!replies.length) return new Response(null, { status: 202 });
  return json(Array.isArray(msg) ? replies : replies[0]);
}

const notAllowed = () => new Response("Solo POST", { status: 405, headers: { allow: "POST" } });
export const GET = notAllowed;
export const DELETE = notAllowed;
