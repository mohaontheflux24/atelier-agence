"use server";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { assertAdmin } from "@/lib/auth";
import { fd, run } from "@/lib/action";
import { logActivity } from "@/lib/activity";
import { safeParseSiteDoc, type SiteDoc } from "@/lib/site/schema";
import { addDomain, buildDeploymentFiles, createDeployment, deployStatus, getDeployment, getDomainConfig, mapReadyState, verifyDomain } from "@/lib/deploy/vercel";
import { appUrl, slugify } from "@/lib/utils";
import { parseBrief } from "@/lib/brief";
import { aiStatus, translateSiteToNL } from "@/lib/ai/claude";

const normDomain = (d: string) => d.trim().toLowerCase().replace(/^https?:\/\//, "").replace(/\/.*$/, "");

export async function publishSite(projectId: string, versionId?: string) {
  return run(async () => {
    await assertAdmin();
    if (!deployStatus().configured) return { ok: false, message: "Publication non configurée : ajoutez VERCEL_TOKEN (ou exportez le site en ZIP)." };
    const p = await db.project.findUniqueOrThrow({ where: { id: projectId }, include: { site: true, client: true } });
    if (!p.site) return { ok: false, message: "Aucun site à publier" };
    const source = versionId ? (await db.siteVersion.findUniqueOrThrow({ where: { id: versionId } })).doc : p.site.doc;
    const parsed = safeParseSiteDoc(source);
    if (!parsed.success) return { ok: false, message: "Document de site invalide" };
    const dep = await db.deployment.create({ data: { projectId, status: "PENDING", versionId: versionId ?? null } });
    try {
      const base = p.domain ? `https://${p.domain}` : undefined;
      const brief = parseBrief(p.brief);
      let nlDoc: SiteDoc | null = null;
      if (brief.bilingualNL && aiStatus().configured) {
        try { nlDoc = await translateSiteToNL(parsed.data); } catch { nlDoc = null; /* en cas d'échec, on publie au moins la version FR */ }
      }
      const files = await buildDeploymentFiles(parsed.data, { canonicalBase: base, formEndpoint: appUrl(`/api/public/forms/${p.id}`), track: { endpoint: appUrl("/api/track"), id: p.id }, nlDoc });
      const name = p.vercelProjectId ? p.tempSubdomain || slugify(p.client.company) : p.tempSubdomain || `site-${slugify(p.client.company)}`;
      const v = await createDeployment(name, files);
      const status = mapReadyState(v.readyState);
      await db.deployment.update({ where: { id: dep.id }, data: { providerId: v.id, url: v.url ? `https://${v.url}` : "", status } });
      await db.project.update({ where: { id: projectId }, data: { status: "PUBLISHING", vercelProjectId: v.projectId ?? p.vercelProjectId, tempSubdomain: name, hostingProvider: "Vercel" } });
      revalidatePath(`/domaines/${projectId}`);
      return { ok: true, message: "Déploiement lancé : vérifiez le statut dans quelques secondes." };
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      await db.deployment.update({ where: { id: dep.id }, data: { status: "ERROR", error: msg.slice(0, 1000) } });
      await logActivity("DEPLOY_FAILED", `Échec de publication : ${msg.slice(0, 120)}`, { projectId, clientId: p.clientId });
      revalidatePath(`/domaines/${projectId}`);
      return { ok: false, message: msg };
    }
  });
}

export async function refreshDeployment(deploymentId: string) {
  return run(async () => {
    await assertAdmin();
    const d = await db.deployment.findUniqueOrThrow({ where: { id: deploymentId }, include: { project: true } });
    if (!d.providerId) return { ok: false, message: "Déploiement sans identifiant fournisseur" };
    const v = await getDeployment(d.providerId);
    const status = mapReadyState(v.readyState);
    await db.deployment.update({ where: { id: d.id }, data: { status, error: v.errorMessage ?? "" } });
    if (status === "READY" && d.status !== "READY") {
      const prodUrl = d.project.domain ? `https://${d.project.domain}` : (v.alias?.[0] ? `https://${v.alias[0]}` : d.url);
      await db.project.update({ where: { id: d.projectId }, data: { status: "PUBLISHED", publishedUrl: prodUrl, publishedAt: new Date(), sslStatus: d.project.domain ? d.project.sslStatus : "ACTIVE" } });
      await logActivity("SITE_PUBLISHED", `Site publié : ${prodUrl}`, { projectId: d.projectId, clientId: d.project.clientId });
    }
    if (status === "ERROR") await logActivity("DEPLOY_FAILED", `Échec du déploiement (${v.errorMessage ?? "erreur de build"})`, { projectId: d.projectId, clientId: d.project.clientId });
    revalidatePath(`/domaines/${d.projectId}`);
    return { ok: true, message: status === "READY" ? "Site en ligne" : status === "ERROR" ? "Le déploiement a échoué" : "Déploiement toujours en cours" };
  });
}

export async function updateHosting(projectId: string, form: FormData) {
  return run(async () => {
    await assertAdmin();
    const f = fd(form);
    await db.project.update({ where: { id: projectId }, data: { siteName: f.s("siteName"), hostingProvider: f.s("hostingProvider"), tempSubdomain: slugify(f.s("tempSubdomain")), publishedUrl: f.s("publishedUrl") } });
    revalidatePath(`/domaines/${projectId}`);
    return { ok: true, message: "Informations enregistrées" };
  });
}

export async function connectDomain(projectId: string, form: FormData) {
  return run(async () => {
    await assertAdmin();
    const domain = normDomain(fd(form).s("domain"));
    if (!/^([a-z0-9-]+\.)+[a-z]{2,}$/.test(domain)) return { ok: false, message: "Nom de domaine invalide" };
    const p = await db.project.findUniqueOrThrow({ where: { id: projectId } });
    await db.project.update({ where: { id: projectId }, data: { domain, sslStatus: "PENDING" } });
    if (!p.vercelProjectId) {
      revalidatePath(`/domaines/${projectId}`);
      return { ok: true, message: "Domaine enregistré. Il sera rattaché à l'hébergement après la première publication." };
    }
    const r = await addDomain(p.vercelProjectId, domain);
    revalidatePath(`/domaines/${projectId}`);
    return { ok: true, message: r.verified ? "Domaine ajouté. Configurez les DNS puis vérifiez." : "Domaine ajouté : une vérification de propriété est requise (voir enregistrements DNS)." };
  });
}

export async function checkDomain(projectId: string) {
  return run(async () => {
    await assertAdmin();
    const p = await db.project.findUniqueOrThrow({ where: { id: projectId } });
    if (!p.domain) return { ok: false, message: "Aucun domaine" };
    if (!p.vercelProjectId) return { ok: false, message: "Publiez d'abord le site pour rattacher le domaine." };
    const [cfg, ver] = await Promise.all([getDomainConfig(p.domain), verifyDomain(p.vercelProjectId, p.domain).catch(() => ({ verified: false }))]);
    const ok = !cfg.misconfigured && ver.verified;
    await db.project.update({ where: { id: projectId }, data: { sslStatus: ok ? "ACTIVE" : "PENDING", ...(ok ? { publishedUrl: `https://${p.domain}` } : {}) } });
    revalidatePath(`/domaines/${projectId}`);
    return { ok: true, message: ok ? "DNS correctement configurés : certificat SSL émis automatiquement par Vercel." : "DNS pas encore configurés (ou propagation en cours)." };
  });
}

export async function markSubmissionRead(id: string) {
  return run(async () => {
    await assertAdmin();
    const s = await db.formSubmission.update({ where: { id }, data: { read: true } });
    revalidatePath(`/domaines/${s.projectId}`);
    return { ok: true, message: "" };
  });
}
