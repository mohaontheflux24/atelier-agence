import { z } from "zod";

/** Informations de projet (brief) — saisies par l'agence ou importées du formulaire client. */
export const BriefSchema = z.object({
  businessName: z.string().default(""),
  description: z.string().default(""),
  targetAudience: z.string().default(""),
  strengths: z.string().default(""),
  services: z.array(z.object({ name: z.string(), description: z.string().default(""), price: z.string().default("") })).default([]),
  pricesText: z.string().default(""),
  hours: z.array(z.object({ day: z.string(), hours: z.string() })).default([]),
  phone: z.string().default(""),
  whatsapp: z.string().default(""),
  email: z.string().default(""),
  address: z.string().default(""),
  city: z.string().default(""),
  postalCode: z.string().default(""),
  zone: z.string().default(""),
  socials: z.record(z.string()).default({}),
  style: z.string().default(""),
  colors: z.string().default(""),
  inspirations: z.string().default(""),
  features: z.array(z.string()).default([]),
  menuText: z.string().default(""),
  team: z.string().default(""),
  extra: z.string().default(""),
  instructions: z.string().default(""),
  logoAssetId: z.string().default(""),
  photoAssetIds: z.array(z.string()).default([]),
  bookingUrl: z.string().default(""),
  // Infos légales (Belgique) — facultatives, pour les mentions légales / RGPD.
  legalForm: z.string().default(""),      // ex : SRL, SA, indépendant en personne physique
  companyNumber: z.string().default(""),  // n° d'entreprise (BCE), ex : 0123.456.789
  vatNumber: z.string().default(""),      // n° TVA, ex : BE0123.456.789
  legalRep: z.string().default(""),       // responsable de la publication
  bilingualNL: z.boolean().default(false),// publier aussi une version néerlandaise
  // Alertes de réservation (formulaires du site publié)
  notifyEmail: z.string().default(""),     // email qui reçoit les alertes (défaut : email du site)
  telegramChatId: z.string().default(""),  // identifiant Telegram du destinataire des alertes
});
export type Brief = z.infer<typeof BriefSchema>;

export function parseBrief(v: unknown): Brief {
  const r = BriefSchema.safeParse(v ?? {});
  return r.success ? r.data : BriefSchema.parse({});
}

export const FEATURE_CHOICES = [
  "Bouton d'appel", "Bouton WhatsApp", "Formulaire de contact", "Demande de devis", "Réservation / rendez-vous",
  "Menu / carte", "Galerie photos", "Google Maps", "Avis clients", "Tarifs", "FAQ", "Multilingue", "Catalogue produits", "Paiement en ligne",
] as const;

/** "Lundi: 9h-19h\nMardi: ..." -> [{day, hours}] */
export function parseHoursText(t: string): { day: string; hours: string }[] {
  return t
    .split(/\n+/)
    .map((l) => l.trim())
    .filter(Boolean)
    .map((l) => {
      const m = l.match(/^([^:–-]+)\s*[:–-]\s*(.+)$/);
      return m ? { day: m[1].trim(), hours: m[2].trim() } : { day: l, hours: "" };
    });
}

export function hoursToText(h: { day: string; hours: string }[]): string {
  return h.map((x) => `${x.day} : ${x.hours}`).join("\n");
}

/** "Coupe homme | Dégradé, finitions | 25 €" par ligne -> services */
export function parseServicesText(t: string): Brief["services"] {
  return t
    .split(/\n+/)
    .map((l) => l.trim())
    .filter(Boolean)
    .map((l) => {
      const parts = l.split("|").map((x) => x.trim());
      if (parts.length >= 3) return { name: parts[0], description: parts[1], price: parts[2] };
      if (parts.length === 2) return /\d/.test(parts[1]) && parts[1].length < 18 ? { name: parts[0], description: "", price: parts[1] } : { name: parts[0], description: parts[1], price: "" };
      const m = l.match(/^(.*?)[\s:–-]+(\d+[.,]?\d*\s*€.*)$/);
      return m ? { name: m[1].trim(), description: "", price: m[2].trim() } : { name: l, description: "", price: "" };
    });
}

export function servicesToText(s: Brief["services"]): string {
  return s.map((x) => [x.name, x.description, x.price].filter((v, i) => i === 0 || v).join(" | ")).join("\n");
}
