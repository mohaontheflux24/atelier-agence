import "server-only";
import { cache } from "react";
import type { Pack, Project, ProjectOption, RevisionRequest, Settings } from "@prisma/client";
import { db } from "./db";
import { DEFAULT_COMPARISON, DEFAULT_REVISION_RULES, type ComparisonRow, type RevisionRules } from "./constants";
import { buildProjectLines, computeTotals, type PriceLine, type Totals } from "./pricing";
import { quotaState } from "./revisions";
import { asArray, asRecord } from "./utils";

export const getSettings = cache(async (): Promise<Settings> => {
  const s = await db.settings.findUnique({ where: { id: "default" } });
  if (s) return s;
  return db.settings.create({ data: { id: "default", revisionRules: DEFAULT_REVISION_RULES } });
});

export function revisionRules(s: Settings): RevisionRules {
  const r = asRecord(s.revisionRules);
  return {
    included: asArray<string>(r.included).length ? asArray<string>(r.included) : DEFAULT_REVISION_RULES.included,
    excluded: asArray<string>(r.excluded).length ? asArray<string>(r.excluded) : DEFAULT_REVISION_RULES.excluded,
    grouping: typeof r.grouping === "string" ? r.grouping : DEFAULT_REVISION_RULES.grouping,
    notCounted: asArray<string>(r.notCounted).length ? asArray<string>(r.notCounted) : DEFAULT_REVISION_RULES.notCounted,
  };
}

type ProjectForPricing = Project & { pack: Pack | null; options: ProjectOption[]; revisions: RevisionRequest[] };

export function projectLines(p: ProjectForPricing): PriceLine[] {
  return buildProjectLines({
    pack: p.pack ? { name: p.pack.name, price: p.pack.price, isCustom: p.pack.isCustom, tagline: p.pack.tagline } : null,
    customPackPrice: p.customPackPrice,
    options: p.options.map((o) => ({ name: o.name, unitPrice: o.unitPrice, quantity: o.quantity, billing: o.billing })),
    billableRevisions: p.revisions.filter((r) => r.billable && r.status !== "REFUSED" && r.price > 0).map((r) => ({ title: r.title, price: r.price })),
  });
}

export function projectTotals(p: ProjectForPricing, s: Settings): Totals {
  return computeTotals(projectLines(p), { type: p.discountType as "NONE" | "PERCENT" | "AMOUNT", value: p.discountValue }, s.vatRate);
}

export function revisionsIncluded(p: { revisionsIncludedOverride: number | null; pack: Pack | null }): number {
  return p.revisionsIncludedOverride ?? p.pack?.revisionsIncluded ?? 0;
}

export function projectQuota(p: { revisionsIncludedOverride: number | null; pack: Pack | null; revisions: RevisionRequest[] }) {
  return quotaState(revisionsIncluded(p), p.revisions);
}

export function extraRevisionPrice(p: { extraRevisionPrice: number | null }, s: Settings) {
  return p.extraRevisionPrice ?? s.extraRevisionPrice;
}

export const projectInclude = { pack: true, options: true, revisions: true, client: true } as const;

export async function nextNumber(prefix: string, kind: "quote" | "invoice"): Promise<string> {
  const year = new Date().getFullYear();
  const start = `${prefix}-${year}-`;
  const last = kind === "quote"
    ? await db.quote.findFirst({ where: { number: { startsWith: start } }, orderBy: { number: "desc" } })
    : await db.invoice.findFirst({ where: { number: { startsWith: start } }, orderBy: { number: "desc" } });
  const n = last ? parseInt(last.number.slice(start.length), 10) + 1 : 1;
  return `${start}${String(n).padStart(4, "0")}`;
}

export function comparisonMatrix(s: Settings): ComparisonRow[] {
  const m = asArray<ComparisonRow>(s.comparison).filter((r) => r && typeof r.label === "string" && r.values && typeof r.values === "object");
  return m.length ? m : DEFAULT_COMPARISON;
}
