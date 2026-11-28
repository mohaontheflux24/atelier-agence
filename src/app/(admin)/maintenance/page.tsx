import Link from "next/link";
import { Plus, Pencil, RefreshCw } from "lucide-react";
import { db } from "@/lib/db";
import { PageHeader, Panel, EmptyState, Notice } from "@/components/ui/page";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { ActionButton, ActionForm, SubmitButton } from "@/components/ui/action-form";
import { Field, Input, MoneyInput, Select, Textarea, Toggle } from "@/components/ui/fields";
import { savePlan, createSubscription, setSubscriptionStatus, recordRenewal } from "@/app/actions/services";
import { euros } from "@/lib/money";
import { asArray, cn, fmtDate } from "@/lib/utils";

export const metadata = { title: "Maintenance & abonnements" };

export default async function MaintenancePage() {
  const [plans, subs, clients, projects] = await Promise.all([
    db.subscriptionPlan.findMany({ orderBy: { sortOrder: "asc" }, include: { _count: { select: { subscriptions: { where: { status: "ACTIVE" } } } } } }),
    db.subscription.findMany({ include: { client: true, project: true }, orderBy: [{ status: "asc" }, { renewalDate: "asc" }] }),
    db.client.findMany({ orderBy: { company: "asc" }, select: { id: true, company: true } }),
    db.project.findMany({ select: { id: true, name: true }, orderBy: { createdAt: "desc" } }),
  ]);
  const active = subs.filter((s) => s.status === "ACTIVE");
  const mrr = active.reduce((a, s) => a + (s.interval === "YEARLY" ? Math.round(s.price / 12) : s.price), 0);
  const soon = active.filter((s) => s.renewalDate.getTime() < Date.now() + 30 * 86400000);
  return (
    <>
      <PageHeader title="Maintenance & abonnements" description="Revenus récurrents : hébergement, maintenance, mises à jour, support, SEO mensuel."
        actions={<Modal size="lg" title="Nouvel abonnement" trigger={<Button variant="primary"><Plus className="h-4 w-4" />Nouvel abonnement</Button>}>
          <ActionForm action={createSubscription} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Client *"><Select name="clientId" required defaultValue=""><option value="">Choisir…</option>{clients.map((c) => <option key={c.id} value={c.id}>{c.company}</option>)}</Select></Field>
              <Field label="Projet"><Select name="projectId"><option value="">—</option>{projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</Select></Field>
              <Field label="Formule"><Select name="planId"><option value="">Personnalisée</option>{plans.filter((p) => p.active).map((p) => <option key={p.id} value={p.id}>{p.name} — {euros(p.price)}/{p.interval === "YEARLY" ? "an" : "mois"}</option>)}</Select></Field>
              <Field label="Nom (si personnalisée)"><Input name="name" /></Field>
              <Field label="Prix (vide = prix de la formule)"><Input name="price" inputMode="decimal" /></Field>
              <Field label="Périodicité"><Select name="interval" defaultValue=""><option value="">Celle de la formule</option><option value="MONTHLY">Mensuelle</option><option value="YEARLY">Annuelle</option></Select></Field>
              <Field label="Date de début"><Input name="startDate" type="date" /></Field>
            </div>
            <Field label="Notes"><Textarea name="notes" rows={2} /></Field>
            <div className="flex justify-end"><SubmitButton>Créer</SubmitButton></div>
          </ActionForm>
        </Modal>} />
      <div className="mb-5 grid grid-cols-2 gap-3 md:grid-cols-4">
        {[["Revenu mensuel récurrent", `${euros(mrr)}/mois`], ["Revenu annuel projeté", euros(mrr * 12)], ["Abonnements actifs", active.length], ["Renouvellements sous 30 j", soon.length]].map(([l, v]) => <div key={l as string} className="rounded-xl border border-line bg-white px-4 py-3"><div className="text-[12.5px] text-mute">{l}</div><div className="mt-0.5 text-[19px] font-semibold tnum">{v}</div></div>)}
      </div>
      <div className="mb-5"><Notice tone="info" title="Aucun prélèvement automatique">Les échéances sont encaissées manuellement (bouton « Encaisser »). L&apos;architecture est prête pour Stripe (champ d&apos;abonnement Stripe, STRIPE_SECRET_KEY) mais l&apos;intégration de paiement n&apos;est pas activée.</Notice></div>
      <div className="grid gap-5 lg:grid-cols-[1fr_340px]">
        <Panel title="Abonnements" padded={false}>
          {subs.length === 0 ? <EmptyState title="Aucun abonnement" description="Proposez la maintenance ou l'hébergement après la mise en ligne." /> : (
            <div className="overflow-x-auto"><table className="tbl"><thead><tr><th>Client</th><th>Abonnement</th><th className="num">Prix</th><th>Début</th><th>Renouvellement</th><th>Statut</th><th></th></tr></thead><tbody>
              {subs.map((s) => { const late = s.status === "ACTIVE" && s.renewalDate < new Date(); return (
                <tr key={s.id}><td><Link href={`/clients/${s.clientId}`} className="font-medium hover:underline">{s.client.company}</Link>{s.project && <div className="text-[12px] text-mute">{s.project.name}</div>}</td><td>{s.name}</td><td className="num">{euros(s.price)}/{s.interval === "YEARLY" ? "an" : "mois"}</td><td className="text-mute">{fmtDate(s.startDate)}</td><td className={cn(late ? "font-medium text-danger" : "text-ink-2")}>{fmtDate(s.renewalDate)}{late && " (échue)"}</td><td><Badge tone={s.status === "ACTIVE" ? "success" : s.status === "PAUSED" ? "warn" : "neutral"}>{s.status === "ACTIVE" ? "Actif" : s.status === "PAUSED" ? "En pause" : "Résilié"}</Badge></td>
                  <td className="whitespace-nowrap text-right">{s.status === "ACTIVE" && <ActionButton action={recordRenewal.bind(null, s.id)} confirm={{ title: `Encaisser ${euros(s.price)} ?`, body: "Un paiement est enregistré et la date de renouvellement avancée." }}><RefreshCw className="h-3.5 w-3.5" />Encaisser</ActionButton>} {s.status === "ACTIVE" ? <ActionButton variant="ghost" action={setSubscriptionStatus.bind(null, s.id, "PAUSED")}>Pause</ActionButton> : s.status === "PAUSED" ? <ActionButton variant="ghost" action={setSubscriptionStatus.bind(null, s.id, "ACTIVE")}>Réactiver</ActionButton> : null} {s.status !== "CANCELLED" && <ActionButton variant="ghost" action={setSubscriptionStatus.bind(null, s.id, "CANCELLED")} confirm="Résilier cet abonnement ?">Résilier</ActionButton>}</td></tr>
              ); })}
            </tbody></table></div>
          )}
        </Panel>
        <Panel title="Formules" actions={<Modal title="Nouvelle formule" trigger={<Button size="sm"><Plus className="h-3.5 w-3.5" />Formule</Button>}><PlanForm id={null} /></Modal>}>
          <ul className="space-y-3">{plans.map((p) => (
            <li key={p.id} className="rounded-lg border border-line p-3">
              <div className="flex items-start justify-between gap-2"><div><div className="text-[13.5px] font-medium">{p.name}{!p.active && <span className="ml-2 text-[11px] text-mute">(inactive)</span>}</div><div className="text-[13px] tnum">{euros(p.price)}/{p.interval === "YEARLY" ? "an" : "mois"} · {p._count.subscriptions} actif(s)</div></div><Modal title={`Modifier ${p.name}`} trigger={<Button size="icon" variant="ghost"><Pencil className="h-3.5 w-3.5" /></Button>}><PlanForm id={p.id} p={p} /></Modal></div>
              <ul className="mt-1.5 text-[12px] text-mute">{asArray<string>(p.content).map((c) => <li key={c}>· {c}</li>)}</ul>
            </li>
          ))}</ul>
        </Panel>
      </div>
    </>
  );
}

function PlanForm({ id, p }: { id: string | null; p?: { name: string; description: string; price: number; interval: string; content: unknown; active: boolean } }) {
  return (
    <ActionForm action={savePlan.bind(null, id)} className="space-y-3">
      <Field label="Nom"><Input name="name" defaultValue={p?.name} required /></Field>
      <div className="grid grid-cols-2 gap-3"><Field label="Prix"><MoneyInput name="price" defaultValue={p?.price ?? 0} /></Field><Field label="Périodicité"><Select name="interval" defaultValue={p?.interval ?? "MONTHLY"}><option value="MONTHLY">Mensuelle</option><option value="YEARLY">Annuelle</option></Select></Field></div>
      <Field label="Description"><Input name="description" defaultValue={p?.description} /></Field>
      <Field label="Contenu (un élément par ligne)"><Textarea name="content" rows={5} defaultValue={asArray<string>(p?.content).join("\n")} /></Field>
      <Toggle name="active" defaultChecked={p?.active ?? true} label="Active" />
      <SubmitButton>Enregistrer</SubmitButton>
    </ActionForm>
  );
}
