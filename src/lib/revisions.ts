/**
 * Quota de modifications incluses — logique pure.
 *
 * Règles :
 *  - Seules les demandes SIMPLE, non refusées et marquées countsAgainstQuota consomment le quota.
 *  - BUGFIX (bug / erreur de l'agence) ne consomme jamais le quota et n'est jamais facturé.
 *  - MAJOR (nouvelle page, fonctionnalité, refonte…) ne consomme pas le quota : supplément ou devis.
 *  - Au-delà du quota, une demande SIMPLE devient payante au tarif configuré (ou prix personnalisé).
 */

export interface RevisionLike {
  id: string;
  kind: string; // SIMPLE | MAJOR | BUGFIX
  status: string; // PENDING | ACCEPTED | IN_PROGRESS | DONE | REFUSED
  countsAgainstQuota: boolean;
  createdAt: Date;
}

export function consumesQuota(r: Pick<RevisionLike, "kind" | "status" | "countsAgainstQuota">): boolean {
  return r.kind === "SIMPLE" && r.countsAgainstQuota && r.status !== "REFUSED" && r.status !== "PENDING";
}

export interface QuotaState {
  included: number;
  used: number;
  remaining: number;
  /** ids des demandes au-delà du quota (à facturer) */
  overQuotaIds: string[];
}

export function quotaState(included: number, revisions: RevisionLike[]): QuotaState {
  const counted = revisions
    .filter(consumesQuota)
    .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
  const used = Math.min(counted.length, included);
  return {
    included,
    used,
    remaining: Math.max(0, included - counted.length),
    overQuotaIds: counted.slice(included).map((r) => r.id),
  };
}

/** Lors de l'acceptation d'une demande : doit-elle être facturée ? */
export function decideBilling(input: {
  kind: string;
  included: number;
  alreadyCounted: number;
  unitPrice: number;
  customPrice?: number | null;
}): { countsAgainstQuota: boolean; billable: boolean; price: number; reason: string } {
  if (input.kind === "BUGFIX") {
    return { countsAgainstQuota: false, billable: false, price: 0, reason: "Correction de bug / erreur agence : gratuite, hors quota." };
  }
  if (input.kind === "MAJOR") {
    const price = input.customPrice ?? 0;
    return {
      countsAgainstQuota: false,
      billable: true,
      price,
      reason: "Travail important : hors modifications gratuites, supplément ou nouveau devis.",
    };
  }
  if (input.alreadyCounted < input.included) {
    return {
      countsAgainstQuota: true,
      billable: false,
      price: 0,
      reason: `Incluse dans le pack (${input.alreadyCounted + 1}/${input.included}).`,
    };
  }
  return {
    countsAgainstQuota: true,
    billable: true,
    price: input.customPrice ?? input.unitPrice,
    reason: `Quota de ${input.included} modification(s) atteint : modification supplémentaire facturée.`,
  };
}
