import Link from "next/link";
import { Nfc, Plus, Pencil, Trash2, ExternalLink, FilePlus2 } from "lucide-react";
import { db } from "@/lib/db";
import { NFC_TYPES, nfcStatus } from "@/lib/constants";
import { PageHeader, Panel, EmptyState, KV, Notice } from "@/components/ui/page";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { ActionButton, ActionForm, SubmitButton } from "@/components/ui/action-form";
import { Field, Input, MoneyInput, Select, Textarea, Toggle } from "@/components/ui/fields";
import { NfcPlateArt } from "@/components/commercial/nfc-art";
import { createNfcOrder, updateNfcOrder, setNfcStatus, deleteNfcOrder, saveNfcProduct, addNfcToProject } from "@/app/actions/services";
import { euros } from "@/lib/money";
import { fileUrl } from "@/lib/storage";
import { cn, fmtDate } from "@/lib/utils";

export const metadata = { title: "Plaques NFC" };
const FLOW = ["DRAFT", "CONFIGURED", "TESTED", "PREPARED", "SHIPPED", "DELIVERED"];

export default async function NfcPage({ searchParams }: { searchParams: Promise<{ order?: string; client?: string; project?: string; tab?: string }> }) {
  const { order, client, project, tab = "orders" } = await searchParams;
  const [orders, products, clients, projects] = await Promise.all([
    db.nfcOrder.findMany({ include: { client: true, project: true, product: true }, orderBy: { createdAt: "desc" } }),
    db.nfcProduct.findMany({ orderBy: { sortOrder: "asc" } }),
    db.client.findMany({ orderBy: { company: "asc" }, select: { id: true, company: true } }),
    db.project.findMany({ where: { status: { not: "CANCELLED" } }, select: { id: true, name: true, clientId: true, gbp: { select: { reviewUrl: true } } }, orderBy: { createdAt: "desc" } }),
  ]);
  const sel = orders.find((o) => o.id === order);
  const prefillReview = project ? projects.find((p) => p.id === project)?.gbp?.reviewUrl ?? "" : "";
  return (
    <>
      <PageHeader title="Plaques NFC" description="Commandes de plaques d'avis : personnalisation, lien, test, préparation et livraison."
        actions={<Modal size="lg" title="Nouvelle commande NFC" trigger={<Button variant="primary"><Plus className="h-4 w-4" />Nouvelle commande</Button>}>
          <ActionForm action={createNfcOrder} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Client *"><Select name="clientId" defaultValue={client ?? ""} required><option value="">Choisir…</option>{clients.map((c) => <option key={c.id} value={c.id}>{c.company}</option>)}</Select></Field>
              <Field label="Projet"><Select name="projectId" defaultValue={project ?? ""}><option value="">—</option>{projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</Select></Field>
              <Field label="Produit"><Select name="productId">{products.filter((p) => p.active).map((p) => <option key={p.id} value={p.id}>{p.name} — {euros(p.price)}</option>)}</Select></Field>
              <Field label="Quantité"><Input name="quantity" type="number" min={1} defaultValue={1} /></Field>
              <Field label="Modèle / finition"><Input name="model" placeholder="Plaque noire mate, logo doré" /></Field>
              <Field label="Couleur"><Input name="color" /></Field>
            </div>
            <Field label="Texte personnalisé"><Input name="customText" placeholder="Votre avis compte !" /></Field>
            <Field label="Logo à imprimer"><Input name="logo" type="file" accept="image/*" className="py-1.5" /></Field>
            <Field label="Lien d'avis Google" hint="Repris de la fiche Google du projet si renseigné"><Input name="reviewUrl" defaultValue={prefillReview} placeholder="https://g.page/r/…/review" /></Field>
            <div className="grid gap-4 sm:grid-cols-3">
              <Field label="Livraison"><MoneyInput name="shippingFee" defaultValue={0} /></Field>
              <Field label="Personnalisation"><MoneyInput name="customizationFee" defaultValue={0} /></Field>
              <Field label="Installation"><MoneyInput name="installationFee" defaultValue={0} /></Field>
            </div>
            <Field label="Notes"><Textarea name="notes" rows={2} /></Field>
            <div className="flex justify-end"><SubmitButton>Créer la commande</SubmitButton></div>
          </ActionForm>
        </Modal>} />
      <nav className="mb-5 flex gap-1 border-b border-line">
        {[["orders", "Commandes"], ["catalog", "Catalogue"]].map(([k, l]) => <Link key={k} href={`?tab=${k}`} className={cn("relative px-3 pb-2.5 text-[13.5px]", tab === k ? "font-medium after:absolute after:inset-x-2 after:-bottom-px after:h-[2px] after:bg-ink" : "text-mute hover:text-ink")}>{l}</Link>)}
      </nav>
      {tab === "catalog" ? (
        <Panel title="Catalogue de produits NFC" padded={false} actions={<Modal title="Nouveau produit" trigger={<Button size="sm"><Plus className="h-3.5 w-3.5" />Produit</Button>}><ProductForm id={null} /></Modal>}>
          <table className="tbl"><thead><tr><th>Produit</th><th>Type</th><th className="num">Prix</th><th className="num">Coût</th><th className="num">Marge</th><th>Qté</th><th>Statut</th><th></th></tr></thead><tbody>
            {products.map((p) => <tr key={p.id}><td className="font-medium">{p.name}<div className="text-[12px] font-normal text-mute">{p.description}</div></td><td>{NFC_TYPES.find((t) => t.key === p.type)?.label}</td><td className="num">{euros(p.price)}</td><td className="num text-mute">{euros(p.unitCost)}</td><td className="num">{euros(p.price - p.unitCost)}</td><td className="tnum">{p.quantity}</td><td>{p.active ? <Badge tone="success">Actif</Badge> : <Badge>Inactif</Badge>}</td><td className="text-right"><Modal title={`Modifier ${p.name}`} trigger={<Button size="sm" variant="ghost"><Pencil className="h-3.5 w-3.5" /></Button>}><ProductForm id={p.id} p={p} /></Modal></td></tr>)}
          </tbody></table>
        </Panel>
      ) : (
        <div className={cn("grid gap-5", sel && "lg:grid-cols-[1fr_400px]")}>
          <div className="overflow-hidden rounded-xl border border-line bg-panel">
            {orders.length === 0 ? <EmptyState icon={<Nfc className="h-5 w-5" />} title="Aucune commande" description="Créez une commande de plaque NFC pour un client (souvent avec le Pack visibilité Google + NFC)." /> : (
              <table className="tbl"><thead><tr><th>Client</th><th>Produit</th><th>Lien</th><th>Statut</th><th className="num">Total</th><th>Créée</th></tr></thead><tbody>
                {orders.map((o) => { const s = nfcStatus(o.status); return (
                  <tr key={o.id} className={cn(sel?.id === o.id && "bg-accent-soft/40")}><td><Link href={`?order=${o.id}`} className="font-medium hover:underline">{o.client.company}</Link><div className="text-[12px] text-mute">{o.project?.name ?? "—"}</div></td><td>{o.model || o.product?.name}{o.quantity > 1 && ` × ${o.quantity}`}</td><td>{o.targetUrl ? <span className="text-success">Défini</span> : <span className="text-warn">Manquant</span>}</td><td><Badge tone={s.tone}>{s.label}</Badge></td><td className="num">{euros(o.unitPrice * o.quantity + o.shippingFee + o.customizationFee + o.installationFee)}</td><td className="text-mute">{fmtDate(o.createdAt)}</td></tr>
                ); })}
              </tbody></table>
            )}
          </div>
          {sel && (
            <div className="space-y-5">
              <Panel title={sel.client.company} description={sel.project?.name} actions={<Link href="/nfc" className="text-[12.5px] text-mute hover:text-ink">Fermer</Link>}>
                <div className="flex items-center gap-4">
                  {sel.logoPath ? <img src={fileUrl(sel.logoPath)} alt="" className="h-16 w-16 rounded-lg border border-line object-contain p-1" /> : <NfcPlateArt className="w-28" />}
                  <div><Badge tone={nfcStatus(sel.status).tone}>{nfcStatus(sel.status).label}</Badge>{sel.testedAt && <div className="mt-1 text-[12px] text-mute">Testée le {fmtDate(sel.testedAt, true)}{sel.testNote ? ` — ${sel.testNote}` : ""}</div>}</div>
                </div>
                <ol className="mt-5 flex gap-1">{FLOW.map((k, i) => <li key={k} className={cn("h-1.5 flex-1 rounded-full", FLOW.indexOf(sel.status) >= i ? "bg-accent" : "bg-line")} title={nfcStatus(k).label} />)}</ol>
                <div className="mt-4 flex flex-wrap gap-1.5">
                  {sel.status === "DRAFT" && <ActionButton action={setNfcStatus.bind(null, sel.id, "CONFIGURED")}>Lien configuré</ActionButton>}
                  {sel.status === "CONFIGURED" && (
                    <Modal size="sm" title="Test de fonctionnement" trigger={<Button size="sm" variant="primary">Marquer testée</Button>}>
                      <ActionForm action={setNfcStatus.bind(null, sel.id, "TESTED")} className="space-y-3"><p className="text-[13px] text-ink-2">Approchez un iPhone et un Android : la page d&apos;avis doit s&apos;ouvrir.</p><Field label="Résultat du test"><Input name="testNote" defaultValue="OK iPhone + Android" /></Field><SubmitButton>Valider le test</SubmitButton></ActionForm>
                    </Modal>
                  )}
                  {sel.status === "TESTED" && <ActionButton variant="primary" action={setNfcStatus.bind(null, sel.id, "PREPARED")}>Marquer préparée</ActionButton>}
                  {sel.status === "PREPARED" && <ActionButton variant="primary" action={setNfcStatus.bind(null, sel.id, "SHIPPED")}>Marquer expédiée</ActionButton>}
                  {sel.status === "SHIPPED" && <ActionButton variant="primary" action={setNfcStatus.bind(null, sel.id, "DELIVERED")}>Marquer livrée</ActionButton>}
                  {sel.status !== "CANCELLED" && sel.status !== "DELIVERED" && <ActionButton action={setNfcStatus.bind(null, sel.id, "CANCELLED")} confirm="Annuler cette commande ?">Annuler</ActionButton>}
                  {sel.projectId && <ActionButton action={addNfcToProject.bind(null, sel.id)}><FilePlus2 className="h-3.5 w-3.5" />Ajouter au devis du projet</ActionButton>}
                </div>
                {sel.targetUrl && <a href={sel.targetUrl} target="_blank" rel="noreferrer" className="mt-4 inline-flex items-center gap-1 break-all text-[12.5px] text-accent hover:underline"><ExternalLink className="h-3 w-3 shrink-0" />{sel.targetUrl}</a>}
                {!sel.targetUrl && <div className="mt-4"><Notice tone="warn">Lien NFC non défini : renseignez le lien d&apos;avis ci-dessous.</Notice></div>}
                <dl className="mt-4"><KV k="Prix unitaire" v={euros(sel.unitPrice)} /><KV k="Frais" v={euros(sel.shippingFee + sel.customizationFee + sel.installationFee)} /><KV k="Total" v={euros(sel.unitPrice * sel.quantity + sel.shippingFee + sel.customizationFee + sel.installationFee)} /></dl>
              </Panel>
              <Panel title="Personnalisation & lien">
                <ActionForm action={updateNfcOrder.bind(null, sel.id)} className="space-y-3">
                  <div className="grid grid-cols-2 gap-3"><Field label="Modèle"><Input name="model" defaultValue={sel.model} /></Field><Field label="Couleur"><Input name="color" defaultValue={sel.color} /></Field></div>
                  <Field label="Texte"><Input name="customText" defaultValue={sel.customText} /></Field>
                  <Field label="Lien d'avis Google"><Input name="reviewUrl" defaultValue={sel.reviewUrl} /></Field>
                  <Field label="Lien encodé dans la puce" hint="Généralement le lien d'avis"><Input name="targetUrl" defaultValue={sel.targetUrl} /></Field>
                  <div className="grid grid-cols-2 gap-3"><Field label="Quantité"><Input name="quantity" type="number" min={1} defaultValue={sel.quantity} /></Field><Field label="Prix unitaire"><MoneyInput name="unitPrice" defaultValue={sel.unitPrice} /></Field></div>
                  <div className="grid grid-cols-3 gap-2"><Field label="Livraison"><MoneyInput name="shippingFee" defaultValue={sel.shippingFee} /></Field><Field label="Perso."><MoneyInput name="customizationFee" defaultValue={sel.customizationFee} /></Field><Field label="Install."><MoneyInput name="installationFee" defaultValue={sel.installationFee} /></Field></div>
                  <Field label="N° de suivi"><Input name="trackingNumber" defaultValue={sel.trackingNumber} /></Field>
                  <Field label="Notes"><Textarea name="notes" rows={2} defaultValue={sel.notes} /></Field>
                  <SubmitButton size="sm">Enregistrer</SubmitButton>
                </ActionForm>
              </Panel>
              <ActionButton variant="danger" action={deleteNfcOrder.bind(null, sel.id)} confirm={{ title: "Supprimer cette commande ?", danger: true, confirmLabel: "Supprimer" }}><Trash2 className="h-3.5 w-3.5" />Supprimer</ActionButton>
            </div>
          )}
        </div>
      )}
    </>
  );
}

function ProductForm({ id, p }: { id: string | null; p?: { name: string; type: string; description: string; price: number; unitCost: number; quantity: number; active: boolean } }) {
  return (
    <ActionForm action={saveNfcProduct.bind(null, id)} className="space-y-3">
      <Field label="Nom"><Input name="name" defaultValue={p?.name} required /></Field>
      <div className="grid grid-cols-2 gap-3"><Field label="Type"><Select name="type" defaultValue={p?.type ?? "PLATE"}>{NFC_TYPES.map((t) => <option key={t.key} value={t.key}>{t.label}</option>)}</Select></Field><Field label="Quantité (pack)"><Input name="quantity" type="number" min={1} defaultValue={p?.quantity ?? 1} /></Field></div>
      <div className="grid grid-cols-2 gap-3"><Field label="Prix de vente"><MoneyInput name="price" defaultValue={p?.price ?? 0} /></Field><Field label="Coût d'achat"><MoneyInput name="unitCost" defaultValue={p?.unitCost ?? 0} /></Field></div>
      <Field label="Description"><Input name="description" defaultValue={p?.description} /></Field>
      <Toggle name="active" defaultChecked={p?.active ?? true} label="Actif" />
      <SubmitButton>Enregistrer</SubmitButton>
    </ActionForm>
  );
}
