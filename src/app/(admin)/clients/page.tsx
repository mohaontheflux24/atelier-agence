import Link from "next/link";
import { Plus, Users, Search } from "lucide-react";
import { db } from "@/lib/db";
import { CLIENT_STATUSES, clientStatus } from "@/lib/constants";
import { PageHeader, EmptyState } from "@/components/ui/page";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { ActionForm, SubmitButton } from "@/components/ui/action-form";
import { ClientFields } from "@/components/forms/client-form";
import { Toggle } from "@/components/ui/fields";
import { createClient } from "@/app/actions/clients";
import { euros } from "@/lib/money";
import { fmtDate, clientDisplayName } from "@/lib/utils";
import { getSettings, projectTotals } from "@/lib/queries";

export const metadata = { title: "Clients" };

export default async function ClientsPage({ searchParams }: { searchParams: Promise<{ q?: string; status?: string; sector?: string }> }) {
  const { q = "", status = "", sector = "" } = await searchParams;
  const settings = await getSettings();
  const clients = await db.client.findMany({
    where: {
      AND: [
        q ? { OR: [{ company: { contains: q } }, { firstName: { contains: q } }, { lastName: { contains: q } }, { email: { contains: q } }, { phone: { contains: q } }, { city: { contains: q } }] } : {},
        status ? { status } : {},
        sector ? { sector } : {},
      ],
    },
    include: { projects: { include: { pack: true, options: true, revisions: true } } },
    orderBy: { createdAt: "desc" },
  });
  const sectors = (await db.client.findMany({ select: { sector: true }, distinct: ["sector"] })).map((s) => s.sector).filter(Boolean);

  return (
    <>
      <PageHeader
        title="Clients"
        description={`${clients.length} client${clients.length > 1 ? "s" : ""}${q || status || sector ? " (filtrés)" : ""}`}
        actions={
          <Modal size="lg" title="Nouveau client" trigger={<Button variant="primary"><Plus className="h-4 w-4" />Nouveau client</Button>}>
            <ActionForm action={createClient}>
              <ClientFields />
              <div className="mt-5 rounded-lg border border-line bg-canvas p-3">
                <Toggle name="withIntake" label="Créer aussi un formulaire de collecte" hint="Un lien à envoyer au client pour qu'il remplisse ses infos, logo et photos. Vous arriverez sur l'onglet Collecte." />
              </div>
              <div className="mt-6 flex justify-end"><SubmitButton>Créer le client</SubmitButton></div>
            </ActionForm>
          </Modal>
        }
      />
      <form className="mb-4 flex flex-col gap-2 sm:flex-row">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-faint" />
          <input name="q" defaultValue={q} placeholder="Rechercher un nom, une entreprise, un email, une ville…" className="field pl-9" />
        </div>
        <select name="status" defaultValue={status} className="field sm:w-44"><option value="">Tous les statuts</option>{CLIENT_STATUSES.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}</select>
        <select name="sector" defaultValue={sector} className="field sm:w-44"><option value="">Tous les secteurs</option>{sectors.map((s) => <option key={s}>{s}</option>)}</select>
        <Button type="submit">Filtrer</Button>
      </form>
      <div className="overflow-hidden rounded-xl border border-line bg-panel">
        {clients.length === 0 ? (
          <EmptyState icon={<Users className="h-5 w-5" />} title={q || status ? "Aucun résultat" : "Aucun client pour l'instant"} description={q || status ? "Essayez d'autres critères." : "Ajoutez votre premier client pour démarrer un projet."} />
        ) : (
          <div className="overflow-x-auto">
            <table className="tbl">
              <thead><tr><th>Entreprise</th><th>Contact</th><th>Secteur</th><th>Ville</th><th>Projets</th><th className="num">Montant</th><th>Statut</th><th>Créé le</th></tr></thead>
              <tbody>
                {clients.map((c) => {
                  const total = c.projects.filter((p) => p.status !== "CANCELLED").reduce((a, p) => a + projectTotals(p, settings).oneTimeTotal, 0);
                  const st = clientStatus(c.status);
                  return (
                    <tr key={c.id}>
                      <td><Link href={`/clients/${c.id}`} className="font-medium hover:underline">{c.company}</Link></td>
                      <td className="text-ink-2">{clientDisplayName(c) !== c.company ? clientDisplayName(c) : "—"}<div className="text-[12px] text-mute">{c.phone || c.email}</div></td>
                      <td className="text-ink-2">{c.sector || "—"}</td>
                      <td className="text-ink-2">{c.city || "—"}</td>
                      <td className="tnum">{c.projects.length}</td>
                      <td className="num font-medium">{total ? euros(total) : "—"}</td>
                      <td><Badge tone={st.tone}>{st.label}</Badge></td>
                      <td className="text-mute">{fmtDate(c.createdAt)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </>
  );
}
