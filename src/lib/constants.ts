export const PROJECT_STATUSES = [
  { key: "PROSPECT", label: "Prospect", tone: "neutral" },
  { key: "INFO_PENDING", label: "Informations à récupérer", tone: "warn" },
  { key: "INFO_RECEIVED", label: "Informations reçues", tone: "info" },
  { key: "QUOTE_TODO", label: "Devis à préparer", tone: "warn" },
  { key: "QUOTE_SENT", label: "Devis envoyé", tone: "info" },
  { key: "PAYMENT_PENDING", label: "En attente du paiement", tone: "warn" },
  { key: "IN_CREATION", label: "En création", tone: "accent" },
  { key: "IN_REVISION", label: "En cours de modification", tone: "accent" },
  { key: "AWAITING_VALIDATION", label: "En attente de validation", tone: "warn" },
  { key: "READY_TO_PUBLISH", label: "Prêt à publier", tone: "info" },
  { key: "PUBLISHING", label: "Publication en cours", tone: "info" },
  { key: "PUBLISHED", label: "Publié", tone: "success" },
  { key: "DONE", label: "Terminé", tone: "success" },
  { key: "CANCELLED", label: "Annulé", tone: "danger" },
] as const;

export type ProjectStatus = (typeof PROJECT_STATUSES)[number]["key"];
export const PROJECT_STATUS_KEYS = PROJECT_STATUSES.map((s) => s.key) as [ProjectStatus, ...ProjectStatus[]];
export const projectStatus = (k: string) => PROJECT_STATUSES.find((s) => s.key === k) ?? PROJECT_STATUSES[0];
export const ACTIVE_PROJECT_STATUSES: ProjectStatus[] = [
  "INFO_PENDING", "INFO_RECEIVED", "QUOTE_TODO", "QUOTE_SENT", "PAYMENT_PENDING",
  "IN_CREATION", "IN_REVISION", "AWAITING_VALIDATION", "READY_TO_PUBLISH", "PUBLISHING",
];

export const CLIENT_STATUSES = [
  { key: "PROSPECT", label: "Prospect", tone: "neutral" },
  { key: "ACTIVE", label: "Client actif", tone: "success" },
  { key: "INACTIVE", label: "Inactif", tone: "warn" },
  { key: "LOST", label: "Perdu", tone: "danger" },
] as const;
export const clientStatus = (k: string) => CLIENT_STATUSES.find((s) => s.key === k) ?? CLIENT_STATUSES[0];

export const SITE_TYPES = [
  { key: "VITRINE_SIMPLE", label: "Site vitrine simple", hint: "Une page, l'essentiel pour être visible" },
  { key: "VITRINE_MULTI", label: "Site vitrine multipages", hint: "Accueil, services, à propos, contact…" },
  { key: "BOOKING", label: "Site avec réservation", hint: "Demande de rendez-vous ou lien de réservation" },
  { key: "QUOTE", label: "Site avec demande de devis", hint: "Formulaire de devis qualifié" },
  { key: "RESTAURANT", label: "Site restaurant avec menu", hint: "Carte, horaires, réservation" },
  { key: "CATALOG", label: "Site catalogue", hint: "Produits présentés sans paiement en ligne" },
  { key: "ECOMMERCE", label: "Site e-commerce", hint: "Paiement en ligne — sur mesure" },
  { key: "CUSTOM", label: "Fonctionnalités personnalisées", hint: "Besoin spécifique — sur mesure" },
] as const;
export const siteType = (k: string) => SITE_TYPES.find((s) => s.key === k) ?? SITE_TYPES[0];

export const SECTORS = [
  { key: "barber", label: "Barber" },
  { key: "coiffure", label: "Coiffeur" },
  { key: "restaurant", label: "Restaurant" },
  { key: "snack", label: "Snack" },
  { key: "fastfood", label: "Fast-food" },
  { key: "chauffage", label: "Chauffagiste" },
  { key: "plomberie", label: "Plombier" },
  { key: "garage", label: "Garage automobile" },
  { key: "nettoyage", label: "Entreprise de nettoyage" },
  { key: "esthetique", label: "Esthétique" },
  { key: "onglerie", label: "Onglerie" },
  { key: "immobilier", label: "Immobilier" },
  { key: "fitness", label: "Salle de sport" },
  { key: "boutique", label: "Boutique" },
  { key: "artisan", label: "Artisan" },
  { key: "independant", label: "Indépendant" },
  { key: "pme", label: "PME" },
] as const;
export const sectorLabel = (k: string) => SECTORS.find((s) => s.key === k)?.label ?? k;

