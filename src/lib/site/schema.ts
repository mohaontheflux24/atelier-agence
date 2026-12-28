import { z } from "zod";
import { MODELS_3D, product3dDefaults } from "./product3d";

/**
 * Document de site — source unique de vérité d'un site généré.
 * Rendu en HTML statique par render.ts (aperçu éditeur, lien client, export/déploiement).
 */

export const SECTION_TYPES = [
  "hero", "about", "services", "pricing", "menu", "gallery", "showcase", "features", "stats", "testimonials",
  "team", "hours", "contact", "cta", "faq", "booking", "quote", "zone", "compare", "image", "text", "custom", "product3d", "immersivemenu", "journey",
] as const;
export type SectionType = (typeof SECTION_TYPES)[number];

export const SECTION_VARIANTS: Record<SectionType, string[]> = {
  hero: ["split", "centered", "fullbleed", "editorial", "minimal"],
  about: ["split", "stacked", "quote"],
  services: ["cards", "list", "numbered", "icons", "images"],
  pricing: ["table", "cards"],
  menu: ["classic", "two-columns", "cards"],
  gallery: ["grid", "masonry", "carousel"],
  showcase: ["scroll", "stack"],
  features: ["grid", "checklist", "band"],
  stats: ["row", "band"],
  testimonials: ["cards", "single"],
  team: ["grid", "list"],
  hours: ["table", "compact"],
  contact: ["split", "card", "map"],
  cta: ["band", "card", "split"],
  faq: ["accordion", "two-columns"],
  booking: ["form", "external"],
  quote: ["form", "steps"],
  zone: ["list", "chips"],
  compare: ["slider"],
  image: ["wide", "full"],
  text: ["default", "narrow"],
  custom: ["default"],
  product3d: [...MODELS_3D],
  immersivemenu: ["spin", "scene"],
  journey: ["fade"],
};

export const SECTION_LABELS: Record<SectionType, string> = {
  hero: "En-tête (hero)", about: "À propos", services: "Services", pricing: "Tarifs", menu: "Menu / carte",
  gallery: "Galerie", showcase: "Immersive (au défilement)", features: "Points forts", stats: "Chiffres clés", testimonials: "Avis clients", team: "Équipe",
  hours: "Horaires", contact: "Contact", cta: "Appel à l'action", faq: "FAQ", booking: "Réservation", compare: "Avant / Après (curseur)", image: "Grande image",
  quote: "Demande de devis", zone: "Zone d'intervention", text: "Texte libre", custom: "HTML personnalisé", product3d: "Produit 3D interactif", immersivemenu: "Menu immersif (restaurant)", journey: "Parcours immersif (étapes, avant/après)",
};

export const STYLES = ["editorial", "bold", "minimal", "luxury", "industrial", "warm", "fresh", "playful", "cinematic"] as const;
export type SiteStyle = (typeof STYLES)[number];

const colorRe = /^#[0-9a-fA-F]{3,8}$/;
const Color = z.string().regex(colorRe, "Couleur hexadécimale attendue");

export const ThemeSchema = z.object({
  style: z.enum(STYLES).default("minimal"),
  colors: z.object({
    bg: Color, surface: Color, text: Color, muted: Color, primary: Color, onPrimary: Color, accent: Color, border: Color,
  }),
  fonts: z.object({ heading: z.string().min(1), body: z.string().min(1) }),
  radius: z.enum(["none", "sm", "md", "lg", "full"]).default("md"),
  buttonStyle: z.enum(["solid", "outline", "pill"]).default("solid"),
  headerStyle: z.enum(["solid", "transparent", "centered", "dark"]).default("solid"),
  density: z.enum(["compact", "normal", "airy"]).default("normal"),
  animations: z.boolean().default(true),
});
export type Theme = z.infer<typeof ThemeSchema>;

export const SectionSchema = z.object({
  id: z.string().min(1),
  type: z.enum(SECTION_TYPES),
  variant: z.string().optional(),
  hidden: z.boolean().optional(),
  /** Fond alterné : "default" | "surface" | "primary" | "dark" */
  tone: z.enum(["default", "surface", "primary", "dark"]).optional(),
  /** Couleur de fond libre (hex) — prioritaire sur tone. Le texte lisible est calculé seul si fg est absent. */
  bg: Color.optional(),
  /** Couleur du texte de la section (hex) — facultatif, sinon calculée pour rester lisible sur bg. */
  fg: Color.optional(),
  props: z.record(z.unknown()),
});
export type Section = z.infer<typeof SectionSchema>;

export const PageSchema = z.object({
  id: z.string().min(1),
  slug: z.string(), // "" = accueil
  title: z.string().min(1),
  inNav: z.boolean().default(true),
  seo: z.object({
    title: z.string().default(""),
    description: z.string().default(""),
    keywords: z.array(z.string()).default([]),
    ogImage: z.string().default(""),
    noindex: z.boolean().default(false),
  }),
  sections: z.array(SectionSchema),
});
export type Page = z.infer<typeof PageSchema>;

