"use server";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { assertAdmin } from "@/lib/auth";
import { fd, run } from "@/lib/action";
import { logActivity } from "@/lib/activity";
import { defaultGbpItems, reviewLinkFromPlaceId, type GbpItem, type GbpStatus } from "@/lib/gbp";
import { parseEuros } from "@/lib/money";
import { saveUpload } from "@/lib/storage";
import { getSettings, nextNumber } from "@/lib/queries";
import { nfcStatus } from "@/lib/constants";

/* ---------------- Google Business Profile ---------------- */
async function checklist(projectId: string) {
  return (await db.gbpChecklist.findUnique({ where: { projectId } })) ?? db.gbpChecklist.create({ data: { projectId, items: defaultGbpItems() as object[] } });
}

export async function setGbpItem(projectId: string, key: string, status: GbpStatus) {
  return run(async () => {
    await assertAdmin();
    const c = await checklist(projectId);
    const items = (c.items as unknown as GbpItem[]).map((i) => (i.key === key ? { ...i, status } : i));
    await db.gbpChecklist.update({ where: { projectId }, data: { items: items as object[] } });
    revalidatePath(`/seo/${projectId}`);
    return { ok: true, message: "" };
  });
}

export async function setGbpNote(projectId: string, key: string, form: FormData) {
  return run(async () => {
    await assertAdmin();
    const c = await checklist(projectId);
    const note = fd(form).s("note").slice(0, 500);
    const items = (c.items as unknown as GbpItem[]).map((i) => (i.key === key ? { ...i, note } : i));
    await db.gbpChecklist.update({ where: { projectId }, data: { items: items as object[] } });
    revalidatePath(`/seo/${projectId}`);
    return { ok: true, message: "Note enregistrée" };
  });
}

