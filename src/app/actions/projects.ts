"use server";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { assertAdmin } from "@/lib/auth";
import { fd, run, type ActionResult } from "@/lib/action";
import { logActivity } from "@/lib/activity";
import { BriefSchema, parseBrief, parseHoursText, parseServicesText } from "@/lib/brief";
import { PROJECT_STATUS_KEYS, projectStatus, SITE_TYPES } from "@/lib/constants";
import { deleteStored, saveUpload, saveBuffer, readStored, fileUrl, trimLogo, mimeFromPath } from "@/lib/storage";
import { parseEuros } from "@/lib/money";
import { getSettings } from "@/lib/queries";

const OptionSel = z.object({ optionId: z.string(), quantity: z.number().int().min(1).max(999), unitPrice: z.number().int().min(0).optional() });

const CreatePayload = z.object({
  clientId: z.string().optional(),
  newClient: z.object({ company: z.string().min(1, "Nom de l'entreprise requis"), firstName: z.string().default(""), lastName: z.string().default(""), phone: z.string().default(""), email: z.string().default(""), city: z.string().default("") }).optional(),
  name: z.string().min(1, "Nom du projet requis").max(160),
  sector: z.string().max(120),
  siteType: z.enum(SITE_TYPES.map((s) => s.key) as [string, ...string[]]),
  brief: BriefSchema,
  packId: z.string().nullable(),
  customPackPrice: z.number().int().min(0).nullable().default(null),
  options: z.array(OptionSel),
  discountType: z.enum(["NONE", "PERCENT", "AMOUNT"]).default("NONE"),
  discountValue: z.number().int().min(0).default(0),
  dueDate: z.string().optional(),
  notes: z.string().default(""),
});

async function saveProjectFiles(projectId: string, clientId: string, logo: File | null, photos: File[], source: "ADMIN" | "CLIENT" = "ADMIN") {
  const out: { logoId?: string; photoIds: string[]; assets: { id: string; path: string; filename: string; kind: string; alt: string }[] } = { photoIds: [], assets: [] };
  if (logo) {
    const s = await saveUpload(logo, "uploads/logos");
    const a = await db.asset.create({ data: { projectId, clientId, kind: "LOGO", source, path: s.path, filename: logo.name.slice(0, 200), mime: s.mime, size: s.size, meta: {} } });
    out.logoId = a.id;
    out.assets.push({ id: a.id, path: a.path, filename: a.filename, kind: a.kind, alt: a.alt });
  }
  for (const p of photos.slice(0, 40)) {
    const s = await saveUpload(p, "uploads/photos");
    const a = await db.asset.create({ data: { projectId, clientId, kind: "PHOTO", source, path: s.path, filename: p.name.slice(0, 200), mime: s.mime, size: s.size, alt: "", meta: {} } });
    out.photoIds.push(a.id);
    out.assets.push({ id: a.id, path: a.path, filename: a.filename, kind: a.kind, alt: a.alt });
  }
  return out;
}

export async function createProject(form: FormData): Promise<ActionResult<{ id: string }>> {
  return run(async () => {
    await assertAdmin();
    const f = fd(form);
    const payload = CreatePayload.parse(JSON.parse(f.raw("payload") || "{}"));
    const settings = await getSettings();
    let clientId = payload.clientId;
    if (!clientId) {
      if (!payload.newClient) return { ok: false, message: "Sélectionnez ou créez un client." };
      const c = await db.client.create({ data: { ...payload.newClient, sector: payload.sector, socials: {} } });
      clientId = c.id;
      await logActivity("CLIENT_CREATED", `Nouveau client : ${c.company}`, { clientId });
    }
    const client = await db.client.findUniqueOrThrow({ where: { id: clientId } });
    const pack = payload.packId ? await db.pack.findUnique({ where: { id: payload.packId } }) : null;
    const opts = payload.options.length ? await db.option.findMany({ where: { id: { in: payload.options.map((o) => o.optionId) } } }) : [];
    const brief = { ...payload.brief, businessName: payload.brief.businessName || client.company };
    const due = payload.dueDate ? new Date(payload.dueDate) : new Date(Date.now() + (pack?.deliveryDays ?? settings.defaultDeliveryDays) * 86400000);
    const p = await db.project.create({
      data: {
        name: payload.name, clientId, packId: pack?.id ?? null, sector: payload.sector, siteType: payload.siteType, brief,
        status: "QUOTE_TODO", notes: payload.notes, discountType: payload.discountType, discountValue: payload.discountValue,
        customPackPrice: pack?.isCustom ? payload.customPackPrice : null, dueDate: isNaN(due.getTime()) ? null : due,
        priority: pack?.slug === "premium", siteName: client.company,
        options: {
          create: payload.options.flatMap((sel) => {
            const o = opts.find((x) => x.id === sel.optionId);
            return o ? [{ optionId: o.id, name: o.name, unitPrice: sel.unitPrice ?? o.price, quantity: sel.quantity, billing: o.billing, category: o.category }] : [];
          }),
        },
        tasks: { create: [{ title: "Récupérer logo, photos et textes" }, { title: "Envoyer le devis" }, { title: "Générer le site" }, { title: "Présenter le site au client" }, { title: "Publier" }] },
      },
    });
    const files = await saveProjectFiles(p.id, clientId, f.file("logo"), f.files("photos"));
    if (files.logoId || files.photoIds.length) {
      await db.project.update({ where: { id: p.id }, data: { brief: { ...brief, logoAssetId: files.logoId ?? "", photoAssetIds: files.photoIds } } });
    }
    if (client.status === "PROSPECT") await db.client.update({ where: { id: clientId }, data: { status: "ACTIVE" } });
    await logActivity("PROJECT_CREATED", `Nouveau projet : ${p.name} (${pack?.name ?? "sans pack"})`, { clientId, projectId: p.id });
    revalidatePath("/projets");
    revalidatePath("/");
    return { ok: true, message: "Projet créé", data: { id: p.id } };
  });
}

