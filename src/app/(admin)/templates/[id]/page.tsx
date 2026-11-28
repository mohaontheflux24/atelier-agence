import Link from "next/link";
import { notFound } from "next/navigation";
import { Copy, Pencil, Trash2, Wand2 } from "lucide-react";
import { db } from "@/lib/db";
import { PRESETS } from "@/lib/site/presets";
import { safeParseSiteDoc } from "@/lib/site/schema";
import { PageHeader, Panel } from "@/components/ui/page";
import { LinkButton } from "@/components/ui/button";
import { ActionButton, ActionForm, SubmitButton } from "@/components/ui/action-form";
import { Field, Input, Select, Textarea } from "@/components/ui/fields";
import { DevicePreview } from "@/components/device-preview";
import { deleteTemplate, duplicateTemplate, updateTemplateMeta } from "@/app/actions/templates";
import { UseTemplateForm } from "./use-template";
import { aiStatus } from "@/lib/ai/claude";

export const maxDuration = 300;

export default async function TemplatePage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ project?: string }> }) {
  const { id } = await params;
  const { project } = await searchParams;
  const t = await db.template.findUnique({ where: { id } });
  if (!t) notFound();
  const d = safeParseSiteDoc(t.doc);
  const projects = await db.project.findMany({ where: { status: { notIn: ["DONE", "CANCELLED"] } }, select: { id: true, name: true, client: { select: { company: true } }, site: { select: { id: true } } }, orderBy: { createdAt: "desc" } });
  return (
    <>
      <PageHeader eyebrow={<Link href="/templates" className="hover:text-ink">Templates</Link>} title={t.name} description={t.description}
        actions={<><ActionButton size="md" action={duplicateTemplate.bind(null, t.id)}><Copy className="h-3.5 w-3.5" />Dupliquer</ActionButton><LinkButton href={`/templates/${t.id}/editer`}><Pencil className="h-3.5 w-3.5" />Modifier le design</LinkButton></>} />
      <div className="grid gap-5 xl:grid-cols-[1fr_320px]">
        <DevicePreview src={`/api/render/template/${t.id}`} pages={d.success ? d.data.pages.map((p) => ({ slug: p.slug, title: p.title })) : []} />
        <div className="space-y-5">
          <Panel title="Utiliser comme base" description="Le design et la structure sont conservés, le contenu vient du dossier client.">
            <UseTemplateForm templateId={t.id} projects={projects.map((p) => ({ id: p.id, label: `${p.name} — ${p.client.company}${p.site ? " (remplace le site actuel)" : ""}` }))} defaultProject={project} ai={aiStatus().configured} />
          </Panel>
          <Panel title="Informations">
            <ActionForm action={updateTemplateMeta.bind(null, t.id)} className="space-y-3">
              <Field label="Nom"><Input name="name" defaultValue={t.name} /></Field>
              <Field label="Catégorie"><Select name="category" defaultValue={t.category}>{[...PRESETS.map((p) => ({ key: p.key, label: p.label })), { key: "autre", label: "Autres" }].map((c) => <option key={c.key} value={c.key}>{c.label}</option>)}</Select></Field>
              <Field label="Description"><Textarea name="description" rows={3} defaultValue={t.description} /></Field>
              <SubmitButton size="sm" variant="secondary">Enregistrer</SubmitButton>
            </ActionForm>
          </Panel>
          {d.success && <Panel title="Direction artistique"><div className="space-y-1 text-[13px]"><div>Style : <b>{d.data.theme.style}</b></div><div>Typographies : {d.data.theme.fonts.heading} / {d.data.theme.fonts.body}</div><div className="flex gap-1 pt-1">{Object.values(d.data.theme.colors).map((c, i) => <span key={i} className="h-5 w-5 rounded-full border border-black/10" style={{ background: c }} title={c} />)}</div></div></Panel>}
          <ActionButton variant="danger" action={deleteTemplate.bind(null, t.id)} confirm={{ title: "Supprimer ce template ?", danger: true, confirmLabel: "Supprimer" }}><Trash2 className="h-3.5 w-3.5" />Supprimer</ActionButton>
          <p className="text-[12px] text-mute"><Wand2 className="mr-1 inline h-3 w-3" />L&apos;IA peut aussi créer des designs entièrement nouveaux en s&apos;inspirant de la bibliothèque (génération IA depuis un projet).</p>
        </div>
      </div>
    </>
  );
}
