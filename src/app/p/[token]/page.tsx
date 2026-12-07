import { after } from "next/server";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { getSettings, projectQuota, extraRevisionPrice } from "@/lib/queries";
import { safeParseSiteDoc } from "@/lib/site/schema";
import { parseBrief } from "@/lib/brief";
import { notifyPreviewViewed, emailConfigured, telegramBotReady } from "@/lib/notify";
import { ClientPreview } from "./client-preview";
import { euros } from "@/lib/money";

export const dynamic = "force-dynamic";
export const metadata = { title: "Aperçu de votre site", robots: { index: false, follow: false } };

/** PUBLIC — aucune donnée interne exposée : uniquement le rendu du site, les demandes du client et leur statut. */
export default async function PreviewPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const l = await db.previewLink.findUnique({ where: { token }, include: { project: { include: { client: true, site: true, pack: true, revisions: { orderBy: { createdAt: "desc" } } } } } });
  if (!l) notFound();
  const s = await getSettings();
  const expired = !l.active || (!!l.expiresAt && l.expiresAt < new Date());
  if (expired || !l.project.site) {
    return <main className="flex min-h-screen items-center justify-center p-6"><div className="max-w-sm text-center"><h1 className="text-[20px] font-semibold">Lien indisponible</h1><p className="mt-2 text-[14px] text-ink-2">Ce lien d&apos;aperçu a expiré ou a été désactivé. Contactez {s.agencyName}{s.phone ? ` au ${s.phone}` : ""}.</p></div></main>;
  }
  const prevView = l.lastViewedAt;
  await db.previewLink.update({ where: { id: l.id }, data: { lastViewedAt: new Date() } });
  // Alerte agence « le prospect a regardé son aperçu » — première ouverture, ou
  // réouverture après plus de 6 h (évite le spam d'un même passage). Hors rendu.
  const notifyWorthy = !prevView || Date.now() - prevView.getTime() > 6 * 3_600_000;
  if (notifyWorthy && (emailConfigured() || telegramBotReady())) {
    const brief = parseBrief(l.project.brief);
    after(async () => {
      try {
        await notifyPreviewViewed({
          company: l.project.client.company,
          firstView: !prevView,
          email: s.email || brief.notifyEmail || null,
          telegramChatId: process.env.TELEGRAM_CHAT_ID || brief.telegramChatId || null,
        });
      } catch { /* la notification ne bloque jamais l'aperçu */ }
    });
  }
  const parsed = safeParseSiteDoc(l.project.site.doc);
  const pages = parsed.success ? parsed.data.pages.map((p) => ({ slug: p.slug, title: p.title })) : [];
  const q = projectQuota(l.project);
  const price = extraRevisionPrice(l.project, s);
  return (
    <ClientPreview
      token={token}
      agency={{ name: s.agencyName, phone: s.phone, email: s.email }}
      company={l.project.client.company}
      pages={pages}
      approved={l.approvedAt ? { at: l.approvedAt.toISOString(), by: l.approvedBy } : null}
      quota={{ included: q.included, used: q.used, remaining: q.remaining, extra: euros(price) }}
      requests={l.project.revisions.filter((r) => r.source === "CLIENT").map((r) => ({ id: r.id, title: r.title, description: r.description, status: r.status, refusalReason: r.refusalReason, billable: r.billable && r.status !== "REFUSED", price: r.price ? euros(r.price) : "", createdAt: r.createdAt.toISOString(), page: r.pagePath }))}
    />
  );
}