export async function setProjectStatus(id: string, status: string) {
  return run(async () => {
    await assertAdmin();
    if (!PROJECT_STATUS_KEYS.includes(status as (typeof PROJECT_STATUS_KEYS)[number])) return { ok: false, message: "Statut inconnu" };
    const p = await db.project.update({ where: { id }, data: { status } });
    await logActivity(status === "DONE" ? "PROJECT_DONE" : "PROJECT_STATUS", `${p.name} → ${projectStatus(status).label}`, { clientId: p.clientId, projectId: id });
    revalidatePath(`/projets/${id}`);
    revalidatePath("/projets");
    return { ok: true, message: `Statut : ${projectStatus(status).label}` };
  });
}

export async function setProjectStatusForm(id: string, form: FormData) {
  return setProjectStatus(id, fd(form).s("status"));
}

export async function updateBrief(id: string, form: FormData) {
  return run(async () => {
    await assertAdmin();
    const f = fd(form);
    const p = await db.project.findUniqueOrThrow({ where: { id } });
    const cur = parseBrief(p.brief);
    const brief = BriefSchema.parse({
      ...cur,
      businessName: f.s("businessName"), description: f.s("description"), targetAudience: f.s("targetAudience"), strengths: f.s("strengths"),
      services: parseServicesText(f.raw("services")), pricesText: f.s("pricesText"), hours: parseHoursText(f.raw("hours")),
      phone: f.s("phone"), whatsapp: f.s("whatsapp"), email: f.s("email"), address: f.s("address"), city: f.s("city"), postalCode: f.s("postalCode"),
      zone: f.s("zone"), style: f.s("style"), colors: f.s("colors"), inspirations: f.s("inspirations"), features: f.all("features"),
      menuText: f.raw("menuText"), team: f.s("team"), extra: f.raw("extra"), instructions: f.raw("instructions"), bookingUrl: f.s("bookingUrl"),
      socials: Object.fromEntries(["instagram", "facebook", "tiktok", "linkedin", "google"].map((k) => [k, f.s(`social_${k}`)]).filter(([, v]) => v)),
    });
    await db.project.update({ where: { id }, data: { brief, name: f.s("projectName") || p.name, sector: f.s("sector") || p.sector, siteType: f.s("siteType") || p.siteType } });
    revalidatePath(`/projets/${id}`);
    return { ok: true, message: "Informations enregistrées" };
  });
}

const PricingPayload = z.object({
  packId: z.string().nullable(),
  customPackPrice: z.number().int().min(0).nullable(),
  options: z.array(OptionSel),
  discountType: z.enum(["NONE", "PERCENT", "AMOUNT"]),
  discountValue: z.number().int().min(0),
  revisionsIncludedOverride: z.number().int().min(0).max(100).nullable(),
  extraRevisionPrice: z.number().int().min(0).nullable(),
});

