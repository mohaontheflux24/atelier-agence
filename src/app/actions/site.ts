"use server";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { assertAdmin } from "@/lib/auth";
import { run, type ActionResult } from "@/lib/action";
import { toJson } from "@/lib/json";
import { logActivity } from "@/lib/activity";
import { parseBrief } from "@/lib/brief";
import { asArray } from "@/lib/utils";
import { fileUrl, readStored, saveBuffer } from "@/lib/storage";
import { generateLocalSite, colorizeDoc, applyCinematicTheme, applyRestaurantImmersif, applyRenovationJourney, type GenerationInput, type CinematicAmbiance } from "@/lib/site/generate-local";
import { findPreset } from "@/lib/site/presets";
import { ensureLegalPages } from "@/lib/site/legal";
import { safeParseSiteDoc, type SiteDoc } from "@/lib/site/schema";
import { aiStatus, editSiteWithAI, generateSiteWithAI, analyzeSeoWithAI, writeTextWithAI, reviewSiteWithAI, type ReviewIssue } from "@/lib/ai/claude";
import { applyOps, type Op } from "@/lib/site/patch";
import { applyProduct3d, isModel3d, modelForSector, type Model3d } from "@/lib/site/product3d";
import { enforceReadableTheme } from "@/lib/site/colors";
import { buildImagePrompt, getImageProvider, type ImageSize } from "@/lib/images/provider";

const MAX_VERSIONS = 120;

async function generationInput(projectId: string, baseDoc?: SiteDoc | null, immersive = false, cinematic = false, cinematicAmbiance: CinematicAmbiance = "dark"): Promise<GenerationInput> {
  const p = await db.project.findUniqueOrThrow({ where: { id: projectId }, include: { client: true, pack: true, options: true, assets: true } });
  const brief = parseBrief(p.brief);
  const logo = p.assets.find((a) => a.id === brief.logoAssetId) ?? p.assets.find((a) => a.kind === "LOGO");
  const photos = p.assets.filter((a) => a.kind === "PHOTO" || a.kind === "GENERATED").map((a) => ({ url: fileUrl(a.path), alt: a.alt || a.filename.replace(/\.[a-z]+$/i, "").replace(/[-_]/g, " ") }));
  return {
    businessName: brief.businessName || p.client.company,
    sector: p.sector || p.client.sector,
    siteType: p.siteType,
    pack: p.pack ? { slug: p.pack.slug, name: p.pack.name, maxPages: p.pack.maxPages, features: asArray<string>(p.pack.features) } : null,
    options: p.options.map((o) => o.name),
    brief: { ...brief, phone: brief.phone || p.client.phone, email: brief.email || p.client.email, city: brief.city || p.client.city, address: brief.address || p.client.address, postalCode: brief.postalCode || p.client.postalCode },
    logoUrl: logo ? fileUrl(logo.path) : "",
    photos,
    instructions: brief.instructions,
    immersive,
    cinematic,
    cinematicAmbiance,
    baseDoc: baseDoc ?? null,
  };
}

async function saveDoc(projectId: string, doc: SiteDoc, label: string, source: string) {
  const site = await db.site.upsert({ where: { projectId }, create: { projectId, doc: toJson(doc) }, update: { doc: toJson(doc) } });
  await db.siteVersion.create({ data: { siteId: site.id, doc: toJson(doc), label, source } });
  const count = await db.siteVersion.count({ where: { siteId: site.id } });
  if (count > MAX_VERSIONS) {
    const old = await db.siteVersion.findMany({ where: { siteId: site.id, source: "AUTOSAVE" }, orderBy: { createdAt: "asc" }, take: count - MAX_VERSIONS, select: { id: true } });
    await db.siteVersion.deleteMany({ where: { id: { in: old.map((o) => o.id) } } });
  }
  return site;
}

