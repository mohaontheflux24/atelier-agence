import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { safeParseSiteDoc } from "@/lib/site/schema";
import { SiteEditor } from "@/components/editor/site-editor";
import { aiStatus } from "@/lib/ai/claude";

export const metadata = { title: "Éditeur de template" };
export const maxDuration = 300;

export default async function TemplateEditorPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const t = await db.template.findUnique({ where: { id } });
  if (!t) notFound();
  const parsed = safeParseSiteDoc(t.doc);
  if (!parsed.success) notFound();
  return <SiteEditor kind="template" id={t.id} title={t.name} initialDoc={parsed.data} backHref={`/templates/${t.id}`} assets={[]} aiConfigured={aiStatus().configured} imagesConfigured={false} />;
}
