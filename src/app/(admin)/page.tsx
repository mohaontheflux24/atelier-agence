import Link from "next/link";
import { Plus, ArrowUpRight } from "lucide-react";
import { db } from "@/lib/db";
import { ACTIVE_PROJECT_STATUSES, projectStatus, PROJECT_STATUSES } from "@/lib/constants";
import { PageHeader, Panel, Stat, EmptyState } from "@/components/ui/page";
import { Badge } from "@/components/ui/badge";
import { LinkButton } from "@/components/ui/button";
import { BarChart, HBars } from "@/components/charts/bar-chart";
import { euros } from "@/lib/money";
import { fmtDate, relTime } from "@/lib/utils";
import { getSettings, projectTotals } from "@/lib/queries";

export const metadata = { title: "Dashboard" };
export const dynamic = "force-dynamic";

const ACT_LABEL: Record<string, string> = {
  CLIENT_CREATED: "Client", QUOTE_CREATED: "Devis", SITE_GENERATED: "Site", SITE_EDITED: "Site", SITE_PUBLISHED: "Publication", PAYMENT_RECORDED: "Paiement",
  PROJECT_DONE: "Projet", PROJECT_CREATED: "Projet", INTAKE_SUBMITTED: "Collecte", REVISION_REQUESTED: "Modification", SITE_APPROVED: "Validation", DEPLOY_FAILED: "Publication",
};

