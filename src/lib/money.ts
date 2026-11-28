/** Tous les montants sont manipulés en centimes (entiers). */

const fmt = new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" });
const fmtRound = new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR", maximumFractionDigits: 0 });

export function euros(cents: number, opts: { round?: boolean } = {}): string {
  const v = cents / 100;
  if (opts.round && Number.isInteger(v)) return fmtRound.format(v);
  return fmt.format(v);
}

/** Version sans espace insécable étroit (pour PDF en polices standard). */
export function eurosPlain(cents: number): string {
  return euros(cents).replace(/[  ]/g, " ");
}

/** "199", "199,50", "199.5", "1 299,00 €" -> centimes. Renvoie null si invalide. */
export function parseEuros(input: string | number | null | undefined): number | null {
  if (input === null || input === undefined) return null;
  if (typeof input === "number") return Number.isFinite(input) ? Math.round(input * 100) : null;
  const cleaned = input.replace(/[€\s  ]/g, "").replace(",", ".");
  if (cleaned === "") return null;
  if (!/^-?\d+(\.\d{1,2})?$/.test(cleaned)) return null;
  const [int, dec = ""] = cleaned.replace("-", "").split(".");
  const cents = parseInt(int, 10) * 100 + parseInt((dec + "00").slice(0, 2), 10);
  return cleaned.startsWith("-") ? -cents : cents;
}

export function centsToInput(cents: number): string {
  return (cents / 100).toFixed(2).replace(".", ",").replace(/,00$/, "");
}
