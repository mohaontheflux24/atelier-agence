import Link from "next/link";
import { Plus, Download, Trash2, FileText } from "lucide-react";
import { db } from "@/lib/db";
import { EXPENSE_CATEGORIES, PAYMENT_STATUSES, PAYMENT_TYPES } from "@/lib/constants";
import { PageHeader, Panel, EmptyState } from "@/components/ui/page";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { ActionButton, ActionForm, SubmitButton } from "@/components/ui/action-form";
import { Field, Input, Select } from "@/components/ui/fields";
import { HBars } from "@/components/charts/bar-chart";
import { recordPayment, setPaymentStatus, createInvoiceFromQuote, setInvoiceStatus, createExpense, deleteExpense } from "@/app/actions/services";
import { euros } from "@/lib/money";
import { asRecord, cn, fmtDate } from "@/lib/utils";
import { getSettings } from "@/lib/queries";

export const metadata = { title: "Facturation" };

export default async function BillingPage({ searchParams }: { searchParams: Promise<{ project?: string; tab?: string }> }) {
  const { project, tab = "payments" } = await searchParams;
  const s = await getSettings();
  const [payments, invoices, expenses, clients, projects, acceptedQuotes, soldOptions, subs] = await Promise.all([
    db.payment.findMany({ where: project ? { projectId: project } : {}, include: { client: true, project: { include: { pack: true } } }, orderBy: { date: "desc" } }),
    db.invoice.findMany({ where: project ? { projectId: project } : {}, include: { client: true, payments: { where: { status: "RECEIVED" } } }, orderBy: { issuedAt: "desc" } }),
    db.expense.findMany({ orderBy: { date: "desc" }, include: { project: true } }),
    db.client.findMany({ orderBy: { company: "asc" }, select: { id: true, company: true } }),
    db.project.findMany({ select: { id: true, name: true, client: { select: { company: true } } }, orderBy: { createdAt: "desc" } }),
    db.quote.findMany({ where: { status: "ACCEPTED" }, include: { project: { include: { client: true } }, invoices: true }, orderBy: { issuedAt: "desc" } }),
    db.projectOption.findMany({ where: { project: { quotes: { some: { status: "ACCEPTED" } } } } }),
    db.subscription.findMany({ where: { status: "ACTIVE" } }),
  ]);
  const received = payments.filter((p) => p.status === "RECEIVED");
  const revenue = received.reduce((a, p) => a + p.amount, 0);
  const pending = payments.filter((p) => p.status === "PENDING").reduce((a, p) => a + p.amount, 0);
  const unpaid = invoices.filter((i) => ["ISSUED", "PARTIAL"].includes(i.status)).reduce((a, i) => a + Math.max(0, i.total - i.payments.reduce((x, p) => x + p.amount, 0)), 0);
  const totalExpenses = expenses.reduce((a, e) => a + e.amount, 0);
  const recurring = received.filter((p) => p.type === "RECURRING").reduce((a, p) => a + p.amount, 0);
  const mrr = subs.reduce((a, x) => a + (x.interval === "YEARLY" ? Math.round(x.price / 12) : x.price), 0);
  const byPack = new Map<string, number>();
  received.filter((p) => p.type !== "RECURRING").forEach((p) => { const k = p.project?.pack?.name ?? "Hors projet"; byPack.set(k, (byPack.get(k) ?? 0) + p.amount); });
  const byOption = new Map<string, number>();
  soldOptions.forEach((o) => byOption.set(o.name, (byOption.get(o.name) ?? 0) + o.unitPrice * o.quantity));
  const quotesTotal = acceptedQuotes.reduce((a, q) => a + Number(asRecord(q.totals).oneTimeTotalTTC ?? 0), 0);

  const TABS = [["payments", "Paiements"], ["invoices", "Factures"], ["quotes", "Devis acceptés"], ["expenses", "Dépenses"]];
  return (
    <>
      <PageHeader title="Facturation" description={project ? `Filtré sur un projet · ` : "Suivi financier : encaissements, factures, impayés, dépenses et marge."}
        actions={<>
          {project && <Link href="/facturation" className="text-[13px] text-mute hover:text-ink">Retirer le filtre</Link>}
          <Modal title="Enregistrer un paiement" trigger={<Button variant="primary"><Plus className="h-4 w-4" />Paiement</Button>}>
            <ActionForm action={recordPayment} className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Projet"><Select name="projectId" defaultValue={project ?? ""}><option value="">—</option>{projects.map((p) => <option key={p.id} value={p.id}>{p.name} — {p.client.company}</option>)}</Select></Field>
                <Field label="Client (si hors projet)"><Select name="clientId" defaultValue=""><option value="">—</option>{clients.map((c) => <option key={c.id} value={c.id}>{c.company}</option>)}</Select></Field>
                <Field label="Montant (€)"><Input name="amount" inputMode="decimal" required /></Field>
                <Field label="Type"><Select name="type">{PAYMENT_TYPES.map((t) => <option key={t.key} value={t.key}>{t.label}</option>)}</Select></Field>
                <Field label="Statut"><Select name="status">{PAYMENT_STATUSES.map((t) => <option key={t.key} value={t.key}>{t.label}</option>)}</Select></Field>
                <Field label="Moyen"><Select name="method"><option>Virement</option><option>Carte bancaire</option><option>Espèces</option><option>Chèque</option><option>Autre</option></Select></Field>
                <Field label="Date"><Input name="date" type="date" /></Field>
                <Field label="Facture liée"><Select name="invoiceId"><option value="">—</option>{invoices.filter((i) => i.status !== "PAID").map((i) => <option key={i.id} value={i.id}>{i.number} — {euros(i.total)}</option>)}</Select></Field>
              </div>
              <Field label="Notes"><Input name="notes" /></Field>
              <div className="flex justify-end"><SubmitButton>Enregistrer</SubmitButton></div>
            </ActionForm>
          </Modal>
        </>} />

      <section className="mb-5 grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-line bg-line md:grid-cols-3 xl:grid-cols-6">
        {[["Chiffre d'affaires encaissé", euros(revenue)], ["Dont récurrent", euros(recurring)], ["En attente", euros(pending)], ["Impayés (factures)", euros(unpaid)], ["Dépenses", euros(totalExpenses)], ["Marge estimée", euros(revenue - totalExpenses)]].map(([l, v]) => <div key={l} className="bg-white p-4"><div className="text-[12px] text-mute">{l}</div><div className="mt-1 text-[18px] font-semibold tracking-[-0.02em] tnum">{v}</div></div>)}
      </section>
      <div className="mb-6 grid gap-5 lg:grid-cols-3">
        <Panel title="Encaissé par pack">{byPack.size ? <HBars unit="eur" data={[...byPack].map(([label, value]) => ({ label, value })).sort((a, b) => b.value - a.value)} /> : <p className="text-[13px] text-mute">Aucun encaissement.</p>}</Panel>
        <Panel title="Options vendues" description="Projets avec devis accepté">{byOption.size ? <HBars unit="eur" data={[...byOption].map(([label, value]) => ({ label, value })).sort((a, b) => b.value - a.value).slice(0, 8)} /> : <p className="text-[13px] text-mute">Aucune option vendue.</p>}</Panel>
        <Panel title="Récurrent"><div className="text-[24px] font-semibold tnum">{euros(mrr)}<span className="text-[13px] font-normal text-mute">/mois</span></div><p className="mt-1 text-[12.5px] text-mute">{subs.length} abonnement(s) actif(s) · {euros(mrr * 12)} projetés sur 12 mois</p><p className="mt-3 text-[12.5px] text-mute">Devis acceptés : {euros(quotesTotal)}</p></Panel>
      </div>

      <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-line">
        <nav className="flex gap-1">{TABS.map(([k, l]) => <Link key={k} href={`?tab=${k}${project ? `&project=${project}` : ""}`} className={cn("relative px-3 pb-2.5 text-[13.5px]", tab === k ? "font-medium after:absolute after:inset-x-2 after:-bottom-px after:h-[2px] after:bg-ink" : "text-mute hover:text-ink")}>{l}</Link>)}</nav>
        <div className="flex gap-3 pb-2 text-[12.5px]">{[["payments", "Paiements"], ["invoices", "Factures"], ["expenses", "Dépenses"], ["clients", "Clients"]].map(([k, l]) => <a key={k} href={`/api/export/csv?type=${k}`} className="inline-flex items-center gap-1 text-mute hover:text-ink"><Download className="h-3 w-3" />{l}</a>)}</div>
      </div>

      {tab === "payments" && (
        <div className="overflow-hidden rounded-xl border border-line bg-panel">{payments.length === 0 ? <EmptyState title="Aucun paiement" description="Enregistrez acomptes, soldes et paiements d'abonnement." /> : (
          <div className="overflow-x-auto"><table className="tbl"><thead><tr><th>Date</th><th>Client</th><th>Projet</th><th>Type</th><th>Moyen</th><th className="num">Montant</th><th>Statut</th><th></th></tr></thead><tbody>
            {payments.map((p) => { const st = PAYMENT_STATUSES.find((x) => x.key === p.status)!; return (
              <tr key={p.id}><td className="text-mute">{fmtDate(p.date)}</td><td>{p.client.company}</td><td className="text-ink-2">{p.project?.name ?? "—"}</td><td>{PAYMENT_TYPES.find((t) => t.key === p.type)?.label}</td><td className="text-ink-2">{p.method || "—"}</td><td className="num font-medium">{euros(p.amount)}</td><td><Badge tone={st.tone}>{st.label}</Badge></td>
                <td className="whitespace-nowrap text-right">{p.status !== "RECEIVED" && <ActionButton variant="ghost" action={setPaymentStatus.bind(null, p.id, "RECEIVED")}>Reçu</ActionButton>}{p.status !== "CANCELLED" && <ActionButton variant="ghost" action={setPaymentStatus.bind(null, p.id, "CANCELLED")} confirm="Annuler ce paiement ?">Annuler</ActionButton>}</td></tr>
            ); })}
          </tbody></table></div>
        )}</div>
      )}

      {tab === "invoices" && (
        <div className="overflow-hidden rounded-xl border border-line bg-panel">{invoices.length === 0 ? <EmptyState icon={<FileText className="h-5 w-5" />} title="Aucune facture" description="Créez une facture (complète, acompte ou solde) depuis un devis accepté — onglet « Devis acceptés »." /> : (
          <div className="overflow-x-auto"><table className="tbl"><thead><tr><th>Numéro</th><th>Client</th><th>Libellé</th><th className="num">Total</th><th className="num">Payé</th><th>Statut</th><th>Échéance</th><th></th></tr></thead><tbody>
            {invoices.map((i) => { const paid = i.payments.reduce((a, p) => a + p.amount, 0); return (
              <tr key={i.id}><td className="font-medium">{i.number}</td><td>{i.client.company}</td><td className="text-ink-2">{i.label}</td><td className="num">{euros(i.total)}</td><td className="num">{euros(paid)}</td><td><Badge tone={i.status === "PAID" ? "success" : i.status === "PARTIAL" ? "info" : i.status === "CANCELLED" ? "neutral" : "warn"}>{{ PAID: "Payée", PARTIAL: "Partielle", CANCELLED: "Annulée", ISSUED: "Émise", DRAFT: "Brouillon" }[i.status] ?? i.status}</Badge></td><td className={cn(i.dueAt && i.dueAt < new Date() && i.status !== "PAID" ? "text-danger" : "text-mute")}>{fmtDate(i.dueAt)}</td>
                <td className="whitespace-nowrap text-right"><a href={`/api/invoices/${i.id}/pdf`} target="_blank" className="mr-2 inline-flex items-center gap-1 text-[12.5px] hover:underline"><Download className="h-3 w-3" />PDF</a>{i.status !== "PAID" && i.status !== "CANCELLED" && <ActionButton variant="ghost" action={setInvoiceStatus.bind(null, i.id, "CANCELLED")} confirm="Annuler cette facture ?">Annuler</ActionButton>}</td></tr>
            ); })}
          </tbody></table></div>
        )}</div>
      )}

      {tab === "quotes" && (
        <div className="overflow-hidden rounded-xl border border-line bg-panel">{acceptedQuotes.length === 0 ? <EmptyState title="Aucun devis accepté" /> : (
          <table className="tbl"><thead><tr><th>Devis</th><th>Client</th><th className="num">Total</th><th className="num">Déjà facturé</th><th></th></tr></thead><tbody>
            {acceptedQuotes.map((q) => { const billed = q.invoices.filter((i) => i.status !== "CANCELLED").reduce((a, i) => a + i.total, 0); const total = Number(asRecord(q.totals).oneTimeTotalTTC ?? 0); return (
              <tr key={q.id}><td><Link href={`/devis/${q.id}`} className="font-medium hover:underline">{q.number}</Link></td><td>{q.project.client.company}</td><td className="num">{euros(total)}</td><td className="num">{euros(billed)}</td>
                <td className="text-right">{billed < total && (
                  <ActionForm action={createInvoiceFromQuote.bind(null, q.id)} className="inline-flex gap-1">
                    {billed === 0 && <SubmitButton size="sm" variant="secondary" name="kind" value="DEPOSIT">Acompte {s.depositPercent} %</SubmitButton>}
                    {billed === 0 ? <SubmitButton size="sm" variant="secondary" name="kind" value="FULL">Facture complète</SubmitButton> : <SubmitButton size="sm" variant="secondary" name="kind" value="BALANCE">Facture de solde</SubmitButton>}
                  </ActionForm>
                )}</td></tr>
            ); })}
          </tbody></table>
        )}</div>
      )}

      {tab === "expenses" && (
        <Panel title="Dépenses" padded={false} actions={<Modal title="Nouvelle dépense" trigger={<Button size="sm"><Plus className="h-3.5 w-3.5" />Dépense</Button>}>
          <ActionForm action={createExpense} className="space-y-3">
            <Field label="Libellé"><Input name="label" required placeholder="Ex : 10 plaques NFC" /></Field>
            <div className="grid grid-cols-2 gap-3"><Field label="Montant (€)"><Input name="amount" inputMode="decimal" required /></Field><Field label="Catégorie"><Select name="category">{EXPENSE_CATEGORIES.map((c) => <option key={c.key} value={c.key}>{c.label}</option>)}</Select></Field></div>
            <div className="grid grid-cols-2 gap-3"><Field label="Date"><Input name="date" type="date" /></Field><Field label="Projet"><Select name="projectId"><option value="">—</option>{projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</Select></Field></div>
            <SubmitButton>Enregistrer</SubmitButton>
          </ActionForm>
        </Modal>}>
          {expenses.length === 0 ? <p className="px-5 py-6 text-[13px] text-mute">Aucune dépense.</p> : (
            <table className="tbl"><thead><tr><th>Date</th><th>Libellé</th><th>Catégorie</th><th>Projet</th><th className="num">Montant</th><th></th></tr></thead><tbody>
              {expenses.map((e) => <tr key={e.id}><td className="text-mute">{fmtDate(e.date)}</td><td>{e.label}</td><td>{EXPENSE_CATEGORIES.find((c) => c.key === e.category)?.label}</td><td className="text-ink-2">{e.project?.name ?? "—"}</td><td className="num">{euros(e.amount)}</td><td className="text-right"><ActionButton variant="ghost" size="icon" action={deleteExpense.bind(null, e.id)} confirm="Supprimer cette dépense ?" title="Supprimer"><Trash2 className="h-3.5 w-3.5" /></ActionButton></td></tr>)}
            </tbody></table>
          )}
        </Panel>
      )}
    </>
  );
}
