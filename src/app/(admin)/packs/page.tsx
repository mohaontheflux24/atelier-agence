import Link from "next/link";
import { ExternalLink, Pencil } from "lucide-react";
import { db } from "@/lib/db";
import { PageHeader } from "@/components/ui/page";
import { Badge } from "@/components/ui/badge";
import { Button, LinkButton } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { ActionForm, SubmitButton } from "@/components/ui/action-form";
import { Field, Input, MoneyInput, Textarea, Toggle } from "@/components/ui/fields";
import { Comparator } from "@/components/commercial/comparator";
import { updatePack, updateComparison } from "@/app/actions/catalog";
import { comparisonMatrix, getSettings } from "@/lib/queries";
import { optionDTO, packDTO } from "@/lib/dto";
import { euros } from "@/lib/money";
import { asArray, cn } from "@/lib/utils";

export const metadata = { title: "Packs & tarifs" };

export default async function PacksPage({ searchParams }: { searchParams: Promise<{ view?: string }> }) {
  const { view = "edit" } = await searchParams;
  const packs = await db.pack.findMany({ orderBy: { sortOrder: "asc" }, include: { _count: { select: { projects: true } } } });
  const options = await db.option.findMany({ where: { active: true }, orderBy: { sortOrder: "asc" } });
  const matrix = comparisonMatrix(await getSettings());
  const slugs = packs.filter((p) => !p.isCustom).map((p) => p.slug);
  return (
    <>
      <PageHeader
        title="Packs & tarifs"
        description="Contenus et prix modifiables. Les projets existants conservent leurs montants dans les devis émis."
        actions={
          <>
            <div className="flex rounded-[9px] border border-line bg-white p-0.5">
              <Link href="?view=edit" className={cn("flex h-8 items-center rounded-[7px] px-3 text-[13px]", view !== "compare" ? "bg-ink text-white" : "text-ink-2 hover:bg-hover")}>Gestion</Link>
              <Link href="?view=compare" className={cn("flex h-8 items-center rounded-[7px] px-3 text-[13px]", view === "compare" ? "bg-ink text-white" : "text-ink-2 hover:bg-hover")}>Comparateur</Link>
            </div>
            <LinkButton href="/offres" target="_blank"><ExternalLink className="h-3.5 w-3.5" />Page client</LinkButton>
          </>
        }
      />
      {view === "compare" ? (
        <>
          <div className="mb-6 flex justify-end">
            <Modal size="lg" title="Modifier le comparatif" description={`Une ligne par critère : libellé | ${slugs.join(" | ")}. Valeurs : ✓ (inclus), — (non inclus) ou un texte court.`} trigger={<Button><Pencil className="h-3.5 w-3.5" />Modifier le comparatif</Button>}>
              <ActionForm action={updateComparison} className="space-y-4">
                <input type="hidden" name="slugs" value={slugs.join(",")} />
                <Textarea name="matrix" rows={20} className="font-mono text-[12px]" defaultValue={matrix.map((r) => [r.label, ...slugs.map((s) => (r.values[s] === "yes" ? "✓" : !r.values[s] || r.values[s] === "no" ? "—" : r.values[s]))].join(" | ")).join("\n")} />
                <div className="flex justify-end"><SubmitButton>Enregistrer</SubmitButton></div>
              </ActionForm>
            </Modal>
          </div>
          <Comparator packs={packs.filter((p) => p.active).map(packDTO)} options={options.map(optionDTO)} matrix={matrix} />
        </>
      ) : (
        <div className="overflow-hidden rounded-xl border border-line bg-panel">
          <table className="tbl">
            <thead><tr><th>Pack</th><th className="num">Prix</th><th>Pages</th><th>Modifications</th><th>Délai</th><th>Projets</th><th>Statut</th><th></th></tr></thead>
            <tbody>
              {packs.map((p) => (
                <tr key={p.id}>
                  <td><div className="flex items-center gap-2 font-medium">{p.name}{p.highlighted && <Badge tone="accent" dot={false}>{p.badge || "Mis en avant"}</Badge>}</div><div className="text-[12px] text-mute">{p.tagline}</div></td>
                  <td className="num font-semibold">{p.isCustom ? "Sur devis" : euros(p.price)}</td>
                  <td>{p.pagesLabel || p.maxPages}</td>
                  <td className="tnum">{p.revisionsIncluded}</td>
                  <td>{p.deliveryDays} j</td>
                  <td className="tnum">{p._count.projects}</td>
                  <td>{p.active ? <Badge tone="success">Actif</Badge> : <Badge>Inactif</Badge>}</td>
                  <td className="text-right">
                    <Modal size="lg" title={`Modifier le pack ${p.name}`} trigger={<Button size="sm"><Pencil className="h-3.5 w-3.5" />Modifier</Button>}>
                      <ActionForm action={updatePack.bind(null, p.id)} className="space-y-4">
                        <div className="grid gap-4 sm:grid-cols-3">
                          <Field label="Nom"><Input name="name" defaultValue={p.name} required /></Field>
                          <Field label="Prix" hint={p.isCustom ? "0 = sur devis" : undefined}><MoneyInput name="price" defaultValue={p.price} /></Field>
                          <Field label="Badge (mise en avant)"><Input name="badge" defaultValue={p.badge} placeholder="Le plus populaire" /></Field>
                          <Field label="Pages max"><Input name="maxPages" type="number" min={1} defaultValue={p.maxPages} /></Field>
                          <Field label="Libellé pages"><Input name="pagesLabel" defaultValue={p.pagesLabel} /></Field>
                          <Field label="Modifications incluses"><Input name="revisionsIncluded" type="number" min={0} defaultValue={p.revisionsIncluded} /></Field>
                          <Field label="Délai (jours)"><Input name="deliveryDays" type="number" min={1} defaultValue={p.deliveryDays} /></Field>
                        </div>
                        <Field label="Accroche"><Input name="tagline" defaultValue={p.tagline} /></Field>
                        <Field label="À qui s'adresse le pack"><Textarea name="audience" rows={2} defaultValue={p.audience} /></Field>
                        <div className="grid gap-4 sm:grid-cols-2">
                          <Field label="Inclus (une ligne par élément)" hint="« Toutes les fonctionnalités Business » reprend la liste du pack Business dans le comparatif"><Textarea name="features" rows={10} defaultValue={asArray<string>(p.features).join("\n")} /></Field>
                          <Field label="Exclus (une ligne par élément)"><Textarea name="excluded" rows={10} defaultValue={asArray<string>(p.excluded).join("\n")} /></Field>
                        </div>
                        <div className="flex gap-6"><Toggle name="highlighted" defaultChecked={p.highlighted} label="Mettre en avant" hint="Un seul pack à la fois" /><Toggle name="active" defaultChecked={p.active} label="Actif" /></div>
                        <div className="flex justify-end"><SubmitButton>Enregistrer</SubmitButton></div>
                      </ActionForm>
                    </Modal>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
