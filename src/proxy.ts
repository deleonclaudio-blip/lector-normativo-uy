import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE, authMode, isAllowed } from "@/lib/auth";

// Filtro general: sin sesión no se ve ninguna página ni se ejecuta ninguna acción.
// Las acciones y las rutas de datos lo vuelven a comprobar por su cuenta (lib/session.ts).
export function proxy(req: NextRequest) {
  const { pathname, search } = req.nextUrl;
  if (pathname === "/login") return NextResponse.next();
  // TEMPORAL (pedido del dueño, dic. 2026): calculadoras abiertas para verificarlas en producción.
  // Sólo lectura (GET) y sólo /calcular: no usan la base ni datos personales. Quitar al terminar.
  if (req.method === "GET" && (pathname === "/calcular" || pathname.startsWith("/calcular/"))) return NextResponse.next();

  if (authMode() === "misconfigured") {
    return new NextResponse(
      "CADEF está cerrada: falta configurar la contraseña en el servidor (APP_PASSWORD de 8 caracteres o más y AUTH_SECRET de 32 o más).",
      { status: 503, headers: { "content-type": "text/plain; charset=utf-8" } },
    );
  }
  if (isAllowed(req.cookies.get(SESSION_COOKIE)?.value)) return NextResponse.next();

  // una página: a la pantalla de entrada, y de vuelta adonde iba
  if (req.method === "GET" && !pathname.startsWith("/api/")) {
    const url = req.nextUrl.clone();
    url.pathname = "/login";
    url.search = pathname === "/" ? "" : `?next=${encodeURIComponent(pathname + search)}`;
    return NextResponse.redirect(url);
  }
  return new NextResponse("Necesitás entrar con la contraseña.", { status: 401, headers: { "content-type": "text/plain; charset=utf-8" } });
}

export const config = {
  // todo menos los archivos estáticos del propio Next
  matcher: ["/((?!_next/static|_next/image|favicon.ico|icon.svg).*)"],
};
