import { ArrowDown, ArrowUp, Pencil, Plus, Trash2 } from "lucide-react";
import type { Option } from "@prisma/client";
import { db } from "@/lib/db";
import { BILLING_TYPES, billingShort, OPTION_CATEGORIES, optionCategory } from "@/lib/constants";
import { PageHeader } from "@/components/ui/page";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { ActionButton, ActionForm, SubmitButton } from "@/components/ui/action-form";
import { Field, Input, MoneyInput, Select, Textarea, Toggle } from "@/components/ui/fields";
import { createOption, deleteOption, moveOption, updateOption } from "@/app/actions/catalog";
import { euros } from "@/lib/money";
import { asArray } from "@/lib/utils";

export const metadata = { title: "Options supplémentaires" };

function OptionFields({ o }: { o?: Option }) {
  return (
    <div className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Nom" className="sm:col-span-2"><Input name="name" required defaultValue={o?.name} /></Field>
        <Field label="Catégorie"><Select name="category" defaultValue={o?.category ?? "DESIGN"}>{OPTION_CATEGORIES.map((c) => <option key={c.key} value={c.key}>{c.label}</option>)}</Select></Field>
        <Field label="Prix (0 = sur devis)"><MoneyInput name="price" defaultValue={o?.price ?? 0} /></Field>
        <Field label="Type de facturation"><Select name="billing" defaultValue={o?.billing ?? "ONE_TIME"}>{BILLING_TYPES.map((b) => <option key={b.key} value={b.key}>{b.label}</option>)}</Select></Field>
        <Field label="Durée (mois, facultatif)"><Input name="durationMonths" type="number" min={1} defaultValue={o?.durationMonths ?? ""} /></Field>
        <Field label="Unité (facultatif)" hint="page, photo, langue… active la quantité"><Input name="unit" defaultValue={o?.unit} /></Field>
      </div>
      <Field label="Description"><Textarea name="description" rows={2} defaultValue={o?.description} /></Field>
      <Field label="Prestations incluses (une par ligne)"><Textarea name="includes" rows={4} defaultValue={asArray<string>(o?.includes).join("\n")} /></Field>
      <div className="flex flex-wrap gap-6">
        <Toggle name="active" defaultChecked={o?.active ?? true} label="Activée" />
        <Toggle name="featured" defaultChecked={o?.featured ?? false} label="Carte mise en avant" hint="Affichée en grand dans la sélection" />
        <Toggle name="requiresExternal" defaultChecked={o?.requiresExternal ?? false} label="Service externe / API / abonnement" />
      </div>
    </div>
  );
}

export default async function OptionsPage() {
  const options = await db.option.findMany({ orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }], include: { _count: { select: { projectOptions: true } } } });
  return (
    <>
      <PageHeader title="Options supplémentaires" description="Catalogue de prestations : prix, catégorie, facturation unique ou récurrente."
        actions={<Modal size="lg" title="Nouvelle option" trigger={<Button variant="primary"><Plus className="h-4 w-4" />Nouvelle option</Button>}><ActionForm action={createOption}><OptionFields /><div className="mt-6 flex justify-end"><SubmitButton>Créer</SubmitButton></div></ActionForm></Modal>} />
      <div className="overflow-hidden rounded-xl border border-line bg-panel">
        <div className="overflow-x-auto">
          <table className="tbl">
            <thead><tr><th className="w-16">Ordre</th><th>Option</th><th>Catégorie</th><th className="num">Prix</th><th>Facturation</th><th>Vendue</th><th>Statut</th><th></th></tr></thead>
            <tbody>
              {options.map((o, i) => (
                <tr key={o.id}>
                  <td><div className="flex gap-0.5"><ActionButton variant="ghost" size="icon" className="h-6 w-6" action={moveOption.bind(null, o.id, -1)} title="Monter">{i > 0 && <ArrowUp className="h-3 w-3" />}</ActionButton><ActionButton variant="ghost" size="icon" className="h-6 w-6" action={moveOption.bind(null, o.id, 1)} title="Descendre">{i < options.length - 1 && <ArrowDown className="h-3 w-3" />}</ActionButton></div></td>
                  <td className="max-w-[360px]"><div className="flex items-center gap-2 font-medium">{o.name}{o.featured && <Badge tone="accent" dot={false}>Mise en avant</Badge>}{o.requiresExternal && <Badge tone="warn" dot={false}>Externe</Badge>}</div>{o.description && <div className="line-clamp-1 text-[12px] text-mute">{o.description}</div>}</td>
                  <td className="text-ink-2">{optionCategory(o.category)}</td>
                  <td className="num font-medium">{o.price ? `${euros(o.price)}${billingShort(o.billing)}` : "Sur devis"}{o.unit && <div className="text-[11px] font-normal text-mute">/ {o.unit}</div>}</td>
                  <td className="text-ink-2">{BILLING_TYPES.find((b) => b.key === o.billing)?.label}{o.durationMonths ? ` · ${o.durationMonths} mois` : ""}</td>
                  <td className="tnum">{o._count.projectOptions}</td>
                  <td>{o.active ? <Badge tone="success">Activée</Badge> : <Badge>Désactivée</Badge>}</td>
                  <td className="text-right whitespace-nowrap">
                    <Modal size="lg" title={`Modifier : ${o.name}`} trigger={<Button size="sm" variant="ghost"><Pencil className="h-3.5 w-3.5" /></Button>}><ActionForm action={updateOption.bind(null, o.id)}><OptionFields o={o} /><div className="mt-6 flex justify-end"><SubmitButton>Enregistrer</SubmitButton></div></ActionForm></Modal>
                    <ActionButton variant="ghost" size="sm" action={deleteOption.bind(null, o.id)} confirm={{ title: `Supprimer « ${o.name} » ?`, body: o._count.projectOptions ? "Elle est utilisée dans des projets : elle sera désactivée." : undefined, danger: true, confirmLabel: "Supprimer" }}><Trash2 className="h-3.5 w-3.5" /></ActionButton>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}
