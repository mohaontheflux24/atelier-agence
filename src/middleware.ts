import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE, verifySession } from "@/lib/session";
import { SHOP_COOKIE, SHOP_COOKIE_MAX_AGE } from "@/lib/stock/session";

// Routes accessibles sans connexion : uniquement les pages destinées aux clients,
// qui n'exposent AUCUN outil interne (formulaire de collecte, aperçu privé, grille tarifaire).
const PUBLIC_PREFIXES = ["/login", "/f/", "/p/", "/s/", "/offres", "/api/public/", "/api/files/", "/api/track", "/3d/", "/_next/", "/favicon"];

export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;
  if (PUBLIC_PREFIXES.some((p) => pathname === p.replace(/\/$/, "") || pathname.startsWith(p))) {
    const res = NextResponse.next();
    // Outil de stock : chaque visite repousse l'expiration du cookie (plafonnée par les navigateurs),
    // pour que le magasin reste connecté (la validité réelle est vérifiée par la page).
    const shopCookie = pathname.startsWith("/s/") ? req.cookies.get(SHOP_COOKIE)?.value : undefined;
    if (shopCookie) res.cookies.set(SHOP_COOKIE, shopCookie, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/s", maxAge: SHOP_COOKIE_MAX_AGE });
    return res;
  }
  const session = await verifySession(req.cookies.get(SESSION_COOKIE)?.value);
  if (!session) {
    if (pathname.startsWith("/api/")) return NextResponse.json({ error: "Non authentifié" }, { status: 401 });
    const url = req.nextUrl.clone();
    url.pathname = "/login";
    url.search = pathname !== "/" ? `?next=${encodeURIComponent(pathname)}` : "";
    return NextResponse.redirect(url);
  }
  return NextResponse.next();
}

export const config = { matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"] };