export async function updatePricing(id: string, form: FormData) {
  return run(async () => {
    await assertAdmin();
    const data = PricingPayload.parse(JSON.parse(fd(form).raw("payload") || "{}"));
    const pack = data.packId ? await db.pack.findUnique({ where: { id: data.packId } }) : null;
    const opts = await db.option.findMany({ where: { id: { in: data.options.map((o) => o.optionId) } } });
    const existing = await db.projectOption.findMany({ where: { projectId: id } });
    await db.$transaction([
      db.projectOption.deleteMany({ where: { projectId: id, optionId: { not: null } } }), // les lignes libres (ex : NFC) sont conservées
      db.project.update({
        where: { id },
        data: {
          packId: pack?.id ?? null, customPackPrice: pack?.isCustom ? data.customPackPrice : null, discountType: data.discountType, discountValue: data.discountValue,
          revisionsIncludedOverride: data.revisionsIncludedOverride, extraRevisionPrice: data.extraRevisionPrice,
          options: {
            create: data.options.flatMap((sel) => {
              const o = opts.find((x) => x.id === sel.optionId);
              const prev = existing.find((x) => x.optionId === sel.optionId);
              return o ? [{ optionId: o.id, name: prev?.name ?? o.name, unitPrice: sel.unitPrice ?? prev?.unitPrice ?? o.price, quantity: sel.quantity, billing: o.billing, category: o.category }] : [];
            }),
          },
        },
      }),
    ]);
    revalidatePath(`/projets/${id}`);
    return { ok: true, message: "Tarification mise à jour" };
  });
}

export async function setProjectBilingual(id: string, on: boolean) {
  return run(async () => {
    await assertAdmin();
    const p = await db.project.findUniqueOrThrow({ where: { id } });
    const brief = BriefSchema.parse({ ...parseBrief(p.brief), bilingualNL: on });
    await db.project.update({ where: { id }, data: { brief } });
    revalidatePath(`/projets/${id}`);
    return { ok: true, message: on ? "Version néerlandaise activée — elle sera générée à la prochaine publication." : "Version néerlandaise désactivée." };
  });
}

export async function updateProjectMeta(id: string, form: FormData) {
  return run(async () => {
    await assertAdmin();
    const f = fd(form);
    const due = f.s("dueDate");
    await db.project.update({ where: { id }, data: { notes: f.raw("notes"), dueDate: due ? new Date(due) : null, priority: f.b("priority") } });
    revalidatePath(`/projets/${id}`);
    return { ok: true, message: "Enregistré" };
  });
}

export async function addTask(projectId: string, form: FormData) {
  return run(async () => {
    await assertAdmin();
    const title = fd(form).s("title");
    if (!title) return { ok: false, message: "Intitulé requis" };
    await db.projectTask.create({ data: { projectId, title: title.slice(0, 200) } });
    revalidatePath(`/projets/${projectId}`);
    return { ok: true, message: "" };
  });
}

export async function toggleTask(id: string) {
  return run(async () => {
    await assertAdmin();
    const t = await db.projectTask.findUniqueOrThrow({ where: { id } });
    await db.projectTask.update({ where: { id }, data: { done: !t.done } });
    revalidatePath(`/projets/${t.projectId}`);
    return { ok: true, message: "" };
  });
}

export async function deleteTask(id: string) {
  return run(async () => {
    await assertAdmin();
    const t = await db.projectTask.delete({ where: { id } });
    revalidatePath(`/projets/${t.projectId}`);
    return { ok: true, message: "" };
  });
}

export async function deleteProject(id: string) {
  return run(async () => {
    await assertAdmin();
    const assets = await db.asset.findMany({ where: { projectId: id } });
    await db.project.delete({ where: { id } });
    for (const a of assets) await deleteStored(a.path);
    revalidatePath("/projets");
    return { ok: true, message: "Projet supprimé", redirect: "/projets" };
  });
}

export async function uploadAssets(projectId: string, form: FormData) {
  return run(async () => {
    await assertAdmin();
    const f = fd(form);
    const p = await db.project.findUniqueOrThrow({ where: { id: projectId } });
    const kind = f.s("kind") === "LOGO" ? "LOGO" : "PHOTO";
    const files = f.files("files");
    if (!files.length) return { ok: false, message: "Aucun fichier sélectionné" };
    const res = await saveProjectFiles(projectId, p.clientId, kind === "LOGO" ? files[0] : null, kind === "LOGO" ? [] : files);
    const b = parseBrief(p.brief);
    await db.project.update({ where: { id: projectId }, data: { brief: { ...b, logoAssetId: res.logoId ?? b.logoAssetId, photoAssetIds: [...b.photoAssetIds, ...res.photoIds] } } });
    revalidatePath(`/projets/${projectId}`);
    return { ok: true, message: `${files.length} fichier(s) ajouté(s)`, data: { assets: res.assets.map((a) => ({ id: a.id, url: fileUrl(a.path), alt: a.alt, filename: a.filename, kind: a.kind })) } };
  });
}

