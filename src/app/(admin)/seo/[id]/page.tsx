import Link from "next/link";
import { notFound } from "next/navigation";
import { CheckCircle2, AlertTriangle, CircleDashed, ExternalLink } from "lucide-react";
import { db } from "@/lib/db";
import { PageHeader, Panel, Notice } from "@/components/ui/page";
import { ActionButton, ActionForm, SubmitButton } from "@/components/ui/action-form";
import { Field, Input, Select, Textarea } from "@/components/ui/fields";
import { safeParseSiteDoc } from "@/lib/site/schema";
import { auditScore, auditSite, type SeoCheck } from "@/lib/seo/audit";
import { defaultGbpItems, type GbpItem } from "@/lib/gbp";
import { setGbpItem, setGbpNote, updateGbpMeta } from "@/app/actions/services";
import { aiStatus } from "@/lib/ai/claude";
import { AiSeo } from "./ai-seo";
import { cn } from "@/lib/utils";

export const maxDuration = 300;
const STATUS = { OK: { label: "Optimisé", icon: CheckCircle2, cls: "text-success" }, WARN: { label: "À améliorer", icon: AlertTriangle, cls: "text-warn" }, MISSING: { label: "Non configuré", icon: CircleDashed, cls: "text-danger" } };
const GBP_ST: { key: GbpItem["status"]; label: string; cls: string }[] = [
  { key: "TODO", label: "À faire", cls: "bg-[#f0efec] text-ink-2" }, { key: "CLIENT", label: "Attente client", cls: "bg-warn-soft text-warn" }, { key: "DONE", label: "Fait", cls: "bg-success-soft text-success" }, { key: "NA", label: "Sans objet", cls: "bg-white text-faint border border-line" },
];