export const OPTION_CATEGORIES = [
  { key: "VISIBILITY", label: "Visibilité" },
  { key: "DESIGN", label: "Modifications & design" },
  { key: "FEATURE", label: "Fonctionnalités" },
  { key: "SERVICE", label: "Services" },
] as const;
export const optionCategory = (k: string) => OPTION_CATEGORIES.find((c) => c.key === k)?.label ?? k;

export const BILLING_TYPES = [
  { key: "ONE_TIME", label: "Paiement unique", short: "" },
  { key: "MONTHLY", label: "Mensuel", short: "/mois" },
  { key: "YEARLY", label: "Annuel", short: "/an" },
] as const;
export const billingShort = (k: string) => BILLING_TYPES.find((b) => b.key === k)?.short ?? "";
export const billingLabel = (k: string) => BILLING_TYPES.find((b) => b.key === k)?.label ?? k;

export const QUOTE_STATUSES = [
  { key: "DRAFT", label: "Brouillon", tone: "neutral" },
  { key: "SENT", label: "Envoyé", tone: "info" },
  { key: "ACCEPTED", label: "Accepté", tone: "success" },
  { key: "REFUSED", label: "Refusé", tone: "danger" },
  { key: "EXPIRED", label: "Expiré", tone: "warn" },
] as const;
export const quoteStatus = (k: string) => QUOTE_STATUSES.find((s) => s.key === k) ?? QUOTE_STATUSES[0];

export const REVISION_KINDS = [
  { key: "SIMPLE", label: "Modification simple", hint: "Texte, photo, couleur, info, ajustement — consomme le quota" },
  { key: "MAJOR", label: "Travail important", hint: "Nouvelle page, fonctionnalité, refonte — supplément ou devis" },
  { key: "BUGFIX", label: "Correction / erreur agence", hint: "Ne consomme jamais le quota" },
] as const;
export const revisionKind = (k: string) => REVISION_KINDS.find((s) => s.key === k) ?? REVISION_KINDS[0];

export const REVISION_STATUSES = [
  { key: "PENDING", label: "À examiner", tone: "warn" },
  { key: "ACCEPTED", label: "Acceptée", tone: "info" },
  { key: "IN_PROGRESS", label: "En cours", tone: "accent" },
  { key: "DONE", label: "Terminée", tone: "success" },
  { key: "REFUSED", label: "Refusée", tone: "danger" },
] as const;
export const revisionStatus = (k: string) => REVISION_STATUSES.find((s) => s.key === k) ?? REVISION_STATUSES[0];

export const NFC_STATUSES = [
  { key: "DRAFT", label: "Brouillon", tone: "neutral" },
  { key: "CONFIGURED", label: "Lien configuré", tone: "info" },
  { key: "TESTED", label: "Testée", tone: "accent" },
  { key: "PREPARED", label: "Préparée", tone: "info" },
  { key: "SHIPPED", label: "Expédiée", tone: "warn" },
  { key: "DELIVERED", label: "Livrée", tone: "success" },
  { key: "CANCELLED", label: "Annulée", tone: "danger" },
] as const;
export const nfcStatus = (k: string) => NFC_STATUSES.find((s) => s.key === k) ?? NFC_STATUSES[0];

export const NFC_TYPES = [
  { key: "PLATE", label: "Plaque NFC" },
  { key: "CARD", label: "Carte NFC" },
  { key: "STICKER", label: "Sticker NFC" },
  { key: "PACK", label: "Pack" },
] as const;

export const PAYMENT_TYPES = [
  { key: "DEPOSIT", label: "Acompte" },
  { key: "BALANCE", label: "Solde" },
  { key: "FULL", label: "Paiement complet" },
  { key: "RECURRING", label: "Abonnement" },
  { key: "EXTRA", label: "Supplément" },
] as const;
export const PAYMENT_STATUSES = [
  { key: "RECEIVED", label: "Reçu", tone: "success" },
  { key: "PENDING", label: "En attente", tone: "warn" },
  { key: "CANCELLED", label: "Annulé", tone: "danger" },
] as const;