export default async function Dashboard() {
  const settings = await getSettings();
  const now = new Date();
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
  const yearAgo = new Date(now.getFullYear(), now.getMonth() - 11, 1);
  const [clientCount, projects, payments, quotesPending, subs, activities, recentClients, optionsSold] = await Promise.all([
    db.client.count(),
    db.project.findMany({ include: { pack: true, options: true, revisions: true, client: true }, orderBy: { createdAt: "desc" } }),
    db.payment.findMany({ where: { status: "RECEIVED", date: { gte: yearAgo } } }),
    db.quote.count({ where: { status: { in: ["DRAFT", "SENT"] } } }),
    db.subscription.findMany({ where: { status: "ACTIVE" } }),
    db.activity.findMany({ orderBy: { createdAt: "desc" }, take: 12, include: { project: { select: { name: true } } } }),
    db.client.findMany({ orderBy: { createdAt: "desc" }, take: 5 }),
    db.projectOption.findMany({ where: { project: { status: { notIn: ["CANCELLED", "PROSPECT"] } } } }),
  ]);
  const allTime = await db.payment.aggregate({ where: { status: "RECEIVED" }, _sum: { amount: true } });
  const active = projects.filter((p) => (ACTIVE_PROJECT_STATUSES as string[]).includes(p.status));
  const published = projects.filter((p) => ["PUBLISHED", "DONE"].includes(p.status)).length;
  const awaiting = projects.filter((p) => p.status === "AWAITING_VALIDATION").length;
  const inRevision = projects.filter((p) => p.status === "IN_REVISION" || p.revisions.some((r) => r.status === "PENDING")).length;
  const thisMonth = payments.filter((p) => p.date >= monthStart).reduce((a, p) => a + p.amount, 0);
  const mrr = subs.reduce((a, s) => a + (s.interval === "YEARLY" ? Math.round(s.price / 12) : s.price), 0);
  const pipeline = active.reduce((a, p) => a + projectTotals(p, settings).oneTimeTotal, 0);
  const months = Array.from({ length: 12 }, (_, i) => {
    const d = new Date(now.getFullYear(), now.getMonth() - 11 + i, 1);
    const e = new Date(d.getFullYear(), d.getMonth() + 1, 1);
    return { label: d.toLocaleDateString("fr-FR", { month: "short" }).replace(".", ""), value: payments.filter((p) => p.date >= d && p.date < e).reduce((a, p) => a + p.amount, 0) };
  });
  const byStatus = PROJECT_STATUSES.filter((s) => (ACTIVE_PROJECT_STATUSES as string[]).includes(s.key)).map((s) => ({ label: s.label, value: projects.filter((p) => p.status === s.key).length })).filter((x) => x.value > 0);
  const optionsRevenue = optionsSold.filter((o) => o.billing === "ONE_TIME").reduce((a, o) => a + o.unitPrice * o.quantity, 0);

  return (
    <>
      <PageHeader
        title={`Bonjour${settings.ownerName ? `, ${settings.ownerName.split(" ")[0]}` : ""}`}
        description={now.toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" })}
        actions={<LinkButton href="/projets/nouveau" variant="primary"><Plus className="h-4 w-4" />Nouveau projet</LinkButton>}
      />

      <section className="mb-5 grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-line bg-line md:grid-cols-4">
        {[
          { l: "Chiffre d'affaires encaissé", v: euros(allTime._sum.amount ?? 0, { round: true }), s: `${euros(thisMonth, { round: true })} ce mois-ci` },
          { l: "Revenus récurrents", v: `${euros(mrr, { round: true })}/mois`, s: `${subs.length} abonnement(s) actif(s)` },
          { l: "Projets en cours", v: active.length, s: `${euros(pipeline, { round: true })} en production` },
          { l: "Sites publiés", v: published, s: `${clientCount} client(s) au total` },
        ].map((x) => <div key={x.l} className="bg-white p-5"><Stat label={x.l} value={x.v} sub={x.s} /></div>)}
      </section>

      <section className="mb-6 grid grid-cols-2 gap-3 md:grid-cols-4">
        {[
          { l: "En attente de validation", v: awaiting, href: "/projets?status=AWAITING_VALIDATION" },
          { l: "Modifications à traiter", v: inRevision, href: "/projets?status=IN_REVISION" },
          { l: "Devis en attente", v: quotesPending, href: "/devis" },
          { l: "Options vendues", v: optionsSold.length, sub: euros(optionsRevenue, { round: true }), href: "/options" },
        ].map((x) => (
          <Link key={x.l} href={x.href} className="group flex items-center justify-between rounded-xl border border-line bg-white px-4 py-3 transition-colors hover:border-[#d4d3ce]">
            <div><div className="text-[12.5px] text-mute">{x.l}</div><div className="mt-0.5 text-[19px] font-semibold tnum">{x.v}{x.sub && <span className="ml-2 text-[12.5px] font-normal text-mute">{x.sub}</span>}</div></div>
            <ArrowUpRight className="h-4 w-4 text-faint transition-colors group-hover:text-ink" />
          </Link>
        ))}
      </section>

      <div className="grid gap-5 lg:grid-cols-[1.5fr_1fr]">
        <Panel title="Revenus mensuels" description="Paiements encaissés, 12 derniers mois">
          <BarChart data={months} unit="eur" label="Revenus mensuels encaissés" />
        </Panel>
        <Panel title="Projets en production" description="Par étape">
          {byStatus.length ? <HBars data={byStatus} /> : <p className="py-8 text-center text-[13px] text-mute">Aucun projet en cours.</p>}
        </Panel>
      </div>

      <div className="mt-5 grid gap-5 lg:grid-cols-[1.5fr_1fr]">
        <Panel title="Derniers projets" padded={false} actions={<Link href="/projets" className="text-[12.5px] text-mute hover:text-ink">Tout voir</Link>}>
          {projects.length === 0 ? <EmptyState title="Aucun projet" description="Créez votre premier projet pour démarrer." action={<LinkButton href="/projets/nouveau" size="sm" variant="primary">Nouveau projet</LinkButton>} /> : (
            <table className="tbl"><tbody>
              {projects.slice(0, 6).map((p) => { const s = projectStatus(p.status); return (
                <tr key={p.id}><td><Link href={`/projets/${p.id}`} className="font-medium hover:underline">{p.name}</Link><div className="text-[12px] text-mute">{p.client.company} · {p.pack?.name ?? "—"}</div></td><td><Badge tone={s.tone}>{s.label}</Badge></td><td className="num">{euros(projectTotals(p, settings).oneTimeTotal)}</td></tr>
              ); })}
            </tbody></table>
          )}
        </Panel>
        <Panel title="Activité récente">
          {activities.length === 0 ? <p className="text-[13px] text-mute">Rien pour l&apos;instant.</p> : (
            <ol className="space-y-3">
              {activities.map((a) => (
                <li key={a.id} className="flex gap-3 text-[13px]">
                  <span className="mt-0.5 w-[74px] shrink-0 text-[11px] font-medium uppercase tracking-wide text-faint">{ACT_LABEL[a.type] ?? "Projet"}</span>
                  <span className="min-w-0 flex-1">{a.projectId ? <Link href={`/projets/${a.projectId}`} className="hover:underline">{a.message}</Link> : a.message}<span className="block text-[11.5px] text-mute">{relTime(a.createdAt)}</span></span>
                </li>
              ))}
            </ol>
          )}
        </Panel>
      </div>

      <Panel className="mt-5" title="Derniers clients" padded={false} actions={<Link href="/clients" className="text-[12.5px] text-mute hover:text-ink">Tout voir</Link>}>
        {recentClients.length === 0 ? <p className="px-5 py-6 text-[13px] text-mute">Aucun client.</p> : (
          <table className="tbl"><tbody>
            {recentClients.map((c) => <tr key={c.id}><td><Link href={`/clients/${c.id}`} className="font-medium hover:underline">{c.company}</Link></td><td className="text-ink-2">{c.sector || "—"}</td><td className="text-ink-2">{c.city || "—"}</td><td className="text-right text-mute">{fmtDate(c.createdAt)}</td></tr>)}
          </tbody></table>
        )}
      </Panel>
    </>
  );
}