export default async function SeoProjectPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ tab?: string }> }) {
  const { id } = await params;
  const { tab = "seo" } = await searchParams;
  const p = await db.project.findUnique({ where: { id }, include: { client: true, site: true, gbp: true } });
  if (!p) notFound();
  const d = p.site ? safeParseSiteDoc(p.site.doc) : null;
  const checks: SeoCheck[] = d?.success ? auditSite(d.data, { domain: p.domain, published: p.status === "PUBLISHED" || p.status === "DONE" }) : [];
  const score = auditScore(checks);
  const items = (p.gbp?.items as unknown as GbpItem[] | undefined) ?? defaultGbpItems();
  const groups = Array.from(new Set(items.map((i) => i.group)));
  const pageGroups = Array.from(new Set(checks.map((c) => c.page ?? "Site")));
  return (
    <>
      <PageHeader eyebrow={<><Link href="/seo" className="hover:text-ink">Google & SEO</Link> · <Link href={`/projets/${p.id}`} className="hover:text-ink">{p.name}</Link></>} title={p.client.company} />
      <nav className="mb-6 flex gap-1 border-b border-line">
        {[["seo", "SEO du site"], ["google", "Google Business Profile"]].map(([k, l]) => <Link key={k} href={`?tab=${k}`} className={cn("relative px-3 pb-2.5 text-[13.5px]", tab === k ? "font-medium after:absolute after:inset-x-2 after:-bottom-px after:h-[2px] after:bg-ink" : "text-mute hover:text-ink")}>{l}</Link>)}
      </nav>
      {tab === "seo" ? (
        !d?.success ? <Notice tone="warn">Aucun site généré pour ce projet.</Notice> : (
          <div className="grid gap-5 lg:grid-cols-[1fr_380px]">
            <Panel title="Audit automatique" description={`Score ${score}/100 — recalculé à chaque consultation`} padded={false} actions={<Link href={`/createur/${p.id}`} className="text-[12.5px] text-accent hover:underline">Corriger dans l&apos;éditeur</Link>}>
              {pageGroups.map((g) => (
                <div key={g}>
                  <div className="bg-[#fafaf8] px-5 py-2 text-[11.5px] font-semibold uppercase tracking-wide text-mute">{g}</div>
                  <ul className="divide-y divide-line-2">
                    {checks.filter((c) => (c.page ?? "Site") === g).map((c) => { const S = STATUS[c.status]; return (
                      <li key={c.key} className="flex items-center gap-3 px-5 py-2.5 text-[13px]"><S.icon className={cn("h-4 w-4 shrink-0", S.cls)} /><span className="w-56 shrink-0 font-medium">{c.label}</span><span className="min-w-0 flex-1 truncate text-ink-2" title={c.detail}>{c.detail}</span><span className={cn("shrink-0 text-[12px] font-medium", S.cls)}>{S.label}</span></li>
                    ); })}
                  </ul>
                </div>
              ))}
            </Panel>
            <div className="space-y-5">
              <Panel title="Analyse IA" description="Suggestions concrètes et corrections applicables (titres, descriptions, textes alternatifs).">
                <AiSeo projectId={p.id} configured={aiStatus().configured} defaultKeywords={d.data.pages[0]?.seo.keywords.join(", ") ?? ""} />
              </Panel>
              <Panel title="À savoir">
                <ul className="list-disc space-y-1 pl-4 text-[12.5px] text-ink-2">
                  <li>Sitemap.xml, robots.txt, données Schema.org et balises Open Graph sont générés à chaque publication.</li>
                  <li>Après la mise en ligne : soumettre le sitemap dans Google Search Console (avec l&apos;accès du client).</li>
                  <li>Le SEO avancé peut être vendu en option et ajouté au devis. Aucun classement n&apos;est garanti.</li>
                </ul>
              </Panel>
            </div>
          </div>
        )
      ) : (
        <div className="grid gap-5 lg:grid-cols-[1fr_360px]">
          <Panel title="Checklist de la fiche" description={`${items.filter((i) => i.status === "DONE" || i.status === "NA").length}/${items.length} terminés · ${items.filter((i) => i.status === "CLIENT").length} en attente du client`} padded={false}>
            {groups.map((g) => (
              <div key={g}>
                <div className="bg-[#fafaf8] px-5 py-2 text-[11.5px] font-semibold uppercase tracking-wide text-mute">{g}</div>
                <ul className="divide-y divide-line-2">
                  {items.filter((i) => i.group === g).map((i) => (
                    <li key={i.key} className="px-5 py-3">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="min-w-0"><div className={cn("text-[13.5px] font-medium", i.status === "DONE" && "text-mute line-through")}>{i.label}</div>{i.hint && <div className="text-[12px] text-mute">{i.hint}</div>}</div>
                        <div className="flex gap-1">{GBP_ST.map((s) => <ActionButton key={s.key} variant="ghost" className={cn("h-6 rounded-full px-2 text-[11px]", i.status === s.key ? s.cls : "text-faint")} action={setGbpItem.bind(null, p.id, i.key, s.key)}>{s.label}</ActionButton>)}</div>
                      </div>
                      <ActionForm action={setGbpNote.bind(null, p.id, i.key)} className="mt-2 flex gap-2"><input name="note" defaultValue={i.note} placeholder="Note…" className="field h-7 text-[12px]" /><SubmitButton size="sm" variant="ghost">OK</SubmitButton></ActionForm>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </Panel>
          <div className="space-y-5">
            <Notice tone="info" title="Workflow réel">L&apos;outil ne se connecte pas à Google : toutes les actions sont réalisées manuellement dans Google Business Profile, avec l&apos;accès gestionnaire accordé par le client. Cette checklist sert au suivi.</Notice>
            <Panel title="Fiche Google">
              <ActionForm action={updateGbpMeta.bind(null, p.id)} className="space-y-3">
                <Field label="Accès"><Select name="accessStatus" defaultValue={p.gbp?.accessStatus ?? "NONE"}><option value="NONE">Pas encore demandé</option><option value="REQUESTED">Demandé au client</option><option value="MANAGER">Gestionnaire</option><option value="OWNER">Propriétaire</option></Select></Field>
                <Field label="Lien de la fiche"><Input name="profileUrl" defaultValue={p.gbp?.profileUrl} placeholder="https://maps.app.goo.gl/…" /></Field>
                <Field label="Place ID" hint="Génère automatiquement le lien d'avis officiel"><Input name="placeId" defaultValue={p.gbp?.placeId} placeholder="ChIJ…" /></Field>
                <Field label="Lien de demande d'avis"><Input name="reviewUrl" defaultValue={p.gbp?.reviewUrl} placeholder="https://g.page/r/…/review" /></Field>
                {p.gbp?.reviewUrl && <a href={p.gbp.reviewUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-[12.5px] text-accent hover:underline"><ExternalLink className="h-3 w-3" />Tester le lien d&apos;avis</a>}
                <Field label="Notes"><Textarea name="notes" rows={3} defaultValue={p.gbp?.notes} /></Field>
                <SubmitButton size="sm">Enregistrer</SubmitButton>
              </ActionForm>
            </Panel>
            <Link href={`/nfc?client=${p.clientId}&project=${p.id}`} className="block rounded-xl border border-line bg-white px-4 py-3 text-[13px] hover:bg-hover">Créer la commande de plaque NFC →</Link>
          </div>
        </div>
      )}
    </>
  );
}
