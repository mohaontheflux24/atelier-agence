"use server";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { assertAdmin } from "@/lib/auth";
import { fd, run } from "@/lib/action";
import { logActivity } from "@/lib/activity";
import { token } from "@/lib/utils";

export async function createPreviewLink(projectId: string, form: FormData) {
  return run(async () => {
    await assertAdmin();
    const site = await db.site.findUnique({ where: { projectId } });
    if (!site) return { ok: false, message: "Générez d'abord le site." };
    const days = fd(form).n("days", 30);
    const l = await db.previewLink.create({ data: { projectId, token: token(), expiresAt: days > 0 ? new Date(Date.now() + days * 86400000) : null } });
    const p = await db.project.findUniqueOrThrow({ where: { id: projectId } });
    if (["IN_CREATION", "IN_REVISION"].includes(p.status)) await db.project.update({ where: { id: projectId }, data: { status: "AWAITING_VALIDATION" } });
    revalidatePath(`/projets/${projectId}`);
    return { ok: true, message: "Lien d'aperçu créé", data: { token: l.token } };
  });
}

export async function revokePreviewLink(id: string) {
  return run(async () => {
    await assertAdmin();
    const l = await db.previewLink.update({ where: { id }, data: { active: false } });
    revalidatePath(`/projets/${l.projectId}`);
    return { ok: true, message: "Lien désactivé" };
  });
}

async function validLink(tok: string) {
  const l = await db.previewLink.findUnique({ where: { token: tok }, include: { project: true } });
  if (!l || !l.active || (l.expiresAt && l.expiresAt < new Date())) return null;
  return l;
}

/** PUBLIC — demande de correction envoyée par le client depuis l'aperçu privé. */
export async function submitClientRevision(tok: string, form: FormData) {
  return run(async () => {
    const l = await validLink(tok);
    if (!l) return { ok: false, message: "Lien invalide ou expiré" };
    if (l.approvedAt) return { ok: false, message: "Le site a déjà été validé. Contactez-nous pour toute nouvelle demande." };
    const f = fd(form);
    const title = f.s("title").slice(0, 200);
    if (!title) return { ok: false, message: "Décrivez la modification souhaitée" };
    const recent = await db.revisionRequest.count({ where: { projectId: l.projectId, source: "CLIENT", createdAt: { gt: new Date(Date.now() - 3600_000) } } });
    if (recent >= 30) return { ok: false, message: "Trop de demandes envoyées en peu de temps. Réessayez plus tard." };
    await db.revisionRequest.create({ data: { projectId: l.projectId, source: "CLIENT", title, description: f.raw("description").slice(0, 5000), pagePath: f.s("page").slice(0, 120), kind: "SIMPLE", status: "PENDING" } });
    await logActivity("REVISION_REQUESTED", `Le client demande : ${title}`, { projectId: l.projectId, clientId: l.project.clientId });
    return { ok: true, message: "Demande envoyée. Nous revenons vers vous rapidement." };
  });
}

/** PUBLIC — validation du site par le client. */
export async function approveSite(tok: string, form: FormData) {
  return run(async () => {
    const l = await validLink(tok);
    if (!l) return { ok: false, message: "Lien invalide ou expiré" };
    const name = fd(form).s("name").slice(0, 120);
    if (!name) return { ok: false, message: "Indiquez votre nom pour valider" };
    if (!fd(form).b("agree")) return { ok: false, message: "Cochez la case de validation" };
    await db.previewLink.update({ where: { id: l.id }, data: { approvedAt: new Date(), approvedBy: name } });
    await db.project.update({ where: { id: l.projectId }, data: { status: "READY_TO_PUBLISH" } });
    await logActivity("SITE_APPROVED", `Site validé par le client (${name})`, { projectId: l.projectId, clientId: l.project.clientId });
    return { ok: true, message: "Merci ! Votre site est validé, nous préparons sa mise en ligne." };
  });
}
