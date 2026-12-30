// Fonctions pures du module Stock (testables sans base de données).

export type ImportRow = {
  barcode: string; reference: string; name: string; brand: string; category: string;
  location: string; quantity: number; minQuantity: number; price: number; supplier: string;
};

/** Code scanné ou saisi : espaces retirés, majuscules (les références se tapent souvent en minuscules). */
export function normCode(v: string): string {
  return v.replace(/\s+/g, "").toUpperCase();
}

/** Prix « 12,50 », « 12.50 € », « 1 250,00 » → centimes. */
export function parsePrice(v: string): number {
  const t = v.replace(/[^\d,.-]/g, "");
  if (!t) return 0;
  const lastSep = Math.max(t.lastIndexOf(","), t.lastIndexOf("."));
  const num = lastSep >= 0 && t.length - lastSep - 1 <= 2
    ? Number(t.slice(0, lastSep).replace(/[.,]/g, "") + "." + t.slice(lastSep + 1))
    : Number(t.replace(/[.,]/g, ""));
  return Number.isFinite(num) ? Math.max(0, Math.round(num * 100)) : 0;
}

export function parseQty(v: string): number {
  const n = parseInt(v.replace(/[^\d-]/g, ""), 10);
  return Number.isFinite(n) ? n : 0;
}

/** Découpe un CSV / un collage Excel (séparateur ; , ou tabulation détecté, guillemets gérés). */
export function parseTable(text: string): string[][] {
  const src = text.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");
  const first = src.split("\n").find((l) => l.trim()) ?? "";
  const counts = [["\t", (first.match(/\t/g) || []).length], [";", (first.match(/;/g) || []).length], [",", (first.match(/,/g) || []).length]] as const;
  const sep = [...counts].sort((a, b) => b[1] - a[1])[0][1] > 0 ? [...counts].sort((a, b) => b[1] - a[1])[0][0] : ";";
  const rows: string[][] = [];
  let row: string[] = [], cell = "", q = false;
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (q) {
      if (ch === '"' && src[i + 1] === '"') { cell += '"'; i++; }
      else if (ch === '"') q = false;
      else cell += ch;
    } else if (ch === '"' && cell === "") q = true;
    else if (ch === sep) { row.push(cell); cell = ""; }
    else if (ch === "\n") { row.push(cell); rows.push(row); row = []; cell = ""; }
    else cell += ch;
  }
  if (cell !== "" || row.length) { row.push(cell); rows.push(row); }
  return rows.map((r) => r.map((c) => c.trim())).filter((r) => r.some((c) => c));
}

const HEADERS: Record<keyof ImportRow, RegExp> = {
  barcode: /^(code.?barre|codebarre|ean|ean13|gtin|barcode|upc|code ean)/i,
  reference: /^(r[ée]f\.?|r[ée]f[ée]rence|r[ée]f\.? ?(fab|fabricant|oem|article|interne)|r[ée]f[ée]rence (fabricant|oem|article)|oem|sku|code article|n° ?article|article)$/i,
  name: /^(d[ée]signation|nom|libell[ée]|description|produit|pi[èe]ce|article name|name)/i,
  brand: /^(marque|fabricant|brand|manufacturer)/i,
  category: /^(cat[ée]gorie|famille|rayon|type|category)/i,
  location: /^(emplacement|localisation|[ée]tag[èe]re|casier|location|place)/i,
  quantity: /^(qt[ée]|quantit[ée]|stock|qty|quantity|nombre)/i,
  minQuantity: /^(min|minimum|seuil|stock mini|qt[ée] ?mini?)/i,
  price: /^(prix|pv|prix de vente|tarif|price|pvc)/i,
  supplier: /^(fournisseur|supplier|grossiste)/i,
};

/** Associe chaque colonne du fichier à un champ, d'après l'en-tête. */
export function mapHeaders(header: string[]): Partial<Record<keyof ImportRow, number>> {
  const out: Partial<Record<keyof ImportRow, number>> = {};
  // « Stock mini » doit aller au minimum, pas à la quantité : on teste minQuantity avant quantity.
  const order: (keyof ImportRow)[] = ["barcode", "minQuantity", "reference", "name", "brand", "category", "location", "quantity", "price", "supplier"];
  header.forEach((h, i) => {
    const t = h.trim();
    for (const k of order) if (out[k] === undefined && HEADERS[k].test(t)) { out[k] = i; break; }
  });
  return out;
}

/** Lignes d'import valides (il faut au moins une désignation, une référence ou un code-barres). */
export function rowsFromTable(table: string[][]): { rows: ImportRow[]; skipped: number; mapped: (keyof ImportRow)[] } {
  if (table.length < 2) return { rows: [], skipped: 0, mapped: [] };
  const map = mapHeaders(table[0]);
  const get = (r: string[], k: keyof ImportRow) => (map[k] === undefined ? "" : r[map[k]!] ?? "");
  const rows: ImportRow[] = [];
  let skipped = 0;
  for (const r of table.slice(1)) {
    const reference = get(r, "reference"), barcode = normCode(get(r, "barcode")), name = get(r, "name");
    if (!reference && !barcode && !name) { skipped++; continue; }
    rows.push({
      barcode, reference, name: name || reference || barcode,
      brand: get(r, "brand"), category: get(r, "category"), location: get(r, "location"),
      quantity: Math.max(0, parseQty(get(r, "quantity"))), minQuantity: Math.max(0, parseQty(get(r, "minQuantity"))),
      price: parsePrice(get(r, "price")), supplier: get(r, "supplier"),
    });
  }
  return { rows, skipped, mapped: Object.keys(map) as (keyof ImportRow)[] };
}

/** Recherche tolérante : référence ou code-barres sans espaces/tirets, ou mots de la désignation. */
export function matches(item: { barcode: string; reference: string; name: string; brand: string; location: string; category: string }, q: string): boolean {
  const t = q.trim().toLowerCase();
  if (!t) return true;
  const compact = (s: string) => s.toLowerCase().replace(/[\s.\-/]/g, "");
  const ct = compact(t);
  if (ct && (compact(item.reference).includes(ct) || compact(item.barcode).includes(ct))) return true;
  const hay = `${item.name} ${item.brand} ${item.category} ${item.location} ${item.reference}`.toLowerCase();
  return t.split(/\s+/).every((w) => hay.includes(w));
}

const csvCell = (v: string | number) => { const s = String(v); return /[;"\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
export function toCsv(items: ImportRow[]): string {
  const head = ["Code-barres", "Référence", "Désignation", "Marque", "Catégorie", "Emplacement", "Quantité", "Stock mini", "Prix", "Fournisseur"];
  const lines = items.map((i) => [i.barcode, i.reference, i.name, i.brand, i.category, i.location, i.quantity, i.minQuantity, (i.price / 100).toFixed(2).replace(".", ","), i.supplier].map(csvCell).join(";"));
  return "\uFEFF" + [head.join(";"), ...lines].join("\r\n");
}