export async function generateSite(projectId: string, mode: "ai" | "local" | "template", templateId?: string, style: "classic" | "immersive" | "cinematic" | "cinematic-light" | "3d" | "3d-light" | "restaurant" | "renovation" = "classic", model3d?: Model3d): Promise<ActionResult> {
  return run(async () => {
    await assertAdmin();
    let base: SiteDoc | null = null;
    if (mode === "template") {
      const t = await db.template.findUnique({ where: { id: templateId ?? "" } });
      if (!t) return { ok: false, message: "Template introuvable" };
      const parsed = safeParseSiteDoc(t.doc);
      if (!parsed.success) return { ok: false, message: "Template invalide" };
      base = parsed.data;
    }
    const is3d = style === "3d" || style === "3d-light";
    const restaurant = style === "restaurant";
    const renovation = style === "renovation";
    const cinematic = is3d || style === "cinematic" || style === "cinematic-light";
    const ambiance: CinematicAmbiance = style === "cinematic-light" || style === "3d-light" ? "light" : "dark";
    const input = await generationInput(projectId, base, style === "immersive" || cinematic, cinematic, ambiance);
    const useAI = mode === "ai" || (mode === "template" && aiStatus().configured);
    if (mode === "ai" && !aiStatus().configured) return { ok: false, message: "IA non configurée : ajoutez ANTHROPIC_API_KEY." };
    let doc = useAI ? await generateSiteWithAI(input) : generateLocalSite(input);
    if (useAI && !base) {
      const preset = findPreset(input.sector);
      // Pour les secteurs à palette (ex. décoration), on impose la base de thème (texte foncé,
      // fonds clairs/crème, couleurs de marque) pour éviter les choix peu lisibles de l'IA,
      // puis on répartit les couleurs de fond sur les sections.
      if (preset.palette) {
        doc.theme = {
          ...doc.theme,
          style: preset.theme.style,
          colors: { ...preset.theme.colors },
          fonts: { ...preset.theme.fonts },
          radius: preset.theme.radius,
          buttonStyle: preset.theme.buttonStyle,
        };
      }
      doc = colorizeDoc(doc, preset.palette);
    }
    // Rendu « cinématique premium » : on force le thème sombre haut de gamme, quel que soit le
    // moteur (IA ou structuré). Idempotent si déjà appliqué côté générateur local.
    if (cinematic && !base) doc = applyCinematicTheme(doc, ambiance);
    if (is3d) doc = applyProduct3d(doc, isModel3d(model3d) ? model3d : modelForSector(input.sector));
    if (restaurant && !base) doc = applyRestaurantImmersif(doc);
    if (renovation && !base) doc = applyRenovationJourney(doc);
    if (!base) {
      const settings = await db.settings.findUnique({ where: { id: "default" } });
      doc = ensureLegalPages(doc, input.brief, {
        agencyName: settings?.agencyName || "Mon Agence Web",
        legalName: settings?.legalName || "",
        website: settings?.website || "",
        email: settings?.email || "",
      });
    }
    const label = useAI ? (base ? "Génération IA depuis template" : "Génération IA") : base ? "Généré depuis template (sans IA)" : "Généré (structuré, sans IA)";
    await saveDoc(projectId, doc, label, base ? "TEMPLATE" : "AI_GENERATION");
    const p = await db.project.update({ where: { id: projectId }, data: { status: "IN_CREATION" } });
    await logActivity("SITE_GENERATED", `Site généré pour ${p.name} — ${label}`, { projectId, clientId: p.clientId });
    revalidatePath(`/projets/${projectId}`);
    return { ok: true, message: useAI ? "Site généré par l'IA" : "Site généré (générateur structuré, sans IA)" };
  });
}

export async function saveSiteDoc(projectId: string, docJson: string, label?: string): Promise<ActionResult<{ savedAt: string }>> {
  return run(async () => {
    await assertAdmin();
    const parsed = safeParseSiteDoc(JSON.parse(docJson));
    if (!parsed.success) {
      const i = parsed.error.issues[0];
      return { ok: false, message: `Site invalide (${i.path.join(".")} : ${i.message})` };
    }
    const site = await db.site.findUnique({ where: { projectId } });
    if (!site) return { ok: false, message: "Aucun site pour ce projet" };
    if (label) {
      await saveDoc(projectId, parsed.data, label, "MANUAL");
    } else {
      await db.site.update({ where: { projectId }, data: { doc: toJson(parsed.data) } });
      // version d'autosauvegarde au plus toutes les 10 minutes
      const last = await db.siteVersion.findFirst({ where: { siteId: site.id }, orderBy: { createdAt: "desc" } });
      if (!last || Date.now() - last.createdAt.getTime() > 10 * 60_000) await db.siteVersion.create({ data: { siteId: site.id, doc: toJson(parsed.data), label: "Sauvegarde automatique", source: "AUTOSAVE" } });
    }
    return { ok: true, message: label ? "Version enregistrée" : "", data: { savedAt: new Date().toISOString() } };
  });
}

