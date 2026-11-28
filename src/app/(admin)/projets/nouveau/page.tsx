import { db } from "@/lib/db";
import { PageHeader } from "@/components/ui/page";
import { ProjectWizard } from "@/components/wizard/project-wizard";
import { optionDTO, packDTO } from "@/lib/dto";
import { getSettings } from "@/lib/queries";
import { aiStatus } from "@/lib/ai/claude";
import { clientDisplayName } from "@/lib/utils";

export const metadata = { title: "Nouveau projet" };
export const maxDuration = 300;

export default async function NewProjectPage({ searchParams }: { searchParams: Promise<{ client?: string }> }) {
  const { client } = await searchParams;
  const [clients, packs, options, templates, settings] = await Promise.all([
    db.client.findMany({ orderBy: { createdAt: "desc" } }),
    db.pack.findMany({ where: { active: true }, orderBy: { sortOrder: "asc" } }),
    db.option.findMany({ where: { active: true }, orderBy: [{ sortOrder: "asc" }] }),
    db.template.findMany({ orderBy: [{ favorite: "desc" }, { name: "asc" }], select: { id: true, name: true, category: true } }),
    getSettings(),
  ]);
  return (
    <>
      <PageHeader title="Nouveau projet" description="Du dossier client au site généré, en quelques minutes." />
      <ProjectWizard
        clients={clients.map((c) => ({ id: c.id, company: c.company, contact: clientDisplayName(c) !== c.company ? clientDisplayName(c) : "", sector: c.sector, city: c.city, phone: c.phone, email: c.email, address: c.address, postalCode: c.postalCode }))}
        packs={packs.map(packDTO)}
        options={options.map(optionDTO)}
        templates={templates}
        vatRate={settings.vatRate}
        aiConfigured={aiStatus().configured}
        initialClientId={client}
      />
    </>
  );
}
