import type { Option, Pack } from "@prisma/client";
import { asArray } from "./utils";

export interface PackDTO {
  id: string; slug: string; name: string; price: number; tagline: string; audience: string; pagesLabel: string; maxPages: number;
  revisionsIncluded: number; features: string[]; excluded: string[]; badge: string; highlighted: boolean; isCustom: boolean; deliveryDays: number;
}
export interface OptionDTO {
  id: string; slug: string; name: string; description: string; price: number; category: string; billing: string; unit: string;
  includes: string[]; featured: boolean; requiresExternal: boolean;
}
export const packDTO = (p: Pack): PackDTO => ({
  id: p.id, slug: p.slug, name: p.name, price: p.price, tagline: p.tagline, audience: p.audience, pagesLabel: p.pagesLabel, maxPages: p.maxPages,
  revisionsIncluded: p.revisionsIncluded, features: asArray<string>(p.features), excluded: asArray<string>(p.excluded), badge: p.badge,
  highlighted: p.highlighted, isCustom: p.isCustom, deliveryDays: p.deliveryDays,
});
export const optionDTO = (o: Option): OptionDTO => ({
  id: o.id, slug: o.slug, name: o.name, description: o.description, price: o.price, category: o.category, billing: o.billing, unit: o.unit,
  includes: asArray<string>(o.includes), featured: o.featured, requiresExternal: o.requiresExternal,
});
