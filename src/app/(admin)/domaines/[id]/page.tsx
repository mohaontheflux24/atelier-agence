import Link from "next/link";
import { notFound } from "next/navigation";
import { Download, Rocket, RefreshCw, ExternalLink, Check } from "lucide-react";
import { db } from "@/lib/db";
import { DEPLOY_STATUSES } from "@/lib/constants";
import { PageHeader, Panel, KV, Notice } from "@/components/ui/page";
import { Badge } from "@/components/ui/badge";
import { ActionButton, ActionForm, SubmitButton } from "@/components/ui/action-form";
import { Field, Input, Select } from "@/components/ui/fields";
import { publishSite, refreshDeployment, updateHosting, connectDomain, checkDomain, markSubmissionRead } from "@/app/actions/publish";
import { deployStatus } from "@/lib/deploy/vercel";
import { asRecord, fmtDate } from "@/lib/utils";

export const maxDuration = 120;

export default async function DomainPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const p = await db.project.findUnique({ where: { id }, include: { client: true, site: { include: { versions: { orderBy: { createdAt: "desc" }, take: 15, select: { id: true, label: true, createdAt: true } } } }, deployments: { orderBy: { createdAt: "desc" }, take: 20 }, submissions: { orderBy: { createdAt: "desc" }, take: 50 }, previewLinks: { where: { approvedAt: { not: null } }, take: 1 } } });
  if (!p) notFound();
  const configured = deployStatus().configured;
  const approved = p.previewLinks.length > 0;
  return (
    <>
      <PageHeader eyebrow={<><Link href="/domaines" className="hover:text-ink">Domaines & hébergement</Link> · <Link href={`/projets/${p.id}`} className="hover:text-ink">{p.name}</Link></>} title={p.siteName || p.client.company}
        actions={<>
          <a href={`/api/export/${p.id}`} className="inline-flex h-9 items-center gap-1.5 rounded-[9px] border border-line bg-white px-3.5 text-[13.5px] font-medium hover:bg-[#fcfcfb]"><Download className="h-4 w-4" />Exporter (ZIP)</a>
          {p.site && <ActionButton size="md" variant="accent" action={publishSite.bind(null, p.id, undefined)} confirm={!approved ? { title: "Le client n'a pas encore validé le site", body: "Publier quand même ?" } : undefined}><Rocket className="h-4 w-4" />{p.publishedAt ? "Republier" : "Publier"}</ActionButton>}
        </>} />
      {!configured && <div className="mb-5"><Notice tone="warn" title="Publication automatique indisponible">VERCEL_TOKEN n&apos;est pas configuré : aucun déploiement ne peut être lancé depuis l&apos;outil. Utilisez l&apos;export ZIP (fichiers statiques prêts à héberger) en attendant.</Notice></div>}
      {p.publishedUrl && p.status === "PUBLISHED" && <div className="mb-5"><Notice tone="success" title="Site en ligne"><a href={p.publishedUrl} target="_blank" rel="noreferrer" className="underline">{p.publishedUrl}</a> — publié le {fmtDate(p.publishedAt, true)}</Notice></div>}
      <div className="grid gap-5 lg:grid-cols-[1fr_360px]">
        <div className="space-y-5">
          <Panel title="Déploiements" padded={false} description="Le statut affiché est celui renvoyé par l'hébergeur : un site n'est marqué « publié » qu'après confirmation.">
            {p.deployments.length === 0 ? <p className="px-5 py-6 text-[13px] text-mute">Aucun déploiement.</p> : (
              <table className="tbl"><thead><tr><th>Date</th><th>Statut</th><th>URL</th><th>Source</th><th></th></tr></thead><tbody>
                {p.deployments.map((d) => { const s = DEPLOY_STATUSES.find((x) => x.key === d.status)!; return (
                  <tr key={d.id}><td className="text-mute">{fmtDate(d.createdAt, true)}</td><td><Badge tone={s.tone}>{s.label}</Badge>{d.error && <div className="mt-1 max-w-xs text-[11.5px] text-danger">{d.error}</div>}</td><td>{d.url ? <a href={d.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-[12.5px] text-accent hover:underline"><ExternalLink className="h-3 w-3" />{d.url.replace("https://", "")}</a> : "—"}</td><td className="text-[12px] text-mute">{d.versionId ? "Version antérieure" : "Version actuelle"}</td><td className="text-right">{["PENDING", "BUILDING"].includes(d.status) && d.providerId && <ActionButton action={refreshDeployment.bind(null, d.id)}><RefreshCw className="h-3.5 w-3.5" />Vérifier</ActionButton>}</td></tr>
                ); })}
              </tbody></table>
            )}
          </Panel>
          {p.site && (
            <Panel title="Revenir à une version précédente" description="Republie une version enregistrée sans modifier le site en cours d'édition.">
              <ul className="divide-y divide-line-2 text-[13px]">
                {p.site.versions.map((v) => <li key={v.id} className="flex items-center justify-between gap-3 py-2"><span className="min-w-0 truncate">{v.label} <span className="text-mute">· {fmtDate(v.createdAt, true)}</span></span><ActionButton action={publishSite.bind(null, p.id, v.id)} confirm={{ title: "Publier cette version ?", body: v.label }}>Publier</ActionButton></li>)}
              </ul>
            </Panel>
          )}
          <Panel title="Messages reçus par le site" padded={false} description="Formulaires de contact, devis et réservation des sites publiés ou exportés.">
            {p.submissions.length === 0 ? <p className="px-5 py-6 text-[13px] text-mute">Aucun message.</p> : (
              <ul className="divide-y divide-line-2">
                {p.submissions.map((s) => (
                  <li key={s.id} className="px-5 py-3 text-[13px]">
                    <div className="flex items-center justify-between gap-2"><span className="font-medium capitalize">{s.type}</span><span className="flex items-center gap-2 text-[12px] text-mute">{fmtDate(s.createdAt, true)}{!s.read && <ActionButton variant="ghost" action={markSubmissionRead.bind(null, s.id)}><Check className="h-3 w-3" />Lu</ActionButton>}</span></div>
                    <dl className="mt-1 grid gap-x-4 gap-y-0.5 sm:grid-cols-[120px_1fr]">{Object.entries(asRecord(s.data)).flatMap(([k, v]) => [<dt key={k + "k"} className="text-mute">{k}</dt>, <dd key={k + "v"} className="whitespace-pre-wrap">{String(v)}</dd>])}</dl>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        </div>
        <div className="space-y-5">
          <Panel title="Domaine personnalisé">
            {p.domain && <dl className="mb-4"><KV k="Domaine" v={p.domain} /><KV k="SSL" v={p.sslStatus === "ACTIVE" ? <Badge tone="success">Actif</Badge> : <Badge tone="warn">En attente</Badge>} /></dl>}
            <ActionForm action={connectDomain.bind(null, p.id)} className="flex gap-2"><Input name="domain" placeholder="exemple.fr" defaultValue={p.domain} /><SubmitButton variant="secondary">Connecter</SubmitButton></ActionForm>
            {p.domain && (
              <div className="mt-4 rounded-lg bg-canvas p-3 text-[12.5px]">
                <div className="font-medium">Configuration DNS chez le registrar</div>
                <div className="mt-1.5 font-mono text-[11.5px]">{p.domain.split(".").length > 2 ? <>CNAME {p.domain.split(".")[0]} → cname.vercel-dns.com</> : <>A @ → 76.76.21.21<br />CNAME www → cname.vercel-dns.com</>}</div>
                <p className="mt-1.5 text-mute">Valeurs standard Vercel ; si une vérification de propriété est demandée, ajoutez l&apos;enregistrement TXT indiqué dans le tableau de bord Vercel. Le certificat SSL est émis automatiquement après la propagation DNS.</p>
                <ActionButton className="mt-2" action={checkDomain.bind(null, p.id)}><RefreshCw className="h-3.5 w-3.5" />Vérifier les DNS</ActionButton>
              </div>
            )}
          </Panel>
          <Panel title="Hébergement">
            <ActionForm action={updateHosting.bind(null, p.id)} className="space-y-3">
              <Field label="Nom du site"><Input name="siteName" defaultValue={p.siteName} /></Field>
              <Field label="Sous-domaine temporaire / projet Vercel" hint="Le site est accessible en <nom>.vercel.app après publication"><Input name="tempSubdomain" defaultValue={p.tempSubdomain} placeholder="site-barber-le-phare" /></Field>
              <Field label="Hébergeur"><Select name="hostingProvider" defaultValue={p.hostingProvider}><option value="">—</option><option>Vercel</option><option>OVH</option><option>o2switch</option><option>Hostinger</option><option>Netlify</option><option>Autre</option></Select></Field>
              <Field label="URL publiée (hébergement externe)" hint="À renseigner si le ZIP est hébergé ailleurs"><Input name="publishedUrl" defaultValue={p.publishedUrl} /></Field>
              <SubmitButton size="sm" variant="secondary">Enregistrer</SubmitButton>
            </ActionForm>
          </Panel>
        </div>
      </div>
    </>
  );
}
