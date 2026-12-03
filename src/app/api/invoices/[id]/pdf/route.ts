import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getSession } from "@/lib/auth";
import { getSettings } from "@/lib/queries";
import { renderQuotePdf } from "@/lib/pdf/quote";
import { computeTotals, type PriceLine } from "@/lib/pricing";
import { readStored, mimeFromPath } from "@/lib/storage";
import { clientDisplayName } from "@/lib/utils";

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!(await getSession())) return NextResponse.json({ error: "Non authentifié" }, { status: 401 });
  const { id } = await params;
  const inv = await db.invoice.findUnique({ where: { id }, include: { client: true, project: true } });
  if (!inv) return NextResponse.json({ error: "Introuvable" }, { status: 404 });
  const s = await getSettings();
  const lines = inv.lines as unknown as PriceLine[];
  const totals = computeTotals(lines.filter((l) => l.billing === "ONE_TIME" || !l.billing), { type: "NONE", value: 0 }, 0);
  // le total facturé fait foi (acompte / solde)
  const t = { ...totals, oneTimeSubtotal: inv.total, oneTimeTotal: inv.total, oneTimeTotalTTC: inv.total, discount: 0, vat: 0, monthly: 0, yearly: 0 };
  let logo = null;
  if (s.logoPath) { try { logo = { data: await readStored(s.logoPath), mime: mimeFromPath(s.logoPath) }; } catch { logo = null; } }
  const c = inv.client;
  const pdf = await renderQuotePdf({
    kind: "FACTURE", number: inv.number, issuedAt: inv.issuedAt, validUntil: inv.dueAt,
    agency: { name: s.agencyName, legalName: s.legalName, address: s.address, email: s.email, phone: s.phone, siret: s.siret, vatNumber: s.vatNumber, vatMention: s.vatMention, website: s.website, iban: s.iban, country: s.country },
    logo, client: { company: c.company, contact: clientDisplayName(c) !== c.company ? clientDisplayName(c) : "", address: [c.address, [c.postalCode, c.city].filter(Boolean).join(" ")].filter(Boolean).join(", "), email: c.email, phone: c.phone },
    project: { name: inv.project?.name ?? inv.label }, lines: lines.filter((l) => l.billing === "ONE_TIME" || !l.billing), totals: t, vatRate: 0,
    conditions: `${inv.label}. Échéance : ${inv.dueAt ? inv.dueAt.toLocaleDateString("fr-FR") : "à réception"}. En cas de retard de paiement, indemnité forfaitaire pour frais de recouvrement de 40 €.`,
  });
  return new NextResponse(Buffer.from(pdf), { headers: { "Content-Type": "application/pdf", "Content-Disposition": `inline; filename="${inv.number}.pdf"` } });
}
