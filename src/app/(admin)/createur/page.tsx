import Link from "next/link";
import { Wand2, Plus } from "lucide-react";
import { db } from "@/lib/db";
import { projectStatus } from "@/lib/constants";
import { PageHeader, EmptyState, Notice } from "@/components/ui/page";
import { Badge } from "@/components/ui/badge";
import { LinkButton } from "@/components/ui/button";
import { ActionButton } from "@/components/ui/action-form";
import { SiteThumb } from "@/components/site-thumb";
import { generateSite } from "@/app/actions/site";
import { aiStatus } from "@/lib/ai/claude";
import { imageStatus } from "@/lib/images/provider";
import { relTime } from "@/lib/utils";

export const metadata = { title: "Créateur de sites" };
export const maxDuration = 300;

export default async function CreatorPage() {
  const projects = await db.project.findMany({ where: { status: { not: "CANCELLED" } }, include: { client: true, pack: true, site: { select: { updatedAt: true } } }, orderBy: { updatedAt: "desc" } });
  const withSite = projects.filter((p) => p.site);
  const without = projects.filter((p) => !p.site);
  const ai = aiStatus();
  const img = imageStatus();
  return (
    <>
      <PageHeader title="Créateur de sites" description="Générez, personnalisez et préparez les sites de vos clients." actions={<LinkButton href="/projets/nouveau" variant="primary"><Plus className="h-4 w-4" />Nouveau projet</LinkButton>} />
      <div className="mb-6 grid gap-3 md:grid-cols-2">
        <Notice tone={ai.configured ? "success" : "warn"} title={ai.configured ? `IA de création active (${ai.model})` : "IA de création non configurée"}>{ai.configured ? "Génération de sites et modifications en langage naturel disponibles." : "Ajoutez ANTHROPIC_API_KEY. En attendant, le générateur structuré (sans IA) et l'édition manuelle fonctionnent."}</Notice>
        <Notice tone={img.configured ? "success" : "warn"} title={img.configured ? "Génération d'images active" : "Génération d'images non configurée"}>{img.configured ? `Fournisseur : ${img.provider}.` : "Ajoutez OPENAI_API_KEY pour générer des visuels. Aucune image n'est simulée."}</Notice>
      </div>
      {without.length > 0 && (
        <section className="mb-8">
          <h2 className="mb-3 text-[14px] font-semibold">À générer <span className="font-normal text-mute">({without.length})</span></h2>
          <div className="overflow-hidden rounded-xl border border-line bg-white">
            <table className="tbl"><tbody>
              {without.map((p) => { const s = projectStatus(p.status); return (
                <tr key={p.id}>
                  <td><Link href={`/projets/${p.id}`} className="font-medium hover:underline">{p.name}</Link><div className="text-[12px] text-mute">{p.client.company} · {p.pack?.name ?? "sans pack"} · {p.sector}</div></td>
                  <td><Badge tone={s.tone}>{s.label}</Badge></td>
                  <td className="text-right"><div className="flex justify-end gap-1.5">
                    {ai.configured && <ActionButton variant="accent" action={generateSite.bind(null, p.id, "ai")}><Wand2 className="h-3.5 w-3.5" />Générer (IA)</ActionButton>}
                    <ActionButton action={generateSite.bind(null, p.id, "local")}>Générateur structuré</ActionButton>
                    <LinkButton size="sm" href={`/templates?project=${p.id}`}>Template</LinkButton>
                  </div></td>
                </tr>
              ); })}
            </tbody></table>
          </div>
        </section>
      )}
      <h2 className="mb-3 text-[14px] font-semibold">Sites en cours <span className="font-normal text-mute">({withSite.length})</span></h2>
      {withSite.length === 0 ? <div className="rounded-xl border border-line bg-white"><EmptyState icon={<Wand2 className="h-5 w-5" />} title="Aucun site généré" description="Créez un projet puis lancez la génération." /></div> : (
        <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
          {withSite.map((p) => { const s = projectStatus(p.status); return (
            <Link key={p.id} href={`/createur/${p.id}`} className="group overflow-hidden rounded-xl border border-line bg-white transition-shadow hover:shadow-pop">
              <div className="border-b border-line-2"><SiteThumb src={`/api/render/site/${p.id}`} /></div>
              <div className="flex items-start justify-between gap-2 p-4"><div className="min-w-0"><div className="truncate text-[14px] font-medium">{p.client.company}</div><div className="text-[12px] text-mute">{p.pack?.name ?? "—"} · modifié {relTime(p.site!.updatedAt)}</div></div><Badge tone={s.tone}>{s.label}</Badge></div>
            </Link>
          ); })}
        </div>
      )}
    </>
  );
}
