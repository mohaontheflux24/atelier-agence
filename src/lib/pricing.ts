/**
 * Calcul de prix — logique pure, sans base de données, testée unitairement.
 * Tous les montants sont en centimes.
 */

export type Billing = "ONE_TIME" | "MONTHLY" | "YEARLY";

export interface PriceLine {
  kind: "PACK" | "OPTION" | "REVISION" | "CUSTOM";
  label: string;
  description?: string;
  unitPrice: number; // centimes
  quantity: number;
  billing: Billing;
}

export interface Discount {
  type: "NONE" | "PERCENT" | "AMOUNT";
  /** PERCENT : centièmes de % (1000 = 10 %). AMOUNT : centimes. */
  value: number;
}

export interface Totals {
  /** Somme des lignes uniques avant remise */
  oneTimeSubtotal: number;
  discount: number;
  /** Total unique HT après remise */
  oneTimeTotal: number;
  vat: number;
  /** Total unique TTC (= HT si TVA non applicable) */
  oneTimeTotalTTC: number;
  monthly: number;
  yearly: number;
  /** Récurrent ramené au mois (mensuel + annuel/12) */
  recurringMonthlyEquivalent: number;
  lineTotals: number[];
}

export function lineTotal(l: Pick<PriceLine, "unitPrice" | "quantity">): number {
  const q = Math.max(0, Math.floor(l.quantity));
  return l.unitPrice * q;
}

/**
 * La remise ne s'applique qu'aux montants uniques (jamais aux abonnements),
 * et ne peut pas rendre le total négatif.
 * vatRate en centièmes de % (2000 = 20 %).
 */
export function computeTotals(lines: PriceLine[], discount: Discount = { type: "NONE", value: 0 }, vatRate = 0): Totals {
  const lineTotals = lines.map(lineTotal);
  let oneTimeSubtotal = 0;
  let monthly = 0;
  let yearly = 0;
  lines.forEach((l, i) => {
    if (l.billing === "MONTHLY") monthly += lineTotals[i];
    else if (l.billing === "YEARLY") yearly += lineTotals[i];
    else oneTimeSubtotal += lineTotals[i];
  });

  let d = 0;
  if (discount.type === "PERCENT") d = Math.round((oneTimeSubtotal * clamp(discount.value, 0, 10000)) / 10000);
  else if (discount.type === "AMOUNT") d = Math.max(0, discount.value);
  d = Math.min(d, oneTimeSubtotal);

  const oneTimeTotal = oneTimeSubtotal - d;
  const vat = Math.round((oneTimeTotal * Math.max(0, vatRate)) / 10000);
  return {
    oneTimeSubtotal,
    discount: d,
    oneTimeTotal,
    vat,
    oneTimeTotalTTC: oneTimeTotal + vat,
    monthly,
    yearly,
    recurringMonthlyEquivalent: monthly + Math.round(yearly / 12),
    lineTotals,
  };
}

function clamp(n: number, a: number, b: number) {
  return Math.min(b, Math.max(a, n));
}

/** Construit les lignes de prix d'un projet à partir du pack, des options et des modifications facturées. */
export function buildProjectLines(input: {
  pack?: { name: string; price: number; isCustom?: boolean; tagline?: string } | null;
  customPackPrice?: number | null;
  options: { name: string; unitPrice: number; quantity: number; billing: string; description?: string }[];
  billableRevisions?: { title: string; price: number }[];
}): PriceLine[] {
  const lines: PriceLine[] = [];
  if (input.pack) {
    const price = input.pack.isCustom ? input.customPackPrice ?? 0 : input.pack.price;
    lines.push({ kind: "PACK", label: `Pack ${input.pack.name}`, description: input.pack.tagline, unitPrice: price, quantity: 1, billing: "ONE_TIME" });
  }
  for (const o of input.options) {
    lines.push({
      kind: "OPTION",
      label: o.name,
      description: o.description,
      unitPrice: o.unitPrice,
      quantity: o.quantity,
      billing: (["ONE_TIME", "MONTHLY", "YEARLY"].includes(o.billing) ? o.billing : "ONE_TIME") as Billing,
    });
  }
  for (const r of input.billableRevisions ?? []) {
    lines.push({ kind: "REVISION", label: `Modification supplémentaire — ${r.title}`, unitPrice: r.price, quantity: 1, billing: "ONE_TIME" });
  }
  return lines;
}
