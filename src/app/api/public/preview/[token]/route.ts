import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { safeParseSiteDoc } from "@/lib/site/schema";
import { renderPage } from "@/lib/site/render";

/** PUBLIC — rendu du site pour l'aperçu privé client (jeton requis, noindex). */
export async function GET(req: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const l = await db.previewLink.findUnique({ where: { token }, include: { project: { include: { site: true } } } });
  if (!l || !l.active || (l.expiresAt && l.expiresAt < new Date()) || !l.project.site) return new NextResponse("Lien invalide ou expiré", { status: 404 });
  const parsed = safeParseSiteDoc(l.project.site.doc);
  if (!parsed.success) return new NextResponse("Site indisponible", { status: 500 });
  const slug = new URL(req.url).searchParams.get("page") ?? "";
  const page = parsed.data.pages.find((p) => p.slug === slug) ?? parsed.data.pages[0];
  const html = renderPage(parsed.data, page.id, { mode: "preview", pageHref: (s) => `/api/public/preview/${token}?page=${encodeURIComponent(s)}` });
  return new NextResponse(html, { headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "private, no-store", "X-Robots-Tag": "noindex, nofollow" } });
}