export async function aiEditSite(projectId: string, docJson: string, instruction: string, pageId: string | null, sectionId: string | null, clientMode = false): Promise<ActionResult<{ doc: SiteDoc; summary: string; errors: string[] }>> {
  return run(async () => {
    await assertAdmin();
    if (!instruction.trim()) return { ok: false, message: "Instruction vide" };
    const parsed = safeParseSiteDoc(JSON.parse(docJson));
    if (!parsed.success) return { ok: false, message: "Document courant invalide" };
    const assets = await db.asset.findMany({ where: { projectId, kind: { in: ["PHOTO", "GENERATED", "LOGO"] } } });
    const r = await editSiteWithAI(parsed.data, instruction, { pageId, sectionId, images: assets.map((a) => ({ url: fileUrl(a.path), alt: a.alt || a.filename })), clientMode });
    await saveDoc(projectId, r.doc, `IA : ${instruction.slice(0, 80)}`, "AI_EDIT");
    const p = await db.project.findUniqueOrThrow({ where: { id: projectId } });
    await logActivity("SITE_EDITED", `Site modifié (IA) : « ${instruction.slice(0, 60)} »`, { projectId, clientId: p.clientId });
    return { ok: true, message: r.summary, data: { doc: r.doc, summary: r.summary, errors: r.errors } };
  });
}

/** Relecture : l'IA analyse le site courant, liste les problèmes et prépare les corrections (sans les appliquer). */
export async function aiReviewSite(projectId: string, docJson: string): Promise<ActionResult<{ summary: string; issues: ReviewIssue[]; ops: string; willApply: number }>> {
  return run(async () => {
    await assertAdmin();
    const parsed = safeParseSiteDoc(JSON.parse(docJson));
    if (!parsed.success) return { ok: false, message: "Document courant invalide" };
    const r = await reviewSiteWithAI(parsed.data);
    return { ok: true, message: r.summary, data: { summary: r.summary, issues: r.issues, ops: JSON.stringify(r.ops), willApply: r.willApply } };
  });
}

/** Applique des corrections (relecture) au document courant de l'éditeur et l'enregistre. */
export async function aiApplyOps(projectId: string, docJson: string, opsJson: string, label: string): Promise<ActionResult<{ doc: SiteDoc; applied: number; errors: string[] }>> {
  return run(async () => {
    await assertAdmin();
    const parsed = safeParseSiteDoc(JSON.parse(docJson));
    if (!parsed.success) return { ok: false, message: "Document courant invalide" };
    const r = applyOps(parsed.data, JSON.parse(opsJson) as Op[]);
    if (!r.applied) return { ok: false, message: r.errors[0] ?? "Aucune correction à appliquer" };
    const doc = enforceReadableTheme(r.doc);
    await saveDoc(projectId, doc, label, "AI_EDIT");
    const p = await db.project.findUniqueOrThrow({ where: { id: projectId } });
    await logActivity("SITE_EDITED", `Corrections automatiques appliquées (${r.applied})`, { projectId, clientId: p.clientId });
    return { ok: true, message: `${r.applied} correction(s) appliquée(s)${r.errors.length ? `, ${r.errors.length} ignorée(s)` : ""}`, data: { doc, applied: r.applied, errors: r.errors } };
  });
}

/** Applique des opérations (ex : suggestions SEO) au site enregistré. */
export async function applySiteOps(projectId: string, opsJson: string, label: string): Promise<ActionResult> {
  return run(async () => {
    await assertAdmin();
    const site = await db.site.findUniqueOrThrow({ where: { projectId } });
    const parsed = safeParseSiteDoc(site.doc);
    if (!parsed.success) return { ok: false, message: "Site invalide" };
    const r = applyOps(parsed.data, JSON.parse(opsJson) as Op[]);
    if (!r.applied) return { ok: false, message: r.errors[0] ?? "Aucune modification appliquée" };
    await saveDoc(projectId, enforceReadableTheme(r.doc), label, "AI_EDIT");
    revalidatePath(`/seo/${projectId}`);
    return { ok: true, message: `${r.applied} correction(s) appliquée(s)${r.errors.length ? `, ${r.errors.length} ignorée(s)` : ""}` };
  });
}

export async function seoAnalyze(projectId: string, keywords: string) {
  return run(async () => {
    await assertAdmin();
    const site = await db.site.findUniqueOrThrow({ where: { projectId } });
    const parsed = safeParseSiteDoc(site.doc);
    if (!parsed.success) return { ok: false, message: "Site invalide" };
    const r = await analyzeSeoWithAI(parsed.data, keywords);
    return { ok: true, message: "Analyse terminée", data: r };
  });
}

export async function restoreVersion(versionId: string) {
  return run(async () => {
    await assertAdmin();
    const v = await db.siteVersion.findUniqueOrThrow({ where: { id: versionId }, include: { site: true } });
    await saveDoc(v.site.projectId, v.doc as unknown as SiteDoc, `Restauration : ${v.label}`, "RESTORE");
    return { ok: true, message: "Version restaurée", data: { doc: v.doc } };
  });
}

