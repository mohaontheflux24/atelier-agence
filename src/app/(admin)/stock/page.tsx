import { Boxes, ExternalLink } from "lucide-react";
import { db } from "@/lib/db";
import { appUrl, fmtDate } from "@/lib/utils";
import { PageHeader, Panel, EmptyState } from "@/components/ui/page";
import { ActionForm, SubmitButton } from "@/components/ui/action-form";
import { Field, Input, Select } from "@/components/ui/fields";
import { CopyField } from "@/components/ui/copy";
import { Badge } from "@/components/ui/badge";
import { buttonClass } from "@/components/ui/button";
import { createStockShop, resetStockPin, toggleStockShop, regenerateStockLink, deleteStockShop } from "@/app/actions/stock-admin";

export const metadata = { title: "Stock magasins" };
export const dynamic = "force-dynamic";

export default async function StockShopsPage() {
  const [shops, clients] = await Promise.all([
    db.stockShop.findMany({ orderBy: { createdAt: "desc" }, include: { client: { select: { company: true } }, _count: { select: { items: true, movements: true } } } }),
    db.client.findMany({ orderBy: { company: "asc" }, select: { id: true, company: true } }),
  ]);
  return (
    <>
      <PageHeader title="Stock magasins" description="Un outil d'inventaire pour vos clients commerçants : scan des codes-barres en entrée et en sortie, stock à jour, pièces à commander. Le client y accède avec un lien privé et un code, sans voir le reste de l'outil." />
      <div className="grid gap-5 lg:grid-cols-[1fr_360px]">
        <div className="space-y-4">
          {shops.length === 0 && <Panel><EmptyState icon={<Boxes className="h-5 w-5" />} title="Aucun espace stock" description="Créez le premier à droite : vous obtiendrez un lien à ouvrir sur l'ordinateur du magasin." /></Panel>}
          {shops.map((s) => {
            const link = appUrl(`/s/${s.token}`);
            return (
              <Panel key={s.id} title={<span className="flex items-center gap-2">{s.name}<Badge tone={s.active ? "success" : "neutral"}>{s.active ? "Actif" : "Désactivé"}</Badge></span>} description={`${s.client ? `${s.client.company} · ` : ""}${s._count.items} pièce${s._count.items > 1 ? "s" : ""} · ${s._count.movements} mouvement${s._count.movements > 1 ? "s" : ""} · créé le ${fmtDate(s.createdAt)}`}
                actions={<a href={link} target="_blank" rel="noreferrer" className={buttonClass("secondary", "sm")}><ExternalLink className="h-3.5 w-3.5" />Ouvrir</a>}>
                <div className="space-y-4">
                  <Field label="Lien à ouvrir sur l'ordinateur du magasin" hint="Ajoutez-le aux favoris du navigateur. Le code est demandé à la première ouverture, puis l'ordinateur reste connecté 10 ans (chaque visite prolonge la connexion). Changer le code déconnecte tous les appareils."><CopyField value={link} /></Field>
                  <div className="flex flex-wrap items-end gap-2">
                    <ActionForm action={resetStockPin} resetOnSuccess className="flex items-end gap-2">
                      <input type="hidden" name="id" value={s.id} />
                      <Field label="Nouveau code"><Input name="pin" inputMode="numeric" pattern="\d{4,8}" placeholder="4 à 8 chiffres" className="h-8 w-36" required /></Field>
                      <SubmitButton variant="secondary" size="sm">Changer le code</SubmitButton>
                    </ActionForm>
                    <ActionForm action={toggleStockShop}><input type="hidden" name="id" value={s.id} /><SubmitButton variant="secondary" size="sm">{s.active ? "Désactiver l'accès" : "Réactiver"}</SubmitButton></ActionForm>
                    <ActionForm action={regenerateStockLink} confirm={{ title: "Créer un nouveau lien ?", body: "L'ancien lien cessera de fonctionner : il faudra donner le nouveau au magasin." }}><input type="hidden" name="id" value={s.id} /><SubmitButton variant="secondary" size="sm">Nouveau lien</SubmitButton></ActionForm>
                    <ActionForm action={deleteStockShop} confirm={{ title: `Supprimer le stock de ${s.name} ?`, body: "Toutes les pièces, mouvements et commandes seront définitivement effacés.", confirmLabel: "Supprimer", danger: true }}><input type="hidden" name="id" value={s.id} /><SubmitButton variant="danger" size="sm">Supprimer</SubmitButton></ActionForm>
                  </div>
                </div>
              </Panel>
            );
          })}
        </div>
        <Panel title="Nouvel espace stock" description="Pour un magasin client : pièces auto, quincaillerie, boutique…">
          <ActionForm action={createStockShop} resetOnSuccess className="space-y-3">
            <Field label="Nom du magasin"><Input name="name" placeholder="ex. Vyas — Pièces auto" required /></Field>
            <Field label="Client (facultatif)">
              <Select name="clientId" defaultValue=""><option value="">— Aucun —</option>{clients.map((c) => <option key={c.id} value={c.id}>{c.company}</option>)}</Select>
            </Field>
            <Field label="Code d'accès" hint="4 à 8 chiffres, à donner au magasin. Vous pourrez le changer."><Input name="pin" inputMode="numeric" pattern="\d{4,8}" placeholder="ex. 482913" required /></Field>
            <SubmitButton>Créer l&apos;espace stock</SubmitButton>
          </ActionForm>
        </Panel>
      </div>
    </>
  );
}
