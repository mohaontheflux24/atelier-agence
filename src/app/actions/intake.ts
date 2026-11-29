"use server";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { assertAdmin } from "@/lib/auth";
import { fd, run } from "@/lib/action";
import { logActivity } from "@/lib/activity";
import { token } from "@/lib/utils";
import { buildQuestions, mergeAnswersIntoBrief, type IntakeAnswers, type IntakeQuestion } from "@/lib/intake/questions";
import { parseBrief } from "@/lib/brief";
import { saveUpload } from "@/lib/storage";

export async function createIntakeForm(projectId: string, form: FormData) {
  return run(async () => {
    await assertAdmin();
    const p = await db.project.findUniqueOrThrow({ where: { id: projectId }, include: { client: true } });
    const sector = fd(form).s("sector") || p.sector || p.client.sector;
    const { sectorKey, title, questions } = buildQuestions(sector);
    const days = fd(form).n("days", 30);
    const f = await db.intakeForm.create({ data: { projectId, token: token(), title, sectorKey, questions: questions as object[], answers: {}, expiresAt: days > 0 ? new Date(Date.now() + days * 86400000) : null } });
    if (["PROSPECT", "QUOTE_TODO"].includes(p.status)) await db.project.update({ where: { id: projectId }, data: { status: "INFO_PENDING" } });
    await logActivity("INTAKE_SENT", `Formulaire de collecte créé pour ${p.client.company}`, { projectId, clientId: p.clientId });
    revalidatePath(`/projets/${projectId}`);
    return { ok: true, message: "Lien de formulaire créé", data: { token: f.token } };
  });
}

export async function deleteIntakeForm(id: string) {
  return run(async () => {
    await assertAdmin();
    const f = await db.intakeForm.delete({ where: { id } });
    revalidatePath(`/projets/${f.projectId}`);
    return { ok: true, message: "Formulaire supprimé" };
  });
}

export async function reopenIntakeForm(id: string) {
  return run(async () => {
    await assertAdmin();
    const f = await db.intakeForm.update({ where: { id }, data: { status: "SENT" } });
    revalidatePath(`/projets/${f.projectId}`);
    return { ok: true, message: "Formulaire rouvert : le client peut à nouveau le compléter" };
  });
}

/** PUBLIC — soumission par le client (aucune session requise, accès par jeton). */
export async function submitIntake(tok: string, form: FormData) {
  return run(async () => {
    const f = await db.intakeForm.findUnique({ where: { token: tok }, include: { project: true } });
    if (!f) return { ok: false, message: "Lien invalide" };
    if (f.expiresAt && f.expiresAt < new Date()) return { ok: false, message: "Ce lien a expiré. Contactez-nous pour en recevoir un nouveau." };
    if (f.status === "SUBMITTED" || f.status === "IMPORTED") return { ok: false, message: "Ce formulaire a déjà été envoyé. Merci !" };
    const questions = f.questions as unknown as IntakeQuestion[];
    const r = fd(form);
    const answers: IntakeAnswers = {};
    for (const q of questions) {
      if (q.type === "logo" || q.type === "photos") continue;
      const v = q.type === "multi" ? r.all(q.id).map((x) => x.slice(0, 200)).slice(0, 30) : r.raw(q.id).slice(0, 8000).trim();
      if (q.required && (!v || (Array.isArray(v) && !v.length))) return { ok: false, message: `Champ requis : ${q.label}` };
      answers[q.id] = v;
    }
    const logo = r.file("logo");
    const photos = r.files("photos").slice(0, 20);
    const ids: string[] = [];
    let logoId = "";
    if (logo) {
      const s = await saveUpload(logo, "uploads/logos");
      logoId = (await db.asset.create({ data: { projectId: f.projectId, clientId: f.project.clientId, kind: "LOGO", source: "CLIENT", path: s.path, filename: logo.name.slice(0, 200), mime: s.mime, size: s.size, meta: {} } })).id;
    }
    for (const p of photos) {
      const s = await saveUpload(p, "uploads/photos");
      ids.push((await db.asset.create({ data: { projectId: f.projectId, clientId: f.project.clientId, kind: "PHOTO", source: "CLIENT", path: s.path, filename: p.name.slice(0, 200), mime: s.mime, size: s.size, meta: {} } })).id);
    }
    // Import automatique dans la fiche projet
    const brief = mergeAnswersIntoBrief(parseBrief(f.project.brief), questions, answers);
    if (logoId) brief.logoAssetId = logoId;
    brief.photoAssetIds = [...brief.photoAssetIds, ...ids];
    await db.$transaction([
      db.intakeForm.update({ where: { id: f.id }, data: { answers: { ...answers, _files: { logo: logoId, photos: ids } }, status: "IMPORTED", submittedAt: new Date() } }),
      db.project.update({ where: { id: f.projectId }, data: { brief, status: ["PROSPECT", "INFO_PENDING"].includes(f.project.status) ? "INFO_RECEIVED" : f.project.status } }),
    ]);
    await logActivity("INTAKE_SUBMITTED", `Informations reçues du client (${f.project.name})`, { projectId: f.projectId, clientId: f.project.clientId });
    return { ok: true, message: "Merci ! Vos informations ont bien été envoyées." };
  });
}

/** Depuis la fiche client : crée un projet minimal + son formulaire de collecte, et renvoie vers l'onglet Collecte. */
export async function startIntakeForClient(clientId: string) {
  return run(async () => {
    await assertAdmin();
    const c = await db.client.findUniqueOrThrow({ where: { id: clientId } });
    const sector = c.sector || "";
    const { sectorKey, title, questions } = buildQuestions(sector);
    const p = await db.project.create({
      data: {
        name: `Site ${c.company}`, clientId, sector, siteType: "VITRINE_MULTI", status: "INFO_PENDING", brief: {}, siteName: c.company,
        tasks: { create: [{ title: "Récupérer les informations (formulaire client)" }, { title: "Préparer le devis" }, { title: "Générer le site" }] },
      },
    });
    await db.intakeForm.create({ data: { projectId: p.id, token: token(), title, sectorKey, questions: questions as object[], answers: {}, expiresAt: new Date(Date.now() + 30 * 86400000) } });
    if (c.status === "PROSPECT") await db.client.update({ where: { id: clientId }, data: { status: "ACTIVE" } });
    await logActivity("INTAKE_SENT", `Formulaire de collecte créé pour ${c.company}`, { clientId, projectId: p.id });
    revalidatePath("/projets");
    revalidatePath(`/clients/${clientId}`);
    return { ok: true, message: "Formulaire de collecte créé", redirect: `/projets/${p.id}?tab=collecte` };
  });
}
