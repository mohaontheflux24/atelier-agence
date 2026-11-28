import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getSession } from "@/lib/auth";
import { safeParseSiteDoc } from "@/lib/site/schema";
import { buildDeploymentFiles } from "@/lib/deploy/vercel";
import { zip } from "@/lib/zip";
import { appUrl, slugify } from "@/lib/utils";

/** Export du site en fichiers statiques (ZIP) — hébergeable n'importe où. */
export async function GET(_req: Request, { params }: { params: Promise<{ projectId: string }> }) {
  if (!(await getSession())) return new NextResponse("Non authentifié", { status: 401 });
  const { projectId } = await params;
  const p = await db.project.findUnique({ where: { id: projectId }, include: { site: true, client: true } });
  const parsed = p?.site ? safeParseSiteDoc(p.site.doc) : null;
  if (!p || !parsed?.success) return new NextResponse("Aucun site", { status: 404 });
  const base = p.domain ? `https://${p.domain}` : parsed.data.meta.siteUrl || "";
  const files = await buildDeploymentFiles(parsed.data, { canonicalBase: base || undefined, formEndpoint: appUrl(`/api/public/forms/${p.id}`) });
  const buf = zip(files.filter((f) => f.file !== "vercel.json").map((f) => ({ name: f.file, data: f.encoding === "base64" ? Buffer.from(f.data, "base64") : Buffer.from(f.data, "utf8") })));
  return new NextResponse(new Uint8Array(buf), { headers: { "Content-Type": "application/zip", "Content-Disposition": `attachment; filename="${slugify(p.client.company) || "site"}.zip"` } });
}
