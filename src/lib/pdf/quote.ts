import "server-only";

import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage, type PDFImage } from "pdf-lib";
import { eurosPlain } from "../money";
import type { PriceLine, Totals } from "../pricing";

export interface QuotePdfInput {
  kind: "DEVIS" | "FACTURE";
  number: string;
  issuedAt: Date;
  validUntil?: Date | null;
  agency: { name: string; legalName: string; address: string; email: string; phone: string; siret: string; vatNumber: string; vatMention: string; website: string; iban?: string; country?: string };
  logo?: { data: Buffer; mime: string } | null;
  client: { company: string; contact: string; address: string; email: string; phone: string };
  project: { name: string; packName?: string; packFeatures?: string[]; revisionsIncluded?: number };
  lines: PriceLine[];
  totals: Totals;
  vatRate: number;
  conditions: string;
  revisionSummary?: string;
}

// Les polices standard PDF utilisent WinAnsi : on remplace les caractères non pris en charge.
function clean(t: string): string {
  return t
    .replace(/[   ]/g, " ")
    .replace(/[≤]/g, "<=").replace(/[≥]/g, ">=").replace(/[→]/g, "->").replace(/[✓✔]/g, "+")
    .replace(/[^\x20-\x7E -ÿ€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ\n]/g, "");
}

const INK = rgb(0.09, 0.09, 0.11);
const MUTED = rgb(0.42, 0.42, 0.45);
const LINE = rgb(0.88, 0.87, 0.85);
const ACCENT = rgb(0.12, 0.36, 0.29);

function wrap(text: string, font: PDFFont, size: number, max: number): string[] {
  const out: string[] = [];
  for (const para of clean(text).split("\n")) {
    let line = "";
    for (const w of para.split(/\s+/)) {
      const t = line ? `${line} ${w}` : w;
      if (font.widthOfTextAtSize(t, size) > max && line) { out.push(line); line = w; } else line = t;
    }
    out.push(line);
  }
  return out;
}

