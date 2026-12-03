/**
 * Garde-contraste déterministe.
 * Garantit que les couleurs du thème restent LISIBLES (texte sur fond, texte sur
 * les cartes "surface", texte des boutons sur la couleur principale, texte
 * secondaire "muted"), quelle que soit la palette choisie par l'IA ou l'utilisateur.
 *
 * Module PUR (pas de "server-only") : utilisable aussi bien côté serveur (après
 * génération / édition IA) que côté éditeur (bouton « Corriger la lisibilité »).
 */
import type { SiteDoc, Theme } from "./schema";

type Colors = Theme["colors"];
type RGB = { r: number; g: number; b: number };

const clamp = (n: number, lo = 0, hi = 255) => Math.min(hi, Math.max(lo, n));

function parseHex(hex: string): RGB | null {
  if (typeof hex !== "string") return null;
  let h = hex.trim().replace(/^#/, "");
  if (h.length === 3) h = h.split("").map((c) => c + c).join("");
  if (h.length === 8) h = h.slice(0, 6); // ignore alpha
  if (!/^[0-9a-fA-F]{6}$/.test(h)) return null;
  return { r: parseInt(h.slice(0, 2), 16), g: parseInt(h.slice(2, 4), 16), b: parseInt(h.slice(4, 6), 16) };
}

function toHex({ r, g, b }: RGB): string {
  return "#" + [r, g, b].map((n) => clamp(Math.round(n)).toString(16).padStart(2, "0")).join("");
}

function srgbToLin(c: number): number {
  const s = c / 255;
  return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
}

/** Luminance relative WCAG (0 = noir, 1 = blanc). */
export function luminance(hex: string): number {
  const rgb = parseHex(hex);
  if (!rgb) return 0;
  return 0.2126 * srgbToLin(rgb.r) + 0.7152 * srgbToLin(rgb.g) + 0.0722 * srgbToLin(rgb.b);
}

/** Ratio de contraste WCAG entre deux couleurs (1 à 21). */
export function contrast(a: string, b: string): number {
  const la = luminance(a);
  const lb = luminance(b);
  const [hi, lo] = la >= lb ? [la, lb] : [lb, la];
  return (hi + 0.05) / (lo + 0.05);
}

/** Mélange linéaire de deux couleurs (t = 0 → a, t = 1 → b). */
function mix(a: string, b: string, t: number): string {
  const ca = parseHex(a) ?? { r: 0, g: 0, b: 0 };
  const cb = parseHex(b) ?? { r: 255, g: 255, b: 255 };
  return toHex({ r: ca.r + (cb.r - ca.r) * t, g: ca.g + (cb.g - ca.g) * t, b: ca.b + (cb.b - ca.b) * t });
}

/** Choisit, entre noir et blanc, la couleur qui contraste le mieux avec `bg`. */
function bestInkOn(bg: string): string {
  return contrast("#ffffff", bg) >= contrast("#1a1a1a", bg) ? "#ffffff" : "#1a1a1a";
}

/**
 * Décale `fg` par petits pas vers `target` jusqu'à atteindre le contraste visé
 * avec `bg`. Sert à garder la teinte d'origine le plus possible plutôt que de
 * tout remplacer par du noir/blanc.
 */
function nudgeUntil(fg: string, bg: string, target: string, ratio: number): string {
  if (contrast(fg, bg) >= ratio) return fg;
  for (let t = 0.1; t <= 1.0001; t += 0.1) {
    const c = mix(fg, target, t);
    if (contrast(c, bg) >= ratio) return c;
  }
  return target;
}

const AA = 4.5; // texte normal
const AA_LARGE = 3; // texte secondaire / grand

/**
 * Corrige une palette pour garantir les contrastes essentiels, en préservant au
 * maximum l'intention (couleur de marque `primary`, ambiance claire ou foncée).
 * Idempotent : une palette déjà lisible n'est pas modifiée.
 */
export function enforceReadableColors(input: Colors): Colors {
  const c: Colors = { ...input };

  // Garde-fous : des hex valides.
  const safe = (v: string, fallback: string) => (parseHex(v) ? v : fallback);
  c.bg = safe(c.bg, "#ffffff");
  c.surface = safe(c.surface, "#f7f7f5");
  c.text = safe(c.text, "#1a1a1a");
  c.muted = safe(c.muted, "#6b7280");
  c.primary = safe(c.primary, "#111111");
  c.onPrimary = safe(c.onPrimary, "#ffffff");
  c.accent = safe(c.accent, c.primary);
  c.border = safe(c.border, "#e5e5e5");

  const bgDark = luminance(c.bg) < 0.4;

  // 1) Texte principal lisible sur le fond.
  if (contrast(c.text, c.bg) < AA) c.text = bestInkOn(c.bg);

  // 2) "surface" (cartes, pied de page) : le texte doit y rester lisible.
  //    Si ça coince, on rapproche surface du fond (en gardant l'ambiance claire/foncée).
  if (contrast(c.text, c.surface) < AA) {
    let s = mix(c.bg, c.text, bgDark ? 0.08 : 0.05); // léger voile
    if (contrast(c.text, s) < AA) s = c.bg; // repli sûr : même que le fond
    c.surface = s;
  }

  // 3) Texte des boutons (onPrimary) sur la couleur principale.
  if (contrast(c.onPrimary, c.primary) < AA) c.onPrimary = bestInkOn(c.primary);

  // 4) Texte secondaire "muted" : lisible sur fond ET sur surface, sans devenir
  //    aussi foncé que le texte principal (il doit rester visiblement plus doux).
  if (contrast(c.muted, c.bg) < AA_LARGE || contrast(c.muted, c.surface) < AA_LARGE) {
    let m = nudgeUntil(c.muted, c.bg, c.text, AA_LARGE);
    if (contrast(m, c.surface) < AA_LARGE) m = nudgeUntil(m, c.surface, c.text, AA_LARGE);
    c.muted = m;
  }

  // 5) Bordure discrète mais visible : ni identique au fond, ni trop contrastée.
  if (contrast(c.border, c.bg) < 1.08) c.border = mix(c.bg, c.text, bgDark ? 0.22 : 0.14);

  return c;
}

/** Applique le garde-contraste au thème d'un SiteDoc (renvoie un nouveau doc). */
export function enforceReadableTheme(doc: SiteDoc): SiteDoc {
  const colors = enforceReadableColors(doc.theme.colors);
  return { ...doc, theme: { ...doc.theme, colors } };
}

/** True si la palette passe déjà tous les contrastes essentiels (aucune correction utile). */
export function themeIsReadable(colors: Colors): boolean {
  const fixed = enforceReadableColors(colors);
  return (["bg", "surface", "text", "muted", "primary", "onPrimary", "border"] as const).every((k) => fixed[k] === colors[k]);
}
