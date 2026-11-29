import Link from "next/link";
import { notFound } from "next/navigation";
import { Pencil, Plus, Trash2, Phone, Mail, MapPin, Globe, Link2 } from "lucide-react";
import { db } from "@/lib/db";
import { clientStatus, projectStatus, quoteStatus } from "@/lib/constants";
import { PageHeader, Panel, KV, EmptyState } from "@/components/ui/page";
import { Badge } from "@/components/ui/badge";
import { Button, LinkButton } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { ActionForm, ActionButton, SubmitButton } from "@/components/ui/action-form";
import { ClientFields } from "@/components/forms/client-form";
import { deleteClient, updateClient } from "@/app/actions/clients";
import { startIntakeForClient } from "@/app/actions/intake";
import { euros } from "@/lib/money";
import { asRecord, clientDisplayName, fmtDate, relTime } from "@/lib/utils";
import { getSettings, projectTotals } from "@/lib/queries";
import { fileUrl } from "@/lib/storage";

export default async function ClientPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const c = await db.client.findUnique({
    where: { id },
    include: {
      projects: { include: { pack: true, options: true, revisions: true, quotes: { orderBy: { createdAt: "desc" } } }, orderBy: { createdAt: "desc" } },
      activities: { orderBy: { createdAt: "desc" }, take: 30 },
      payments: { where: { status: "RECEIVED" } },
      subscriptions: { where: { status: "ACTIVE" } },
      nfcOrders: true,
    },
  });
  if (!c) notFound();
  const settings = await getSettings();
  const st = clientStatus(c.status);
  const totalProjects = c.projects.filter((p) => p.status !== "CANCELLED").reduce((a, p) => a + projectTotals(p, settings).oneTimeTotal, 0);
  const paid = c.payments.reduce((a, p) => a + p.amount, 0);
  const quotes = c.projects.flatMap((p) => p.quotes.map((q) => ({ ...q, projectName: p.name })));
  const socials = Object.entries(asRecord(c.socials)).filter(([, v]) => typeof v === "string" && v);

  return (
    <>
      <PageHeader
        eyebrow={<Link href="/clients" className="hover:text-ink">Clients</Link>}
        title={<span className="flex items-center gap-3">{c.logoPath && <img src={fileUrl(c.logoPath)} alt="" className="h-9 w-9 rounded-lg border border-line object-contain p-0.5" />}{c.company}</span>}
        description={[clientDisplayName(c) !== c.company ? clientDisplayName(c) : "", c.sector, c.city].filter(Boolean).join(" · ")}
        actions={
          <>
            <Badge tone={st.tone}>{st.label}</Badge>
            <Modal size="lg" title="Modifier le client" trigger={<Button><Pencil className="h-3.5 w-3.5" />Modifier</Button>}>
              <ActionForm action={updateClient.bind(null, c.id)}>
                <ClientFields c={c} />
                <div className="mt-6 flex justify-end"><SubmitButton>Enregistrer</SubmitButton></div>
              </ActionForm>
            </Modal>
            <ActionButton size="md" variant="danger" action={deleteClient.bind(null, c.id)} confirm={{ title: `Supprimer ${c.company} ?`, body: "Tous ses projets, devis, sites et historiques seront supprimés définitivement.", confirmLabel: "Supprimer", danger: true }}><Trash2 className="h-3.5 w-3.5" />Supprimer</ActionButton>
            <ActionButton size="md" action={startIntakeForClient.bind(null, c.id)}><Link2 className="h-3.5 w-3.5" />Formulaire de collecte</ActionButton>
            <LinkButton variant="primary" href={`/projets/nouveau?client=${c.id}`}><Plus className="h-4 w-4" />Nouveau projet</LinkButton>
          </>
        }
      />
      <div className="grid gap-5 lg:grid-cols-[1fr_340px]">
        <div className="space-y-5">
          <Panel title="Projets" padded={false} actions={<span className="text-[12.5px] text-mute">{c.projects.length}</span>}>
            {c.projects.length === 0 ? (
              <EmptyState title="Aucun projet" description="Créez un projet pour ce client." action={<LinkButton href={`/projets/nouveau?client=${c.id}`} variant="primary" size="sm"><Plus className="h-3.5 w-3.5" />Nouveau projet</LinkButton>} />
            ) : (
              <table className="tbl"><thead><tr><th>Projet</th><th>Pack</th><th>Statut</th><th className="num">Montant</th><th>Créé</th></tr></thead><tbody>
                {c.projects.map((p) => { const s = projectStatus(p.status); return (
                  <tr key={p.id}><td><Link href={`/projets/${p.id}`} className="font-medium hover:underline">{p.name}</Link></td><td>{p.pack?.name ?? "—"}</td><td><Badge tone={s.tone}>{s.label}</Badge></td><td className="num">{euros(projectTotals(p, settings).oneTimeTotal)}</td><td className="text-mute">{fmtDate(p.createdAt)}</td></tr>
                ); })}
              </tbody></table>
            )}
          </Panel>
          <Panel title="Devis" padded={false}>
            {quotes.length === 0 ? <p className="px-5 py-6 text-[13px] text-mute">Aucun devis.</p> : (
              <table className="tbl"><thead><tr><th>Numéro</th><th>Projet</th><th>Statut</th><th className="num">Total</th><th>Date</th></tr></thead><tbody>
                {quotes.map((q) => { const s = quoteStatus(q.status); const t = asRecord(q.totals); return (
                  <tr key={q.id}><td><Link className="font-medium hover:underline" href={`/devis/${q.id}`}>{q.number}</Link></td><td>{q.projectName}</td><td><Badge tone={s.tone}>{s.label}</Badge></td><td className="num">{euros(Number(t.oneTimeTotalTTC ?? 0))}</td><td className="text-mute">{fmtDate(q.issuedAt)}</td></tr>
                ); })}
              </tbody></table>
            )}
          </Panel>
          <Panel title="Historique">
            {c.activities.length === 0 ? <p className="text-[13px] text-mute">Aucune activité.</p> : (
              <ol className="relative space-y-3 border-l border-line pl-4">
                {c.activities.map((a) => (
                  <li key={a.id} className="text-[13px]"><span className="absolute -left-[4.5px] mt-1.5 h-2 w-2 rounded-full bg-line" /><span>{a.message}</span><span className="ml-2 text-[12px] text-mute">{relTime(a.createdAt)}</span></li>
                ))}
              </ol>
            )}
          </Panel>
        </div>
        <div className="space-y-5">
          <Panel title="Coordonnées">
            <ul className="space-y-2.5 text-[13.5px]">
              {c.phone && <li className="flex items-center gap-2.5"><Phone className="h-3.5 w-3.5 text-mute" /><a href={`tel:${c.phone}`} className="hover:underline">{c.phone}</a></li>}
              {c.email && <li className="flex items-center gap-2.5"><Mail className="h-3.5 w-3.5 text-mute" /><a href={`mailto:${c.email}`} className="hover:underline">{c.email}</a></li>}
              {(c.address || c.city) && <li className="flex items-start gap-2.5"><MapPin className="mt-0.5 h-3.5 w-3.5 text-mute" />{[c.address, [c.postalCode, c.city].filter(Boolean).join(" ")].filter(Boolean).join(", ")}</li>}
              {c.website && <li className="flex items-center gap-2.5"><Globe className="h-3.5 w-3.5 text-mute" /><a href={c.website} target="_blank" rel="noreferrer" className="truncate hover:underline">{c.website}</a></li>}
              {!c.phone && !c.email && !c.address && <li className="text-mute">Aucune coordonnée.</li>}
            </ul>
            {socials.length > 0 && <div className="mt-4 flex flex-wrap gap-1.5">{socials.map(([k, v]) => <a key={k} href={String(v)} target="_blank" rel="noreferrer" className="rounded-full border border-line px-2.5 py-0.5 text-[12px] capitalize hover:bg-hover">{k}</a>)}</div>}
          </Panel>
          <Panel title="Synthèse">
            <dl>
              <KV k="Montant total des projets" v={euros(totalProjects)} />
              <KV k="Encaissé" v={euros(paid)} />
              <KV k="Abonnements actifs" v={c.subscriptions.length ? `${c.subscriptions.length} · ${euros(c.subscriptions.reduce((a, s) => a + (s.interval === "YEARLY" ? Math.round(s.price / 12) : s.price), 0))}/mois` : "—"} />
              <KV k="Commandes NFC" v={c.nfcOrders.length || "—"} />
              <KV k="Client depuis" v={fmtDate(c.createdAt)} />
            </dl>
          </Panel>
          {c.notes && <Panel title="Notes"><p className="whitespace-pre-wrap text-[13.5px] text-ink-2">{c.notes}</p></Panel>}
        </div>
      </div>
    </>
  );
}
