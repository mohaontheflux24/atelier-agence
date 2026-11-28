import { describe, expect, it } from "vitest";
import { buildProjectLines, computeTotals } from "@/lib/pricing";
import { parseEuros, euros } from "@/lib/money";

describe("calcul de prix", () => {
  it("Starter + modification + page + SEO avancé (exemple du brief)", () => {
    const lines = buildProjectLines({
      pack: { name: "Starter", price: 19900 },
      options: [
        { name: "Modification supplémentaire", unitPrice: 3000, quantity: 1, billing: "ONE_TIME" },
        { name: "Ajout d'une page", unitPrice: 4000, quantity: 1, billing: "ONE_TIME" },
        { name: "SEO avancé", unitPrice: 8000, quantity: 1, billing: "ONE_TIME" },
      ],
    });
    const t = computeTotals(lines);
    expect(t.oneTimeTotal).toBe(34900);
  });

  it("Business + Pack visibilité Google + NFC = 399 €", () => {
    const t = computeTotals(buildProjectLines({ pack: { name: "Business", price: 29900 }, options: [{ name: "Pack visibilité Google + NFC", unitPrice: 10000, quantity: 1, billing: "ONE_TIME" }] }));
    expect(t.oneTimeTotal).toBe(39900);
    expect(euros(t.oneTimeTotal, { round: true })).toMatch(/399/);
  });

  it("quantités, récurrent séparé, remise uniquement sur l'unique", () => {
    const lines = buildProjectLines({
      pack: { name: "Premium", price: 49900 },
      options: [
        { name: "Ajout de photos", unitPrice: 500, quantity: 4, billing: "ONE_TIME" },
        { name: "Maintenance", unitPrice: 2900, quantity: 1, billing: "MONTHLY" },
        { name: "Domaine", unitPrice: 1500, quantity: 1, billing: "YEARLY" },
      ],
    });
    const t = computeTotals(lines, { type: "PERCENT", value: 1000 });
    expect(t.oneTimeSubtotal).toBe(51900);
    expect(t.discount).toBe(5190);
    expect(t.oneTimeTotal).toBe(46710);
    expect(t.monthly).toBe(2900);
    expect(t.yearly).toBe(1500);
    expect(t.recurringMonthlyEquivalent).toBe(2900 + 125);
  });

  it("remise montant plafonnée et TVA", () => {
    const lines = buildProjectLines({ pack: { name: "Starter", price: 19900 }, options: [] });
    expect(computeTotals(lines, { type: "AMOUNT", value: 999999 }).oneTimeTotal).toBe(0);
    const t = computeTotals(lines, { type: "NONE", value: 0 }, 2000);
    expect(t.vat).toBe(3980);
    expect(t.oneTimeTotalTTC).toBe(23880);
  });

  it("pack sur mesure et modifications facturées", () => {
    const lines = buildProjectLines({ pack: { name: "Sur mesure", price: 0, isCustom: true }, customPackPrice: 120000, options: [], billableRevisions: [{ title: "Nouveau texte", price: 3000 }] });
    expect(computeTotals(lines).oneTimeTotal).toBe(123000);
  });

  it("parseEuros", () => {
    expect(parseEuros("199")).toBe(19900);
    expect(parseEuros("199,5")).toBe(19950);
    expect(parseEuros("1 299,00 €")).toBe(129900);
    expect(parseEuros("abc")).toBeNull();
    expect(parseEuros("0.1")).toBe(10);
  });
});