export const EXPENSE_CATEGORIES = [
  { key: "HOSTING", label: "Hébergement" },
  { key: "DOMAIN", label: "Domaines" },
  { key: "NFC", label: "Matériel NFC" },
  { key: "AI", label: "IA / API" },
  { key: "SOFTWARE", label: "Logiciels" },
  { key: "OTHER", label: "Autre" },
] as const;

export const DEPLOY_STATUSES = [
  { key: "PENDING", label: "En file", tone: "neutral" },
  { key: "BUILDING", label: "En cours", tone: "info" },
  { key: "READY", label: "En ligne", tone: "success" },
  { key: "ERROR", label: "Échec", tone: "danger" },
  { key: "CANCELED", label: "Annulé", tone: "neutral" },
] as const;

export type Tone = "neutral" | "info" | "warn" | "success" | "danger" | "accent";

export const DEFAULT_REVISION_RULES = {
  included: [
    "Changement de texte",
    "Remplacement d'une photo",
    "Changement de couleur d'un élément",
    "Modification d'une information (horaires, tarifs, coordonnées)",
    "Ajustement simple de design",
    "Correction d'un élément existant",
  ],
  excluded: [
    "Nouvelle page",
    "Nouvelle fonctionnalité",
    "Refonte importante ou changement complet de design",
    "Ajout d'un système de réservation",
    "Création de contenus importants (rédaction complète, nouvelles galeries)",
  ],
  grouping:
    "Une demande regroupée contenant plusieurs petits changements cohérents, envoyée en une seule fois, compte comme une seule modification.",
  notCounted: [
    "Correction de bug",
    "Erreur de notre part (faute, information mal reprise, élément cassé)",
  ],
};
export type RevisionRules = typeof DEFAULT_REVISION_RULES;

/** Matrice de comparaison par défaut (valeurs par slug de pack : "yes", "no" ou texte court). */
export type ComparisonRow = { label: string; values: Record<string, string> };
export const DEFAULT_COMPARISON: ComparisonRow[] = [
  { label: "Type de site", values: { starter: "Vitrine simple", business: "Site personnalisé", premium: "Site premium sur mesure" } },
  { label: "Design", values: { starter: "Propre et professionnel", business: "Plus travaillé, adapté au métier", premium: "Haut de gamme personnalisé" } },
  { label: "Adapté mobile, tablette et ordinateur", values: { starter: "yes", business: "yes", premium: "yes" } },
  { label: "Présentation de l'activité et des services", values: { starter: "yes", business: "yes", premium: "yes" } },
  { label: "Coordonnées et bouton d'appel", values: { starter: "yes", business: "yes", premium: "yes" } },
  { label: "Liens vers les réseaux sociaux", values: { starter: "yes", business: "yes", premium: "yes" } },
  { label: "Formulaire de contact", values: { starter: "Simple", business: "yes", premium: "yes" } },
  { label: "Pages de services dédiées", values: { starter: "no", business: "yes", premium: "yes" } },
  { label: "Galerie de réalisations / photos", values: { starter: "no", business: "yes", premium: "Galerie avancée" } },
  { label: "Bouton WhatsApp", values: { starter: "no", business: "yes", premium: "yes" } },
  { label: "Google Maps", values: { starter: "no", business: "Si pertinent", premium: "Si pertinent" } },
  { label: "Référencement (SEO)", values: { starter: "Technique de base", business: "Base + titres, descriptions, SEO local", premium: "Plus poussé" } },
  { label: "Sections personnalisées", values: { starter: "no", business: "no", premium: "yes" } },
  { label: "Animations et interactions élégantes", values: { starter: "no", business: "no", premium: "yes" } },
  { label: "Optimisation des performances", values: { starter: "no", business: "no", premium: "yes" } },
  { label: "Fonctionnalités adaptées au métier", values: { starter: "no", business: "no", premium: "yes" } },
  { label: "Traitement prioritaire du projet", values: { starter: "no", business: "no", premium: "yes" } },
  { label: "Mise en ligne", values: { starter: "yes", business: "yes", premium: "yes" } },
];
