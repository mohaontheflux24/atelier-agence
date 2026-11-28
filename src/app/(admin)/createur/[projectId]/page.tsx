import { notFound, redirect } from "next/navigation";
import { db } from "@/lib/db";
import { safeParseSiteDoc } from "@/lib/site/schema";
import { SiteEditor } from "@/components/editor/site-editor";
import { aiStatus } from "@/lib/ai/claude";
import { imageStatus } from "@/lib/images/provider";
import { fileUrl } from "@/lib/storage";

export const metadata = { title: "Éditeur" };
export const maxDuration = 300;

export default async function EditorPage({ params }: { params: Promise<{ projectId: string }> }) {
  const { projectId } = await params;
  const p = await db.project.findUnique({ where: { id: projectId }, include: { client: true, site: true, assets: { where: { kind: { in: ["PHOTO", "GENERATED", "LOGO"] } }, orderBy: { createdAt: "desc" } } } });
  if (!p) notFound();
  if (!p.site) redirect(`/projets/${projectId}`);
  const parsed = safeParseSiteDoc(p.site.doc);
  if (!parsed.success) return <div className="rounded-xl border border-line bg-white p-6 text-[13.5px]">Le document du site est invalide ({parsed.error.issues[0].path.join(".")}). Restaurez une version précédente depuis l&apos;historique.</div>;
  return (
    <SiteEditor kind="site" id={p.id} title={p.client.company} initialDoc={parsed.data} backHref={`/projets/${p.id}`}
      assets={p.assets.map((a) => ({ id: a.id, url: fileUrl(a.path), alt: a.alt || a.filename, kind: a.kind }))}
      aiConfigured={aiStatus().configured} imagesConfigured={imageStatus().configured} />
  );
}