export async function updateAssetAlt(id: string, form: FormData) {
  return run(async () => {
    await assertAdmin();
    await db.asset.update({ where: { id }, data: { alt: fd(form).s("alt").slice(0, 200) } });
    return { ok: true, message: "Texte alternatif enregistré" };
  });
}

export async function deleteAsset(id: string) {
  return run(async () => {
    await assertAdmin();
    const a = await db.asset.delete({ where: { id } });
    await deleteStored(a.path);
    if (a.projectId) revalidatePath(`/projets/${a.projectId}`);
    return { ok: true, message: "Fichier supprimé" };
  });
}

/**
 * Duplique un projet : nouveau projet (même client), options, images (copies de
 * fichiers indépendantes) et site (avec URLs d'images re-mappées). Idéal pour
 * repartir d'un projet existant comme base pour un nouveau client similaire.
 */
export async function duplicateProject(projectId: string): Promise<ActionResult<{ id: string }>> {
  return run<{ id: string }>(async () => {
    await assertAdmin();
    const src = await db.project.findUniqueOrThrow({ where: { id: projectId }, include: { options: true, site: true, assets: true } });
    const np = await db.project.create({ data: {
      name: `${src.name} (copie)`, clientId: src.clientId, packId: src.packId, sector: src.sector, siteType: src.siteType,
      status: "IN_CREATION", brief: src.brief as object, notes: src.notes, discountType: src.discountType, discountValue: src.discountValue,
      customPackPrice: src.customPackPrice, revisionsIncludedOverride: src.revisionsIncludedOverride, extraRevisionPrice: src.extraRevisionPrice, priority: src.priority,
    } });
    for (const o of src.options) await db.projectOption.create({ data: { projectId: np.id, optionId: o.optionId, name: o.name, unitPrice: o.unitPrice, quantity: o.quantity, billing: o.billing, category: o.category } });
    // Copie des images (fichiers indépendants) + tables de correspondance.
    const urlMap = new Map<string, string>();
    const idMap = new Map<string, string>();
    for (const a of src.assets) {
      try {
        const buf = await readStored(a.path);
        const stored = await saveBuffer(buf, a.mime, a.kind === "LOGO" ? "uploads/logos" : "uploads/photos");
        const na = await db.asset.create({ data: { projectId: np.id, clientId: a.clientId, kind: a.kind, source: a.source, path: stored.path, filename: a.filename, mime: stored.mime, size: stored.size, alt: a.alt, meta: (a.meta ?? {}) as object } });
        urlMap.set(fileUrl(a.path), fileUrl(stored.path));
        idMap.set(a.id, na.id);
      } catch { /* fichier illisible : ignoré */ }
    }
    // Brief : re-mappe les identifiants d'images.
    const b = parseBrief(src.brief);
    await db.project.update({ where: { id: np.id }, data: { brief: { ...b, logoAssetId: b.logoAssetId ? (idMap.get(b.logoAssetId) ?? b.logoAssetId) : b.logoAssetId, photoAssetIds: (b.photoAssetIds ?? []).map((x) => idMap.get(x) ?? x) } as object } });
    // Site : re-mappe les URLs d'images dans le document.
    if (src.site) {
      let docStr = JSON.stringify(src.site.doc);
      for (const [oldU, newU] of urlMap) docStr = docStr.split(oldU).join(newU);
      await db.site.create({ data: { projectId: np.id, doc: JSON.parse(docStr) as object } });
    }
    await logActivity("PROJECT_CREATED", `Projet dupliqué : ${np.name}`, { projectId: np.id, clientId: np.clientId });
    revalidatePath("/projets");
    return { ok: true, message: "Projet dupliqué", redirect: `/projets/${np.id}` };
  });
}

export async function quickPrice(input: string) {
  return parseEuros(input);
}

/** Nettoie un logo déjà enregistré (fond uni rendu transparent, marges vides retirées) et renvoie l'URL de la version recadrée. */
export async function trimLogoFile(url: string): Promise<ActionResult<{ url: string }>> {
  return run(async () => {
    await assertAdmin();
    const ref = url.startsWith("/api/files/") ? decodeURIComponent(url.slice("/api/files/".length)) : url;
    const buf = await readStored(ref);
    const out = await trimLogo(buf, mimeFromPath(ref));
    if (out === buf) return { ok: true, message: "Le logo est déjà propre (fond transparent, bien cadré).", data: { url } };
    const s = await saveBuffer(out, "image/png", "uploads/logos");
    return { ok: true, message: "Logo nettoyé : fond retiré et recadré", data: { url: fileUrl(s.path) } };
  });
}