export const SiteDocSchema = z.object({
  version: z.literal(1),
  meta: z.object({
    businessName: z.string().min(1),
    sector: z.string().default(""),
    lang: z.string().default("fr"),
    tagline: z.string().default(""),
    phone: z.string().default(""),
    whatsapp: z.string().default(""),
    email: z.string().default(""),
    address: z.string().default(""),
    city: z.string().default(""),
    postalCode: z.string().default(""),
    areaServed: z.array(z.string()).default([]),
    hours: z.array(z.object({ day: z.string(), hours: z.string() })).default([]),
    socials: z.record(z.string()).default({}),
    schemaType: z.string().default("LocalBusiness"),
    siteUrl: z.string().default(""),
    favicon: z.string().default(""),
  }),
  theme: ThemeSchema,
  nav: z.object({
    logoText: z.string().default(""),
    logo: z.string().default(""),
    cta: z.object({ label: z.string(), href: z.string() }).nullable().default(null),
  }),
  footer: z.object({ text: z.string().default(""), showHours: z.boolean().default(true), showContact: z.boolean().default(true), cta: z.object({ label: z.string(), href: z.string() }).nullable().default(null) }),
  floating: z.object({ call: z.boolean().default(true), whatsapp: z.boolean().default(false) }),
  pages: z.array(PageSchema).min(1),
});
export type SiteDoc = z.infer<typeof SiteDocSchema>;

export function parseSiteDoc(v: unknown): SiteDoc {
  return SiteDocSchema.parse(v);
}

export function safeParseSiteDoc(v: unknown) {
  return SiteDocSchema.safeParse(v);
}

let counter = 0;
export function newId(prefix = "s"): string {
  counter = (counter + 1) % 1e6;
  return `${prefix}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}${counter.toString(36)}`;
}

/** Valeurs par défaut des props pour une nouvelle section ajoutée manuellement. */
export function defaultSection(type: SectionType): Section {
  const id = newId(type.slice(0, 3));
  const P: Record<SectionType, Record<string, unknown>> = {
    hero: { eyebrow: "", title: "Titre principal", subtitle: "Une phrase qui explique ce que vous faites et pour qui.", image: "", ctaPrimary: { label: "Nous contacter", href: "#contact" }, ctaSecondary: { label: "", href: "" }, badges: [] },
    about: { title: "À propos", text: "Présentez l'entreprise, son histoire et ce qui la rend différente.", image: "", stats: [] },
    services: { title: "Nos services", intro: "", items: [{ title: "Service", description: "Description du service.", price: "", icon: "check", image: "" }] },
    pricing: { title: "Tarifs", intro: "", groups: [{ name: "Prestations", items: [{ name: "Prestation", description: "", price: "0 €" }] }], note: "" },
    menu: { title: "La carte", intro: "", categories: [{ name: "Entrées", items: [{ name: "Plat", description: "", price: "0 €", tags: [] }] }], note: "Allergènes : liste disponible sur demande." },
    gallery: { title: "Galerie", intro: "", images: [] },
    showcase: { eyebrow: "", title: "Découvrez en détail", intro: "", image: "", imageAlt: "", steps: [{ title: "Un point fort", text: "Décrivez ce détail, cette fonctionnalité ou cette étape. En défilant, l'image zoome dessus.", focus: "" }] },
    features: { title: "Pourquoi nous choisir", items: [{ title: "Point fort", description: "Explication courte." }] },
    stats: { items: [{ value: "10+", label: "années d'expérience" }] },
    testimonials: { title: "Ils nous font confiance", items: [], note: "" },
    team: { title: "L'équipe", members: [] },
    hours: { title: "Horaires", note: "" },
    contact: { title: "Contact", text: "", showForm: true, showMap: true, formTitle: "Envoyer un message" },
    cta: { title: "Prêt à démarrer ?", text: "", button: { label: "Appeler", href: "tel:" } },
    faq: { title: "Questions fréquentes", items: [{ q: "Question ?", a: "Réponse." }] },
    booking: { title: "Réserver", text: "", externalUrl: "", services: [] },
    quote: { title: "Demander un devis", text: "Réponse rapide, sans engagement.", services: [] },
    zone: { title: "Zone d'intervention", text: "", cities: [] },
    compare: { title: "Avant / après", intro: "Glissez le curseur pour voir la transformation.", items: [{ before: "", after: "", label: "" }] },
    image: { image: "", alt: "", caption: "" },
    text: { title: "", body: "" },
    custom: { html: "<div style=\"padding:48px;text-align:center\">Bloc HTML</div>" },
    product3d: product3dDefaults("canape"),
    immersivemenu: { eyebrow: "", title: "La carte", subtitle: "", dishes: [], orderLabel: "Ajouter à la commande", note: "" },
    journey: { eyebrow: "", title: "Notre méthode", intro: "", steps: [] },
  };
  return { id, type, variant: SECTION_VARIANTS[type][0], props: P[type] };
}
