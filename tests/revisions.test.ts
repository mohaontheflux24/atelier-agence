import { describe, expect, it } from "vitest";
import { decideBilling, quotaState } from "@/lib/revisions";

const r = (id: string, kind: string, status: string, counts = true, t = 0) => ({ id, kind, status, countsAgainstQuota: counts, createdAt: new Date(2026, 0, 1, 0, 0, t) });

describe("quota de modifications", () => {
  it("Business : 3 incluses, la 4e est hors quota", () => {
    const q = quotaState(3, [r("a", "SIMPLE", "DONE", true, 1), r("b", "SIMPLE", "DONE", true, 2), r("c", "SIMPLE", "ACCEPTED", true, 3), r("d", "SIMPLE", "IN_PROGRESS", true, 4)]);
    expect(q.used).toBe(3);
    expect(q.remaining).toBe(0);
    expect(q.overQuotaIds).toEqual(["d"]);
  });
  it("bugs, travaux importants, refusées et en attente ne consomment pas", () => {
    const q = quotaState(1, [r("a", "BUGFIX", "DONE", false), r("b", "MAJOR", "DONE", false), r("c", "SIMPLE", "REFUSED"), r("d", "SIMPLE", "PENDING")]);
    expect(q.used).toBe(0);
    expect(q.remaining).toBe(1);
  });
  it("décision de facturation", () => {
    expect(decideBilling({ kind: "SIMPLE", included: 1, alreadyCounted: 0, unitPrice: 3000 })).toMatchObject({ billable: false, countsAgainstQuota: true });
    expect(decideBilling({ kind: "SIMPLE", included: 1, alreadyCounted: 1, unitPrice: 3000 })).toMatchObject({ billable: true, price: 3000 });
    expect(decideBilling({ kind: "SIMPLE", included: 1, alreadyCounted: 1, unitPrice: 3000, customPrice: 1500 }).price).toBe(1500);
    expect(decideBilling({ kind: "BUGFIX", included: 0, alreadyCounted: 9, unitPrice: 3000 })).toMatchObject({ billable: false, countsAgainstQuota: false, price: 0 });
    expect(decideBilling({ kind: "MAJOR", included: 5, alreadyCounted: 0, unitPrice: 3000, customPrice: 9000 })).toMatchObject({ billable: true, countsAgainstQuota: false, price: 9000 });
  });
});
