import Link from "next/link";
import { Star, Copy, Plus, Search, Eye } from "lucide-react";
import { db } from "@/lib/db";
import { PRESETS } from "@/lib/site/presets";
import { PageHeader, EmptyState } from "@/components/ui/page";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { ActionButton, ActionForm, SubmitButton } from "@/components/ui/action-form";
import { Field, Input, Select, Textarea } from "@/components/ui/fields";
import { SiteThumb } from "@/components/site-thumb";
import { createTemplate, duplicateTemplate, toggleFavorite } from "@/app/actions/templates";
import { cn } from "@/lib/utils";
import { safeParseSiteDoc } from "@/lib/site/schema";

export const metadata = { title: "Templates" };

export default async function TemplatesPage({ searchParams }: { searchParams: Promise<{ q?: string; cat?: string; fav?: string; project?: string }> }) {
  const { q = "", cat = "", fav = "", project = "" } = await searchParams;
  const templates = await db.template.findMany({
    where: { AND: [q ? { OR: [{ name: { contains: q } }, { description: { contains: q } }] } : {}, cat ? { category: cat } : {}, fav ? { favorite: true } : {}] },
    orderBy: [{ favorite: "desc" }, { builtIn: "asc" }, { updatedAt: "desc" }],
  });
  const targetProject = project ? await db.project.findUnique({ where: { id: project }, select: { id: true, name: true } }) : null;
  const cats = [...PRESETS.map((p) => ({ key: p.key, label: p.label })), { key: "autre", label: "Autres" }];
  const qs = (o: Record<string, string>) => "?" + new URLSearchParams({ q, cat, fav, project, ...o }).toString();
  return (
    <>
      <PageHeader title="Templates" description="Bibliothèque de designs : point de départ ou source d'inspiration pour l'IA, jamais une limite."
        actions={<Modal title="Nouveau template" trigger={<Button variant="primary"><Plus className="h-4 w-4" />Nouveau template</Button>}>
          <ActionForm action={createTemplate} className="space-y-4">
            <Field label="Nom"><Input name="name" placeholder="Ex : Barber sombre et doré" /></Field>
            <Field label="Catégorie" hint="La direction artistique de départ en dépend"><Select name="category">{cats.map((c) => <option key={c.key} value={c.key}>{c.label}</option>)}</Select></Field>
            <Field label="Description"><Textarea name="description" rows={2} /></Field>
            <div className="flex justify-end"><SubmitButton>Créer et ouvrir l&apos;éditeur</SubmitButton></div>
          </ActionForm>
        </Modal>} />
      {targetProject && <div className="mb-4 rounded-lg border border-[#d6e0f7] bg-info-soft px-4 py-2.5 text-[13px] text-[#1c3d85]">Choisissez un template pour <b>{targetProject.name}</b>, puis « Utiliser pour ce projet ».</div>}
      <form className="mb-3 flex gap-2">
        <input type="hidden" name="cat" value={cat} /><input type="hidden" name="project" value={project} />
        <div className="relative flex-1"><Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-faint" /><input name="q" defaultValue={q} placeholder="Rechercher un template…" className="field pl-9" /></div>
        <Button type="submit">Rechercher</Button>
      </form>
      <div className="scroll-thin mb-5 flex gap-1 overflow-x-auto pb-1">
        <Link href={qs({ cat: "", fav: "" })} className={cn("h-8 shrink-0 rounded-full px-3 pt-[7px] text-[12.5px] font-medium", !cat && !fav ? "bg-ink text-white" : "text-ink-2 hover:bg-hover")}>Tous</Link>
        <Link href={qs({ fav: fav ? "" : "1" })} className={cn("flex h-8 shrink-0 items-center gap-1 rounded-full px-3 text-[12.5px] font-medium", fav ? "bg-ink text-white" : "text-ink-2 hover:bg-hover")}><Star className="h-3 w-3" />Favoris</Link>
        {cats.map((c) => <Link key={c.key} href={qs({ cat: c.key })} className={cn("h-8 shrink-0 rounded-full px-3 pt-[7px] text-[12.5px] font-medium", cat === c.key ? "bg-ink text-white" : "text-ink-2 hover:bg-hover")}>{c.label}</Link>)}
      </div>
      {templates.length === 0 ? <div className="rounded-xl border border-line bg-white"><EmptyState title="Aucun template" description="Créez un template, ou enregistrez un site client comme template depuis l'éditeur." /></div> : (
        <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
          {templates.map((t) => {
            const d = safeParseSiteDoc(t.doc);
            return (
              <article key={t.id} className="group overflow-hidden rounded-xl border border-line bg-white">
                <Link href={`/templates/${t.id}${project ? `?project=${project}` : ""}`} className="block border-b border-line-2"><SiteThumb src={`/api/render/template/${t.id}`} /></Link>
                <div className="p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0"><Link href={`/templates/${t.id}${project ? `?project=${project}` : ""}`} className="block truncate text-[14px] font-medium hover:underline">{t.name}</Link><div className="text-[12px] text-mute">{cats.find((c) => c.key === t.category)?.label ?? t.category}{d.success ? ` · ${d.data.theme.style} · ${d.data.pages.filter((p) => p.inNav).length} pages` : ""}{t.builtIn ? " · intégré" : ""}</div></div>
                    <ActionButton variant="ghost" size="icon" action={toggleFavorite.bind(null, t.id)} title={t.favorite ? "Retirer des favoris" : "Ajouter aux favoris"}><Star className={cn("h-4 w-4", t.favorite ? "fill-gold text-gold" : "text-faint")} /></ActionButton>
                  </div>
                  {d.success && <div className="mt-3 flex gap-1">{[d.data.theme.colors.bg, d.data.theme.colors.surface, d.data.theme.colors.primary, d.data.theme.colors.accent, d.data.theme.colors.text].map((c, i) => <span key={i} className="h-4 w-4 rounded-full border border-black/10" style={{ background: c }} />)}<span className="ml-2 truncate text-[11.5px] text-mute">{d.data.theme.fonts.heading} / {d.data.theme.fonts.body}</span></div>}
                  <div className="mt-4 flex gap-1.5">
                    <Link href={`/templates/${t.id}${project ? `?project=${project}` : ""}`} className="inline-flex h-7.5 items-center gap-1 rounded-[8px] border border-line px-2.5 text-[12.5px] font-medium hover:bg-hover"><Eye className="h-3.5 w-3.5" />Voir</Link>
                    <ActionButton action={duplicateTemplate.bind(null, t.id)}><Copy className="h-3.5 w-3.5" />Dupliquer</ActionButton>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </>
  );
}