export async function getVersionDoc(versionId: string) {
  await assertAdmin();
  const v = await db.siteVersion.findUniqueOrThrow({ where: { id: versionId } });
  return v.doc as unknown as SiteDoc;
}

export async function listVersions(projectId: string) {
  await assertAdmin();
  const site = await db.site.findUnique({ where: { projectId } });
  if (!site) return [];
  const v = await db.siteVersion.findMany({ where: { siteId: site.id }, orderBy: { createdAt: "desc" }, take: 60, select: { id: true, label: true, source: true, createdAt: true } });
  return v.map((x) => ({ ...x, createdAt: x.createdAt.toISOString() }));
}

export async function duplicateSite(projectId: string, targetProjectId: string) {
  return run(async () => {
    await assertAdmin();
    const site = await db.site.findUniqueOrThrow({ where: { projectId } });
    await saveDoc(targetProjectId, site.doc as unknown as SiteDoc, "Dupliqué depuis un autre projet", "TEMPLATE");
    return { ok: true, message: "Site dupliqué", redirect: `/createur/${targetProjectId}` };
  });
}

export async function saveAsTemplate(projectId: string, name: string, category: string) {
  return run(async () => {
    await assertAdmin();
    const site = await db.site.findUniqueOrThrow({ where: { projectId } });
    const t = await db.template.create({ data: { name: name || "Nouveau template", category: category || "autre", description: "Créé depuis un site client", doc: toJson(site.doc ?? {}) } });
    revalidatePath("/templates");
    return { ok: true, message: "Enregistré dans la bibliothèque de templates", data: { id: t.id } };
  });
}

export async function generateImages(projectId: string, subject: string, kind: "hero" | "service" | "product" | "banner" | "ambiance", size: ImageSize, n: number): Promise<ActionResult<{ assets: { id: string; url: string; alt: string }[] }>> {
  return run(async () => {
    await assertAdmin();
    if (!subject.trim()) return { ok: false, message: "Décrivez l'image souhaitée" };
    const p = await db.project.findUniqueOrThrow({ where: { id: projectId }, include: { client: true, site: true } });
    const doc = p.site ? safeParseSiteDoc(p.site.doc) : null;
    const theme = doc?.success ? doc.data.theme : null;
    const prompt = buildImagePrompt({ subject, business: p.client.company, sector: p.sector, style: theme ? `${theme.style} style website` : undefined, palette: theme ? [theme.colors.primary, theme.colors.accent, theme.colors.bg] : undefined, kind });
    const imgs = await getImageProvider().generate(prompt, { size, n });
    const out: { id: string; url: string; alt: string }[] = [];
    for (const img of imgs) {
      const s = await saveBuffer(img.data, img.mime, "uploads/generated");
      const a = await db.asset.create({ data: { projectId, clientId: p.clientId, kind: "GENERATED", source: "AI", path: s.path, filename: `ia-${kind}.png`, mime: s.mime, size: s.size, alt: subject.slice(0, 140), meta: { prompt, revisedPrompt: img.revisedPrompt ?? "" } } });
      out.push({ id: a.id, url: fileUrl(a.path), alt: a.alt });
    }
    return { ok: true, message: `${out.length} image(s) générée(s)`, data: { assets: out } };
  });
}

export async function editImage(assetId: string, instruction: string): Promise<ActionResult<{ asset: { id: string; url: string; alt: string } }>> {
  return run(async () => {
    await assertAdmin();
    const src = await db.asset.findUniqueOrThrow({ where: { id: assetId } });
    const buf = await readStored(src.path);
    const [img] = await getImageProvider().edit({ data: buf, mime: src.mime }, `${instruction}. Keep it realistic and professional, no text, no watermark.`, { size: "1536x1024" });
    const s = await saveBuffer(img.data, img.mime, "uploads/generated");
    const a = await db.asset.create({ data: { projectId: src.projectId, clientId: src.clientId, kind: "GENERATED", source: "AI", path: s.path, filename: `ia-retouche.png`, mime: s.mime, size: s.size, alt: src.alt, meta: { from: src.id, instruction } } });
    return { ok: true, message: "Image retravaillée", data: { asset: { id: a.id, url: fileUrl(a.path), alt: a.alt } } };
  });
}

export async function aiWrite(prompt: string): Promise<ActionResult<{ text: string }>> {
  return run(async () => {
    await assertAdmin();
    return { ok: true, message: "", data: { text: await writeTextWithAI(prompt) } };
  });
}
