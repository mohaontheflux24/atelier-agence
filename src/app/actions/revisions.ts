"use server";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { assertAdmin } from "@/lib/auth";
import { fd, run } from "@/lib/action";
import { logActivity } from "@/lib/activity";
import { consumesQuota, decideBilling } from "@/lib/revisions";
import { extraRevisionPrice, getSettings, revisionsIncluded } from "@/lib/queries";
import { parseEuros } from "@/lib/money";

async function billingFor(revisionId: string, projectId: string, kind: string, customPrice: number | null) {
  const p = await db.project.findUniqueOrThrow({ where: { id: projectId }, include: { pack: true, revisions: true } });
  const s = await getSettings();
  const others = p.revisions.filter((r) => r.id !== revisionId && consumesQuota(r));
  const me = p.revisions.find((r) => r.id === revisionId);
  // les demandes plus anciennes passent en priorité dans le quota
  const alreadyCounted = me ? others.filter((r) => r.createdAt <= me.createdAt).length : others.length;
  return decideBilling({ kind, included: revisionsIncluded(p), alreadyCounted, unitPrice: extraRevisionPrice(p, s), customPrice });
}

export async function createRevision(projectId: string, form: FormData) {
  return run(async () => {
    await assertAdmin();
    const f = fd(form);
    const title = f.s("title");
    if (!title) return { ok: false, message: "Intitulé requis" };
    const kind = ["SIMPLE", "MAJOR", "BUGFIX"].includes(f.s("kind")) ? f.s("kind") : "SIMPLE";
    const accept = f.b("accept");
    const r = await db.revisionRequest.create({ data: { projectId, source: "ADMIN", title: title.slice(0, 200), description: f.raw("description").slice(0, 5000), kind, status: "PENDING", countsAgainstQuota: kind === "SIMPLE" } });
    if (accept) {
      const b = await billingFor(r.id, projectId, kind, parseEuros(f.s("price")));
      await db.revisionRequest.update({ where: { id: r.id }, data: { status: "ACCEPTED", countsAgainstQuota: b.countsAgainstQuota, billable: b.billable, price: b.price } });
    }
    const p = await db.project.findUniqueOrThrow({ where: { id: projectId } });
    await logActivity("REVISION_REQUESTED", `Demande de modification : ${title}`, { projectId, clientId: p.clientId });
    revalidatePath(`/projets/${projectId}`);
    return { ok: true, message: "Demande enregistrée" };
  });
}

export async function acceptRevision(id: string, form: FormData) {
  return run(async () => {
    await assertAdmin();
    const f = fd(form);
    const r = await db.revisionRequest.findUniqueOrThrow({ where: { id } });
    const kind = ["SIMPLE", "MAJOR", "BUGFIX"].includes(f.s("kind")) ? f.s("kind") : r.kind;
    const b = await billingFor(id, r.projectId, kind, parseEuros(f.s("price")));
    await db.revisionRequest.update({ where: { id }, data: { kind, status: "ACCEPTED", countsAgainstQuota: b.countsAgainstQuota, billable: b.billable, price: b.price, refusalReason: "" } });
    await db.project.update({ where: { id: r.projectId }, data: { status: "IN_REVISION" } });
    revalidatePath(`/projets/${r.projectId}`);
    return { ok: true, message: b.reason };
  });
}

export async function refuseRevision(id: string, form: FormData) {
  return run(async () => {
    await assertAdmin();
    const reason = fd(form).s("reason");
    if (!reason) return { ok: false, message: "Indiquez une explication pour le client" };
    const r = await db.revisionRequest.update({ where: { id }, data: { status: "REFUSED", refusalReason: reason.slice(0, 2000), billable: false, countsAgainstQuota: false } });
    revalidatePath(`/projets/${r.projectId}`);
    return { ok: true, message: "Demande refusée" };
  });
}

export async function setRevisionStatus(id: string, status: "IN_PROGRESS" | "DONE" | "PENDING") {
  return run(async () => {
    await assertAdmin();
    const r = await db.revisionRequest.update({ where: { id }, data: { status, completedAt: status === "DONE" ? new Date() : null } });
    if (status === "DONE") {
      const p = await db.project.findUniqueOrThrow({ where: { id: r.projectId } });
      await logActivity("REVISION_DONE", `Modification terminée : ${r.title}`, { projectId: r.projectId, clientId: p.clientId });
    }
    revalidatePath(`/projets/${r.projectId}`);
    return { ok: true, message: status === "DONE" ? "Marquée comme terminée" : "Mise à jour" };
  });
}

export async function setRevisionPrice(id: string, form: FormData) {
  return run(async () => {
    await assertAdmin();
    const f = fd(form);
    const price = parseEuros(f.s("price"));
    if (price === null || price < 0) return { ok: false, message: "Montant invalide" };
    const r = await db.revisionRequest.update({ where: { id }, data: { price, billable: price > 0 } });
    revalidatePath(`/projets/${r.projectId}`);
    return { ok: true, message: price > 0 ? "Supplément mis à jour" : "Modification offerte" };
  });
}

export async function markRevisionNotified(id: string) {
  return run(async () => {
    await assertAdmin();
    const r = await db.revisionRequest.update({ where: { id }, data: { clientNotified: true } });
    revalidatePath(`/projets/${r.projectId}`);
    return { ok: true, message: "Client informé du supplément" };
  });
}

export async function deleteRevision(id: string) {
  return run(async () => {
    await assertAdmin();
    const r = await db.revisionRequest.delete({ where: { id } });
    revalidatePath(`/projets/${r.projectId}`);
    return { ok: true, message: "Demande supprimée" };
  });
}