export async function updateGbpMeta(projectId: string, form: FormData) {
  return run(async () => {
    await assertAdmin();
    await checklist(projectId);
    const f = fd(form);
    const placeId = f.s("placeId");
    const reviewUrl = f.s("reviewUrl") || reviewLinkFromPlaceId(placeId);
    if (reviewUrl && !/^https:\/\//.test(reviewUrl)) return { ok: false, message: "Le lien d'avis doit commencer par https://" };
    await db.gbpChecklist.update({ where: { projectId }, data: { placeId, reviewUrl, profileUrl: f.s("profileUrl"), accessStatus: f.s("accessStatus") || "NONE", notes: f.raw("notes").slice(0, 4000) } });
    revalidatePath(`/seo/${projectId}`);
    return { ok: true, message: "Fiche Google enregistrée" };
  });
}

/* ---------------- NFC ---------------- */
export async function saveNfcProduct(id: string | null, form: FormData) {
  return run(async () => {
    await assertAdmin();
    const f = fd(form);
    const data = { name: f.s("name") || "Produit", type: f.s("type") || "PLATE", description: f.s("description"), price: parseEuros(f.s("price")) ?? 0, unitCost: parseEuros(f.s("unitCost")) ?? 0, quantity: Math.max(1, f.n("quantity", 1)), active: f.b("active") };
    if (id) await db.nfcProduct.update({ where: { id }, data }); else await db.nfcProduct.create({ data });
    revalidatePath("/nfc");
    return { ok: true, message: "Produit enregistré" };
  });
}

export async function createNfcOrder(form: FormData) {
  return run(async () => {
    await assertAdmin();
    const f = fd(form);
    const clientId = f.s("clientId");
    if (!clientId) return { ok: false, message: "Sélectionnez un client" };
    const product = f.s("productId") ? await db.nfcProduct.findUnique({ where: { id: f.s("productId") } }) : null;
    const projectId = f.s("projectId") || null;
    const gbp = projectId ? await db.gbpChecklist.findUnique({ where: { projectId } }) : null;
    const logo = f.file("logo");
    const o = await db.nfcOrder.create({
      data: {
        clientId, projectId, productId: product?.id ?? null, quantity: Math.max(1, f.n("quantity", 1)), unitPrice: product?.price ?? 0, model: f.s("model") || product?.name || "",
        customText: f.s("customText"), color: f.s("color"), reviewUrl: f.s("reviewUrl") || gbp?.reviewUrl || "", targetUrl: f.s("targetUrl") || f.s("reviewUrl") || gbp?.reviewUrl || "",
        shippingFee: parseEuros(f.s("shippingFee")) ?? 0, customizationFee: parseEuros(f.s("customizationFee")) ?? 0, installationFee: parseEuros(f.s("installationFee")) ?? 0,
        logoPath: logo ? (await saveUpload(logo, "uploads/logos")).path : null, notes: f.raw("notes"),
      },
    });
    await logActivity("NFC_UPDATED", `Commande NFC créée (${o.model})`, { clientId, projectId });
    revalidatePath("/nfc");
    return { ok: true, message: "Commande créée", redirect: `/nfc?order=${o.id}` };
  });
}

export async function updateNfcOrder(id: string, form: FormData) {
  return run(async () => {
    await assertAdmin();
    const f = fd(form);
    const targetUrl = f.s("targetUrl");
    if (targetUrl && !/^https:\/\//.test(targetUrl)) return { ok: false, message: "Le lien NFC doit commencer par https://" };
    await db.nfcOrder.update({ where: { id }, data: { model: f.s("model"), customText: f.s("customText"), color: f.s("color"), reviewUrl: f.s("reviewUrl"), targetUrl, quantity: Math.max(1, f.n("quantity", 1)), unitPrice: parseEuros(f.s("unitPrice")) ?? 0, shippingFee: parseEuros(f.s("shippingFee")) ?? 0, customizationFee: parseEuros(f.s("customizationFee")) ?? 0, installationFee: parseEuros(f.s("installationFee")) ?? 0, trackingNumber: f.s("trackingNumber"), notes: f.raw("notes") } });
    revalidatePath("/nfc");
    return { ok: true, message: "Commande mise à jour" };
  });
}

export async function setNfcStatus(id: string, status: string, form?: FormData) {
  return run(async () => {
    await assertAdmin();
    const o = await db.nfcOrder.findUniqueOrThrow({ where: { id } });
    if (["CONFIGURED", "TESTED", "PREPARED", "SHIPPED", "DELIVERED"].includes(status) && !o.targetUrl) return { ok: false, message: "Définissez d'abord le lien encodé dans la puce." };
    const note = form ? fd(form).s("testNote") : "";
    await db.nfcOrder.update({ where: { id }, data: { status, ...(status === "TESTED" ? { testedAt: new Date(), testNote: note } : {}) } });
    await logActivity("NFC_UPDATED", `Plaque NFC : ${nfcStatus(status).label.toLowerCase()}`, { clientId: o.clientId, projectId: o.projectId });
    revalidatePath("/nfc");
    return { ok: true, message: "Statut mis à jour" };
  });
}

export async function deleteNfcOrder(id: string) {
  return run(async () => { await assertAdmin(); await db.nfcOrder.delete({ where: { id } }); revalidatePath("/nfc"); return { ok: true, message: "Commande supprimée", redirect: "/nfc" }; });
}

/* ---------------- Abonnements ---------------- */
export async function savePlan(id: string | null, form: FormData) {
  return run(async () => {
    await assertAdmin();
    const f = fd(form);
    const data = { name: f.s("name") || "Abonnement", description: f.s("description"), price: parseEuros(f.s("price")) ?? 0, interval: f.s("interval") === "YEARLY" ? "YEARLY" : "MONTHLY", content: f.raw("content").split("\n").map((x) => x.trim()).filter(Boolean), active: f.b("active") };
    if (id) await db.subscriptionPlan.update({ where: { id }, data }); else await db.subscriptionPlan.create({ data });
    revalidatePath("/maintenance");
    return { ok: true, message: "Formule enregistrée" };
  });
}

function addInterval(d: Date, interval: string) {
  const n = new Date(d);
  if (interval === "YEARLY") n.setFullYear(n.getFullYear() + 1); else n.setMonth(n.getMonth() + 1);
  return n;
}

export async function createSubscription(form: FormData) {
  return run(async () => {
    await assertAdmin();
    const f = fd(form);
    const plan = f.s("planId") ? await db.subscriptionPlan.findUnique({ where: { id: f.s("planId") } }) : null;
    const clientId = f.s("clientId");
    if (!clientId) return { ok: false, message: "Sélectionnez un client" };
    const start = f.s("startDate") ? new Date(f.s("startDate")) : new Date();
    const interval = f.s("interval") || plan?.interval || "MONTHLY";
    await db.subscription.create({ data: { clientId, projectId: f.s("projectId") || null, planId: plan?.id ?? null, name: f.s("name") || plan?.name || "Abonnement", price: parseEuros(f.s("price")) ?? plan?.price ?? 0, interval, startDate: start, renewalDate: addInterval(start, interval), notes: f.raw("notes") } });
    revalidatePath("/maintenance");
    return { ok: true, message: "Abonnement créé" };
  });
}

export async function setSubscriptionStatus(id: string, status: "ACTIVE" | "PAUSED" | "CANCELLED") {
  return run(async () => {
    await assertAdmin();
    await db.subscription.update({ where: { id }, data: { status, endDate: status === "CANCELLED" ? new Date() : null } });
    revalidatePath("/maintenance");
    return { ok: true, message: "Abonnement mis à jour" };
  });
}

/** Enregistre le paiement d'une échéance et avance la date de renouvellement (aucun prélèvement automatique). */
export async function recordRenewal(id: string) {
  return run(async () => {
    await assertAdmin();
    const s = await db.subscription.findUniqueOrThrow({ where: { id } });
    await db.$transaction([
      db.payment.create({ data: { clientId: s.clientId, projectId: s.projectId, amount: s.price, type: "RECURRING", status: "RECEIVED", method: "", notes: `${s.name} — échéance du ${s.renewalDate.toLocaleDateString("fr-FR")}` } }),
      db.subscription.update({ where: { id }, data: { renewalDate: addInterval(s.renewalDate, s.interval) } }),
    ]);
    await logActivity("PAYMENT_RECORDED", `Paiement d'abonnement enregistré : ${s.name}`, { clientId: s.clientId, projectId: s.projectId });
    revalidatePath("/maintenance");
    return { ok: true, message: "Échéance encaissée, renouvellement avancé" };
  });
}

/* ---------------- Facturation ---------------- */
export async function recordPayment(form: FormData) {
  return run(async () => {
    await assertAdmin();
    const f = fd(form);
    const amount = parseEuros(f.s("amount"));
    if (!amount || amount <= 0) return { ok: false, message: "Montant invalide" };
    let clientId = f.s("clientId");
    const projectId = f.s("projectId") || null;
    if (projectId && !clientId) clientId = (await db.project.findUniqueOrThrow({ where: { id: projectId } })).clientId;
    if (!clientId) return { ok: false, message: "Sélectionnez un client ou un projet" };
    const p = await db.payment.create({ data: { clientId, projectId, invoiceId: f.s("invoiceId") || null, amount, type: f.s("type") || "FULL", status: f.s("status") || "RECEIVED", method: f.s("method"), date: f.s("date") ? new Date(f.s("date")) : new Date(), notes: f.s("notes") } });
    if (p.status === "RECEIVED") {
      await logActivity("PAYMENT_RECORDED", `Paiement reçu : ${(amount / 100).toFixed(2).replace(".", ",")} €`, { clientId, projectId });
      if (projectId) {
        const pr = await db.project.findUniqueOrThrow({ where: { id: projectId } });
        if (pr.status === "PAYMENT_PENDING") await db.project.update({ where: { id: projectId }, data: { status: "IN_CREATION" } });
      }
      if (p.invoiceId) {
        const inv = await db.invoice.findUniqueOrThrow({ where: { id: p.invoiceId }, include: { payments: { where: { status: "RECEIVED" } } } });
        const paid = inv.payments.reduce((a, x) => a + x.amount, 0);
        await db.invoice.update({ where: { id: inv.id }, data: { status: paid >= inv.total ? "PAID" : "PARTIAL" } });
      }
    }
    revalidatePath("/facturation");
    return { ok: true, message: "Paiement enregistré" };
  });
}

export async function setPaymentStatus(id: string, status: "RECEIVED" | "PENDING" | "CANCELLED") {
  return run(async () => {
    await assertAdmin();
    await db.payment.update({ where: { id }, data: { status } });
    revalidatePath("/facturation");
    return { ok: true, message: "Paiement mis à jour" };
  });
}

export async function createInvoiceFromQuote(quoteId: string, form: FormData) {
  return run(async () => {
    await assertAdmin();
    const s = await getSettings();
    const q = await db.quote.findUniqueOrThrow({ where: { id: quoteId }, include: { project: true } });
    const kind = fd(form).s("kind"); // FULL | DEPOSIT | BALANCE
    const totals = q.totals as { oneTimeTotalTTC: number };
    const already = await db.invoice.aggregate({ where: { quoteId, status: { not: "CANCELLED" } }, _sum: { total: true } });
    const total = kind === "DEPOSIT" ? Math.round((totals.oneTimeTotalTTC * s.depositPercent) / 100) : kind === "BALANCE" ? Math.max(0, totals.oneTimeTotalTTC - (already._sum.total ?? 0)) : totals.oneTimeTotalTTC;
    if (total <= 0) return { ok: false, message: "Rien à facturer" };
    const label = kind === "DEPOSIT" ? `Acompte ${s.depositPercent} % — devis ${q.number}` : kind === "BALANCE" ? `Solde — devis ${q.number}` : `Facture — devis ${q.number}`;
    const number = await nextNumber(s.invoicePrefix, "invoice");
    const inv = await db.invoice.create({ data: { number, clientId: q.project.clientId, projectId: q.projectId, quoteId, label, lines: kind === "FULL" ? (q.lines as object[]) : [{ kind: "CUSTOM", label, unitPrice: total, quantity: 1, billing: "ONE_TIME" }], total, dueAt: new Date(Date.now() + 30 * 86400000) } });
    revalidatePath("/facturation");
    return { ok: true, message: `Facture ${number} créée`, redirect: `/facturation?invoice=${inv.id}` };
  });
}

export async function setInvoiceStatus(id: string, status: string) {
  return run(async () => { await assertAdmin(); await db.invoice.update({ where: { id }, data: { status } }); revalidatePath("/facturation"); return { ok: true, message: "Facture mise à jour" }; });
}

export async function createExpense(form: FormData) {
  return run(async () => {
    await assertAdmin();
    const f = fd(form);
    const amount = parseEuros(f.s("amount"));
    if (!amount || amount <= 0) return { ok: false, message: "Montant invalide" };
    await db.expense.create({ data: { label: f.s("label") || "Dépense", amount, category: f.s("category") || "OTHER", date: f.s("date") ? new Date(f.s("date")) : new Date(), projectId: f.s("projectId") || null, notes: f.s("notes") } });
    revalidatePath("/facturation");
    return { ok: true, message: "Dépense enregistrée" };
  });
}

export async function deleteExpense(id: string) {
  return run(async () => { await assertAdmin(); await db.expense.delete({ where: { id } }); revalidatePath("/facturation"); return { ok: true, message: "Dépense supprimée" }; });
}

export async function addNfcToProject(orderId: string) {
  return run(async () => {
    await assertAdmin();
    const o = await db.nfcOrder.findUniqueOrThrow({ where: { id: orderId } });
    if (!o.projectId) return { ok: false, message: "Associez d'abord la commande à un projet." };
    const total = o.unitPrice * o.quantity + o.shippingFee + o.customizationFee + o.installationFee;
    await db.projectOption.create({ data: { projectId: o.projectId, optionId: null, name: `${o.model || "Plaque NFC"}${o.quantity > 1 ? ` × ${o.quantity}` : ""} (frais inclus)`, unitPrice: total, quantity: 1, billing: "ONE_TIME", category: "VISIBILITY" } });
    revalidatePath(`/projets/${o.projectId}`);
    return { ok: true, message: "Ajouté à la tarification du projet (inclus dans le prochain devis)" };
  });
}