export async function renderQuotePdf(q: QuotePdfInput): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  pdf.setTitle(`${q.kind === "DEVIS" ? "Devis" : "Facture"} ${q.number}`);
  pdf.setAuthor(q.agency.name);
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  let logo: PDFImage | null = null;
  if (q.logo) {
    try { logo = q.logo.mime === "image/png" ? await pdf.embedPng(q.logo.data) : q.logo.mime === "image/jpeg" ? await pdf.embedJpg(q.logo.data) : null; } catch { logo = null; }
  }
  const W = 595.28, H = 841.89, M = 48;
  let page: PDFPage = pdf.addPage([W, H]);
  let y = H - M;
  const text = (t: string, x: number, yy: number, o: { size?: number; f?: PDFFont; color?: ReturnType<typeof rgb>; right?: boolean } = {}) => {
    const size = o.size ?? 9.5, f = o.f ?? font, c = clean(t);
    const xx = o.right ? x - f.widthOfTextAtSize(c, size) : x;
    page.drawText(c, { x: xx, y: yy, size, font: f, color: o.color ?? INK });
  };
  const newPageIfNeeded = (need: number) => {
    if (y - need < M + 40) { page = pdf.addPage([W, H]); y = H - M; }
  };

  // En-tête
  if (logo) {
    const d = logo.scaleToFit(120, 48);
    page.drawImage(logo, { x: M, y: y - d.height, width: d.width, height: d.height });
    y -= d.height + 10;
  } else {
    text(q.agency.name, M, y - 14, { size: 16, f: bold });
    y -= 26;
  }
  let ay = y;
  for (const l of [q.agency.legalName || (logo ? q.agency.name : ""), q.agency.address, q.agency.phone, q.agency.email, q.agency.website].filter(Boolean)) {
    for (const w of wrap(l, font, 9, 230)) { text(w, M, ay, { size: 9, color: MUTED }); ay -= 12; }
  }
  text(q.kind, W - M, H - M - 18, { size: 22, f: bold, right: true, color: ACCENT });
  text(`N° ${q.number}`, W - M, H - M - 36, { size: 10, f: bold, right: true });
  text(`Date : ${q.issuedAt.toLocaleDateString("fr-FR")}`, W - M, H - M - 50, { size: 9, right: true, color: MUTED });
  if (q.validUntil) text(`Valable jusqu'au : ${q.validUntil.toLocaleDateString("fr-FR")}`, W - M, H - M - 62, { size: 9, right: true, color: MUTED });

  // Bloc client
  y = Math.min(ay, H - M - 80) - 18;
  const bx = W / 2 + 10, bw = W / 2 - M - 10;
  const clientLines = [q.client.company, q.client.contact, q.client.address, q.client.email, q.client.phone].filter(Boolean).flatMap((l) => wrap(l, font, 9.5, bw - 24));
  const bh = 26 + clientLines.length * 13;
  page.drawRectangle({ x: bx, y: y - bh, width: bw, height: bh, color: rgb(0.97, 0.965, 0.955) });
  text("CLIENT", bx + 12, y - 16, { size: 7.5, f: bold, color: MUTED });
  clientLines.forEach((l, i) => text(l, bx + 12, y - 30 - i * 13, { f: i === 0 ? bold : font }));
  text("PROJET", M, y - 16, { size: 7.5, f: bold, color: MUTED });
  wrap(q.project.name, bold, 11, bw).forEach((l, i) => text(l, M, y - 31 - i * 14, { size: 11, f: bold }));
  y -= bh + 26;

  // Tableau
  const cols = { label: M, qty: W - M - 170, unit: W - M - 85, total: W - M };
  const header = () => {
    page.drawRectangle({ x: M, y: y - 6, width: W - 2 * M, height: 20, color: INK });
    text("Désignation", cols.label + 8, y, { size: 8.5, f: bold, color: rgb(1, 1, 1) });
    text("Qté", cols.qty, y, { size: 8.5, f: bold, color: rgb(1, 1, 1), right: true });
    text("Prix unit. HT", cols.unit, y, { size: 8.5, f: bold, color: rgb(1, 1, 1), right: true });
    text("Total HT", cols.total - 8, y, { size: 8.5, f: bold, color: rgb(1, 1, 1), right: true });
    y -= 24;
  };
  header();
  q.lines.forEach((l, i) => {
    const suffix = l.billing === "MONTHLY" ? " /mois" : l.billing === "YEARLY" ? " /an" : "";
    const desc = [
      ...(l.description ? [l.description] : []),
      ...(l.kind === "PACK" && q.project.packFeatures?.length ? q.project.packFeatures.map((f) => `• ${f}`) : []),
    ];
    const labelLines = wrap(l.label, bold, 9.5, cols.qty - cols.label - 60);
    const descLines = desc.flatMap((d) => wrap(d, font, 8.3, cols.qty - cols.label - 60));
    const h = labelLines.length * 12 + descLines.length * 10.5 + 10;
    newPageIfNeeded(h + 10);
    if (y > H - M - 5) header();
    labelLines.forEach((t, k) => text(t, cols.label + 8, y - k * 12, { f: bold }));
    descLines.forEach((t, k) => text(t, cols.label + 8, y - labelLines.length * 12 - k * 10.5, { size: 8.3, color: MUTED }));
    text(String(l.quantity), cols.qty, y, { right: true });
    text(eurosPlain(l.unitPrice) + suffix, cols.unit, y, { right: true });
    text(eurosPlain(q.totals.lineTotals[i] ?? l.unitPrice * l.quantity) + suffix, cols.total - 8, y, { right: true, f: bold });
    y -= h;
    page.drawLine({ start: { x: M, y: y + 4 }, end: { x: W - M, y: y + 4 }, thickness: 0.5, color: LINE });
    y -= 10;
  });

  // Totaux
  newPageIfNeeded(130);
  y -= 8;
  const tx = W - M - 8, lx = W - M - 220;
  const row = (label: string, value: string, strong = false) => {
    text(label, lx, y, { f: strong ? bold : font, size: strong ? 11 : 9.5 });
    text(value, tx, y, { f: strong ? bold : font, size: strong ? 11 : 9.5, right: true });
    y -= strong ? 20 : 15;
  };
  row("Sous-total HT", eurosPlain(q.totals.oneTimeSubtotal));
  if (q.totals.discount) row("Remise", "- " + eurosPlain(q.totals.discount));
  if (q.vatRate > 0) { row("Total HT", eurosPlain(q.totals.oneTimeTotal)); row(`TVA ${(q.vatRate / 100).toLocaleString("fr-FR")} %`, eurosPlain(q.totals.vat)); }
  y -= 8;
  page.drawRectangle({ x: lx - 10, y: y - 6, width: tx - lx + 18, height: 24, color: ACCENT });
  text(q.vatRate > 0 ? "Total TTC" : "Total", lx, y + 2, { f: bold, size: 11, color: rgb(1, 1, 1) });
  text(eurosPlain(q.totals.oneTimeTotalTTC), tx, y + 2, { f: bold, size: 11, right: true, color: rgb(1, 1, 1) });
  y -= 30;
  if (q.totals.monthly || q.totals.yearly) {
    text("Services récurrents (facturés séparément) :", lx - 10, y, { size: 8.5, f: bold });
    y -= 12;
    if (q.totals.monthly) { text(`${eurosPlain(q.totals.monthly)} HT / mois`, lx - 10, y, { size: 8.5, color: MUTED }); y -= 11; }
    if (q.totals.yearly) { text(`${eurosPlain(q.totals.yearly)} HT / an`, lx - 10, y, { size: 8.5, color: MUTED }); y -= 11; }
  }
  const vatMention = q.agency.country !== "FR" && /CGI/i.test(q.agency.vatMention || "")
    ? "Petite entreprise soumise au régime de la franchise de la taxe. TVA non applicable."
    : q.agency.vatMention;
  if (q.vatRate === 0 && vatMention) { text(vatMention, lx - 10, y, { size: 8, color: MUTED }); y -= 14; }

  // Conditions
  const blocks: [string, string][] = [];
  if (q.project.revisionsIncluded !== undefined) blocks.push(["Modifications incluses", `${q.project.revisionsIncluded} modification(s) gratuite(s) après présentation du site. ${q.revisionSummary ?? ""}`]);
  if (q.conditions) blocks.push(["Conditions", q.conditions]);
  if (q.agency.iban && q.kind === "FACTURE") blocks.push(["Règlement", `Virement : ${q.agency.iban}`]);
  for (const [title, body] of blocks) {
    const lines = wrap(body, font, 8.5, W - 2 * M);
    newPageIfNeeded(24 + lines.length * 11);
    y -= 6;
    text(title.toUpperCase(), M, y, { size: 7.5, f: bold, color: MUTED });
    y -= 13;
    for (const l of lines) { text(l, M, y, { size: 8.5 }); y -= 11; }
  }
  if (q.kind === "DEVIS") {
    newPageIfNeeded(76);
    y -= 14;
    text("Bon pour accord — date et signature du client :", M, y, { size: 9, f: bold });
    page.drawRectangle({ x: M, y: y - 56, width: 220, height: 46, borderColor: LINE, borderWidth: 1 });
  }

  // Pied de page
  const pages = pdf.getPages();
  pages.forEach((p, i) => {
    const numLabel = q.agency.country === "FR" ? "SIRET" : "BCE";
    const legal = [q.agency.legalName || q.agency.name, q.agency.siret ? `${numLabel} ${q.agency.siret}` : "", q.agency.vatNumber ? `TVA ${q.agency.vatNumber}` : ""].filter(Boolean).join(" · ");
    const c = clean(legal);
    p.drawText(c, { x: M, y: 26, size: 7.5, font, color: MUTED });
    const pn = `${i + 1}/${pages.length}`;
    p.drawText(pn, { x: W - M - font.widthOfTextAtSize(pn, 7.5), y: 26, size: 7.5, font, color: MUTED });
  });
  return pdf.save();
}
