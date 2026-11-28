import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getSession } from "@/lib/auth";
import { safeParseSiteDoc } from "@/lib/site/schema";
import { renderPage } from "@/lib/site/render";

/** Aperçu admin d'un site (vignettes, nouvel onglet). */
export async function GET(req: Request, { params }: { params: Promise<{ projectId: string }> }) {
  if (!(await getSession())) return new NextResponse("Non authentifié", { status: 401 });
  const { projectId } = await params;
  const site = await db.site.findUnique({ where: { projectId } });
  const parsed = site ? safeParseSiteDoc(site.doc) : null;
  if (!parsed?.success) return new NextResponse("Aucun site", { status: 404 });
  const slug = new URL(req.url).searchParams.get("page") ?? "";
  const page = parsed.data.pages.find((p) => p.slug === slug) ?? parsed.data.pages[0];
  const html = renderPage(parsed.data, page.id, { mode: "preview", pageHref: (s) => `/api/render/site/${projectId}?page=${encodeURIComponent(s)}` });
  return new NextResponse(html, { headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "private, no-store" } });
}
