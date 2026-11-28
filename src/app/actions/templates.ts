"use server";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { assertAdmin } from "@/lib/auth";
import { fd, run, type ActionResult } from "@/lib/action";
import { toJson } from "@/lib/json";
import { safeParseSiteDoc, type SiteDoc } from "@/lib/site/schema";
import { editSiteWithAI } from "@/lib/ai/claude";
import { generateLocalSite } from "@/lib/site/generate-local";
import { BriefSchema } from "@/lib/brief";
import { findPreset } from "@/lib/site/presets";

export async function toggleFavorite(id: string) {
  return run(async () => {
    await assertAdmin();
    const t = await db.template.findUniqueOrThrow({ where: { id } });
    await db.template.update({ where: { id }, data: { favorite: !t.favorite } });
    revalidatePath("/templates");
    return { ok: true, message: t.favorite ? "Retiré des favoris" : "Ajouté aux favoris" };
  });
}

export async function duplicateTemplate(id: string) {
  return run(async () => {
    await assertAdmin();
    const t = await db.template.findUniqueOrThrow({ where: { id } });
    const c = await db.template.create({ data: { name: `${t.name} (copie)`, category: t.category, description: t.description, doc: toJson(t.doc) } });
    revalidatePath("/templates");
    return { ok: true, message: "Template dupliqué", redirect: `/templates/${c.id}` };
  });
}

export async function deleteTemplate(id: string) {
  return run(async () => {
    await assertAdmin();
    await db.template.delete({ where: { id } });
    revalidatePath("/templates");
    return { ok: true, message: "Template supprimé", redirect: "/templates" };
  });
}

export async function updateTemplateMeta(id: string, form: FormData) {
  return run(async () => {
    await assertAdmin();
    const f = fd(form);
    await db.template.update({ where: { id }, data: { name: f.s("name") || "Template", category: f.s("category") || "autre", description: f.raw("description").slice(0, 1000) } });
    revalidatePath(`/templates/${id}`);
    return { ok: true, message: "Template mis à jour" };
  });
}

export async function createTemplate(form: FormData) {
  return run(async () => {
    await assertAdmin();
    const f = fd(form);
    const sector = f.s("category") || "autre";
    const preset = findPreset(sector);
    const name = f.s("name") || `Nouveau template ${preset.label}`;
    const doc = generateLocalSite({
      businessName: "Nom de l'entreprise", sector, siteType: "VITRINE_MULTI", pack: { slug: "business", name: "Business", maxPages: 5, features: [] }, options: [],
      brief: BriefSchema.parse({ description: "Texte de présentation à remplacer.", services: [{ name: "Service 1", description: "Description", price: "" }, { name: "Service 2", description: "Description", price: "" }, { name: "Service 3", description: "Description", price: "" }], phone: "01 23 45 67 89", city: "Ville" }),
      photos: [],
    });
    const t = await db.template.create({ data: { name, category: preset.key === "autre" ? sector : preset.key, description: f.raw("description"), doc: toJson(doc) } });
    revalidatePath("/templates");
    return { ok: true, message: "Template créé", redirect: `/templates/${t.id}/editer` };
  });
}

export async function saveTemplateDoc(id: string, docJson: string, label?: string): Promise<ActionResult<{ savedAt: string }>> {
  return run(async () => {
    await assertAdmin();
    const parsed = safeParseSiteDoc(JSON.parse(docJson));
    if (!parsed.success) return { ok: false, message: `Template invalide (${parsed.error.issues[0].path.join(".")})` };
    await db.template.update({ where: { id }, data: { doc: toJson(parsed.data) } });
    return { ok: true, message: label ? "Template enregistré" : "", data: { savedAt: new Date().toISOString() } };
  });
}

export async function aiEditTemplate(id: string, docJson: string, instruction: string, pageId: string | null, sectionId: string | null): Promise<ActionResult<{ doc: SiteDoc; summary: string; errors: string[] }>> {
  return run(async () => {
    await assertAdmin();
    const parsed = safeParseSiteDoc(JSON.parse(docJson));
    if (!parsed.success) return { ok: false, message: "Document courant invalide" };
    const r = await editSiteWithAI(parsed.data, instruction, { pageId, sectionId, images: [] });
    await db.template.update({ where: { id }, data: { doc: toJson(r.doc) } });
    return { ok: true, message: r.summary, data: { doc: r.doc, summary: r.summary, errors: r.errors } };
  });
}
