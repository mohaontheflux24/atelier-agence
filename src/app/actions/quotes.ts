"use server";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { assertAdmin } from "@/lib/auth";
import { run } from "@/lib/action";
import { logActivity } from "@/lib/activity";
import { getSettings, nextNumber, projectInclude, projectLines, projectTotals, revisionRules, revisionsIncluded } from "@/lib/queries";
import { renderQuotePdf } from "@/lib/pdf/quote";
import { readStored, saveBuffer, mimeFromPath } from "@/lib/storage";
import { asArray, asRecord, clientDisplayName } from "@/lib/utils";
import type { PriceLine, Totals } from "@/lib/pricing";
import { quoteStatus } from "@/lib/constants";

export async function buildQuotePdf(quoteId: string): Promise<Uint8Array> {
  const q = await db.quote.findUniqueOrThrow({ where: { id: quoteId }, include: { project: { include: { pack: true } } } });
  const s = await getSettings();
  const agency = asRecord(q.agencySnapshot) as Record<string, string>;
  const client = asRecord(q.clientSnapshot) as Record<string, string>;
  let logo: { data: Buffer; mime: string } | null = null;
  if (agency.logoPath) { try { logo = { data: await readStored(agency.logoPath), mime: mimeFromPath(agency.logoPath) }; } catch { logo = null; } }
  const rules = revisionRules(s);
  return renderQuotePdf({
    kind: "DEVIS", number: q.number, issuedAt: q.issuedAt, validUntil: q.validUntil,
    agency: { name: agency.name ?? "", legalName: agency.legalName ?? "", address: agency.address ?? "", email: agency.email ?? "", phone: agency.phone ?? "", siret: agency.siret ?? "", vatNumber: agency.vatNumber ?? "", vatMention: agency.vatMention ?? "", website: agency.website ?? "", country: agency.country ?? s.country },
    logo,
    client: { company: client.company ?? "", contact: client.contact ?? "", address: client.address ?? "", email: client.email ?? "", phone: client.phone ?? "" },
    project: { name: q.project.name, packName: q.project.pack?.name, packFeatures: q.project.pack ? asArray<string>(q.project.pack.features) : [], revisionsIncluded: Number(agency.revisionsIncluded ?? revisionsIncluded(q.project)) },
    lines: q.lines as unknown as PriceLine[],
    totals: q.totals as unknown as Totals,
    vatRate: Number(agency.vatRate ?? s.vatRate),
    conditions: q.conditions,
    revisionSummary: `Modification simple : ${rules.included.slice(0, 4).join(", ").toLowerCase()}. ${rules.grouping} Non concernés : ${rules.excluded.slice(0, 3).join(", ").toLowerCase()} (supplément ou devis). Les corrections de bugs ou erreurs de notre part ne consomment pas le quota.`,
  });
}

export async function createQuote(projectId: string) {
  return run(async () => {
    await assertAdmin();
    const s = await getSettings();
    const p = await db.project.findUniqueOrThrow({ where: { id: projectId }, include: projectInclude });
    if (!p.pack) return { ok: false, message: "Sélectionnez un pack avant de générer le devis." };
    const lines = projectLines(p);
    const totals = projectTotals(p, s);
    const number = await nextNumber(s.quotePrefix, "quote");
    const c = p.client;
    const q = await db.quote.create({
      data: {
        number, projectId, lines: lines as object[], totals: totals as object,
        clientSnapshot: { company: c.company, contact: clientDisplayName(c) !== c.company ? clientDisplayName(c) : "", address: [c.address, [c.postalCode, c.city].filter(Boolean).join(" ")].filter(Boolean).join(", "), email: c.email, phone: c.phone },
        agencySnapshot: { name: s.agencyName, legalName: s.legalName, address: s.address, email: s.email, phone: s.phone, siret: s.siret, vatNumber: s.vatNumber, vatMention: s.vatMention, website: s.website, logoPath: s.logoPath ?? "", vatRate: s.vatRate, country: s.country, revisionsIncluded: revisionsIncluded(p) },
        conditions: s.quoteConditions,
        validUntil: new Date(Date.now() + s.quoteValidityDays * 86400000),
      },
    });
    const pdf = await buildQuotePdf(q.id);
    const stored = await saveBuffer(Buffer.from(pdf), "application/pdf", "quotes");
    await db.quote.update({ where: { id: q.id }, data: { pdfPath: stored.path } });
    if (["PROSPECT", "INFO_PENDING", "INFO_RECEIVED", "QUOTE_TODO"].includes(p.status)) await db.project.update({ where: { id: projectId }, data: { status: "QUOTE_TODO" } });
    await logActivity("QUOTE_CREATED", `Devis ${number} créé pour ${c.company}`, { projectId, clientId: p.clientId });
    revalidatePath(`/projets/${projectId}`);
    revalidatePath("/devis");
    return { ok: true, message: `Devis ${number} généré`, redirect: `/devis/${q.id}` };
  });
}

export async function setQuoteStatus(id: string, status: string) {
  return run(async () => {
    await assertAdmin();
    if (!["DRAFT", "SENT", "ACCEPTED", "REFUSED", "EXPIRED"].includes(status)) return { ok: false, message: "Statut inconnu" };
    const q = await db.quote.update({ where: { id }, data: { status }, include: { project: true } });
    const ps = q.project.status;
    if (status === "SENT" && ["PROSPECT", "INFO_PENDING", "INFO_RECEIVED", "QUOTE_TODO"].includes(ps)) await db.project.update({ where: { id: q.projectId }, data: { status: "QUOTE_SENT" } });
    if (status === "ACCEPTED" && ["PROSPECT", "INFO_PENDING", "INFO_RECEIVED", "QUOTE_TODO", "QUOTE_SENT"].includes(ps)) await db.project.update({ where: { id: q.projectId }, data: { status: "PAYMENT_PENDING" } });
    await logActivity("QUOTE_STATUS", `Devis ${q.number} : ${quoteStatus(status).label}`, { projectId: q.projectId, clientId: q.project.clientId });
    revalidatePath(`/devis/${id}`);
    revalidatePath("/devis");
    return { ok: true, message: `Devis ${quoteStatus(status).label.toLowerCase()}` };
  });
}

export async function deleteQuote(id: string) {
  return run(async () => {
    await assertAdmin();
    const q = await db.quote.delete({ where: { id } });
    revalidatePath("/devis");
    return { ok: true, message: "Devis supprimé", redirect: `/projets/${q.projectId}?tab=tarifs` };
  });
}
