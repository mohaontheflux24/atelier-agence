import { parseHoursText, parseServicesText, type Brief } from "../brief";
import { findPreset } from "../site/presets";

export type QuestionType = "text" | "textarea" | "email" | "tel" | "url" | "select" | "multi" | "logo" | "photos" | "color";

export interface IntakeQuestion {
  id: string;
  group: string;
  label: string;
  type: QuestionType;
  help?: string;
  placeholder?: string;
  required?: boolean;
  options?: string[];
  /** Champ du brief alimenté à l'import */
  mapTo?: keyof Brief | "services_text" | "hours_text" | "socials.instagram" | "socials.facebook" | "socials.tiktok" | "socials.google" | "extra";
}

const COMMON_START: IntakeQuestion[] = [
  { id: "businessName", group: "Votre entreprise", label: "Nom de l'entreprise", type: "text", required: true, mapTo: "businessName" },
  { id: "contactName", group: "Votre entreprise", label: "Votre nom et prénom", type: "text", required: true, mapTo: "extra" },
  { id: "phone", group: "Votre entreprise", label: "Téléphone affiché sur le site", type: "tel", required: true, mapTo: "phone" },
  { id: "whatsapp", group: "Votre entreprise", label: "Numéro WhatsApp (si différent)", type: "tel", mapTo: "whatsapp" },
  { id: "email", group: "Votre entreprise", label: "Email de contact", type: "email", required: true, mapTo: "email" },
  { id: "address", group: "Votre entreprise", label: "Adresse (si vous recevez des clients)", type: "text", mapTo: "address" },
  { id: "postalCode", group: "Votre entreprise", label: "Code postal", type: "text", mapTo: "postalCode" },
  { id: "city", group: "Votre entreprise", label: "Ville", type: "text", required: true, mapTo: "city" },
  { id: "description", group: "Votre activité", label: "Présentez votre activité en quelques phrases", type: "textarea", required: true, help: "Ce que vous faites, depuis quand, ce qui vous rend différent.", mapTo: "description" },
  { id: "targetAudience", group: "Votre activité", label: "Qui sont vos clients ?", type: "textarea", placeholder: "Ex : familles du quartier, entreprises, jeunes actifs…", mapTo: "targetAudience" },
  { id: "strengths", group: "Votre activité", label: "Vos points forts (un par ligne)", type: "textarea", placeholder: "Ex : Sans rendez-vous le samedi\nProduits bio", mapTo: "strengths" },
];

const COMMON_END: IntakeQuestion[] = [
  { id: "logo", group: "Visuels", label: "Votre logo", type: "logo", help: "PNG, JPG, SVG ou WebP — 12 Mo max." },
  { id: "photos", group: "Visuels", label: "Vos photos (lieu, équipe, réalisations, produits)", type: "photos", help: "Jusqu'à 20 photos. Des photos réelles donnent un site plus crédible." },
  { id: "instagram", group: "Présence en ligne", label: "Instagram (lien)", type: "url", mapTo: "socials.instagram" },
  { id: "facebook", group: "Présence en ligne", label: "Facebook (lien)", type: "url", mapTo: "socials.facebook" },
  { id: "tiktok", group: "Présence en ligne", label: "TikTok (lien)", type: "url", mapTo: "socials.tiktok" },
  { id: "google", group: "Présence en ligne", label: "Fiche Google (lien)", type: "url", mapTo: "socials.google" },
  { id: "website", group: "Présence en ligne", label: "Site actuel (s'il existe)", type: "url", mapTo: "extra" },
  { id: "style", group: "Vos goûts", label: "Style souhaité", type: "multi", options: ["Moderne", "Élégant / haut de gamme", "Chaleureux", "Minimaliste", "Coloré / dynamique", "Sobre / professionnel", "Authentique / artisanal"], mapTo: "style" },
  { id: "colors", group: "Vos goûts", label: "Couleurs préférées (ou à éviter)", type: "text", placeholder: "Ex : noir et doré, pas de rose", mapTo: "colors" },
  { id: "inspirations", group: "Vos goûts", label: "Sites que vous aimez (liens) et pourquoi", type: "textarea", mapTo: "inspirations" },
  { id: "features", group: "Fonctionnalités", label: "Fonctionnalités souhaitées", type: "multi", options: ["Bouton d'appel", "Bouton WhatsApp", "Formulaire de contact", "Demande de devis", "Réservation / rendez-vous", "Galerie photos", "Google Maps", "Avis clients", "Tarifs", "FAQ", "Multilingue"], mapTo: "features" },
  { id: "extra", group: "Pour finir", label: "Autres informations utiles", type: "textarea", mapTo: "extra" },
];

const HOURS: IntakeQuestion = { id: "hours", group: "Infos pratiques", label: "Horaires d'ouverture (un jour par ligne)", type: "textarea", placeholder: "Lundi : fermé\nMardi : 9h – 19h\n…", mapTo: "hours_text" };
const SERVICES = (label: string, ph: string): IntakeQuestion => ({ id: "services", group: "Vos prestations", label, type: "textarea", required: true, help: "Une prestation par ligne : nom | description | prix (description et prix facultatifs).", placeholder: ph, mapTo: "services_text" });
const ZONE: IntakeQuestion = { id: "zone", group: "Infos pratiques", label: "Zone d'intervention (villes, rayon)", type: "textarea", placeholder: "Ex : Lyon, Villeurbanne, Bron — 30 km autour de Lyon", mapTo: "zone" };

const SECTOR_QUESTIONS: Record<string, IntakeQuestion[]> = {
  restaurant: [
    { id: "menu", group: "Votre carte", label: "Votre menu", type: "textarea", required: true, help: "Une catégorie par ligne commençant par #, puis un plat par ligne : nom | description | prix.", placeholder: "# Entrées\nBurrata | tomates anciennes, basilic | 12 €\n# Plats\n…", mapTo: "menuText" },
    { id: "allergens", group: "Votre carte", label: "Allergènes / régimes (végétarien, halal, sans gluten…)", type: "textarea", mapTo: "extra" },
    { id: "service", group: "Votre carte", label: "Services proposés", type: "multi", options: ["Sur place", "À emporter", "Livraison", "Réservation de table", "Privatisation", "Traiteur"], mapTo: "features" },
    { id: "bookingUrl", group: "Votre carte", label: "Lien de réservation existant (TheFork, Zenchef…)", type: "url", mapTo: "bookingUrl" },
    HOURS,
  ],
  barber: [
    SERVICES("Vos prestations et tarifs", "Coupe homme | shampooing inclus | 20 €\nCoupe + barbe | | 30 €"),
    { id: "team", group: "Votre équipe", label: "Barbiers (prénoms et spécialités)", type: "textarea", mapTo: "team" },
    { id: "booking", group: "Rendez-vous", label: "Comment prendre rendez-vous ?", type: "select", options: ["Sans rendez-vous", "Par téléphone", "En ligne (Planity, etc.)", "Les deux"], mapTo: "extra" },
    { id: "bookingUrl", group: "Rendez-vous", label: "Lien de réservation en ligne", type: "url", mapTo: "bookingUrl" },
    HOURS,
  ],
  artisan: [
    SERVICES("Vos prestations", "Rénovation de salle de bain | de la dépose à la pose\nPose de carrelage"),
    ZONE,
    { id: "realisations", group: "Vos réalisations", label: "Décrivez quelques chantiers récents", type: "textarea", help: "Les photos se déposent plus bas.", mapTo: "extra" },
    { id: "quote", group: "Devis", label: "Le devis est-il gratuit ?", type: "select", options: ["Oui", "Non", "Selon le chantier"], mapTo: "extra" },
    { id: "certifs", group: "Devis", label: "Certifications / assurances (RGE, décennale…)", type: "textarea", help: "Uniquement celles que vous détenez réellement.", mapTo: "extra" },
  ],
};
SECTOR_QUESTIONS.snack = SECTOR_QUESTIONS.restaurant;
SECTOR_QUESTIONS.fastfood = SECTOR_QUESTIONS.restaurant;
SECTOR_QUESTIONS.coiffure = SECTOR_QUESTIONS.barber;
SECTOR_QUESTIONS.esthetique = [SERVICES("Vos soins et tarifs (durée si possible)", "Soin visage éclat | 60 min | 65 €"), { id: "bookingUrl", group: "Rendez-vous", label: "Lien de réservation en ligne", type: "url", mapTo: "bookingUrl" }, HOURS];
SECTOR_QUESTIONS.onglerie = SECTOR_QUESTIONS.esthetique;
SECTOR_QUESTIONS.chauffage = [...SECTOR_QUESTIONS.artisan, { id: "urgence", group: "Interventions", label: "Proposez-vous du dépannage en urgence ? Conditions ?", type: "textarea", mapTo: "extra" }, { id: "marques", group: "Interventions", label: "Marques / équipements pris en charge", type: "textarea", mapTo: "extra" }];
SECTOR_QUESTIONS.plomberie = SECTOR_QUESTIONS.chauffage;
SECTOR_QUESTIONS.nettoyage = [SERVICES("Vos prestations de nettoyage", "Nettoyage de bureaux | régulier ou ponctuel\nFin de chantier"), ZONE, { id: "clients", group: "Clientèle", label: "Particuliers, professionnels, ou les deux ?", type: "select", options: ["Particuliers", "Professionnels", "Les deux"], mapTo: "targetAudience" }];
SECTOR_QUESTIONS.garage = [SERVICES("Vos prestations et prix indicatifs", "Vidange | à partir de | 69 €\nPneus"), { id: "marques", group: "Atelier", label: "Marques / types de véhicules", type: "text", mapTo: "extra" }, HOURS];
SECTOR_QUESTIONS.immobilier = [SERVICES("Vos services", "Estimation\nVente\nGestion locative"), ZONE, { id: "chiffres", group: "Agence", label: "Chiffres réels à afficher (biens vendus, années…)", type: "textarea", help: "Uniquement des chiffres vérifiables.", mapTo: "extra" }];
SECTOR_QUESTIONS.fitness = [SERVICES("Abonnements et cours", "Abonnement mensuel | accès illimité | 29 €/mois"), { id: "planning", group: "Planning", label: "Planning des cours", type: "textarea", mapTo: "extra" }, HOURS];
SECTOR_QUESTIONS.boutique = [SERVICES("Vos gammes de produits", "Prêt-à-porter femme\nAccessoires"), HOURS, { id: "ecommerce", group: "Vente", label: "Souhaitez-vous vendre en ligne ?", type: "select", options: ["Non, vitrine uniquement", "Oui, plus tard", "Oui, dès maintenant"], mapTo: "extra" }];

export function buildQuestions(sector: string): { sectorKey: string; title: string; questions: IntakeQuestion[] } {
  const preset = findPreset(sector);
  const specific = SECTOR_QUESTIONS[preset.key] ?? [SERVICES("Vos prestations / produits", "Prestation | description | prix"), ZONE, HOURS];
  const seen = new Set<string>();
  const questions = [...COMMON_START, ...specific, ...COMMON_END].filter((q) => (seen.has(q.id) ? false : (seen.add(q.id), true)));
  return { sectorKey: preset.key, title: `Création de votre site — ${preset.label}`, questions };
}

export type IntakeAnswers = Record<string, string | string[]>;

/** Fusionne les réponses du formulaire dans le brief (sans écraser par du vide). */
export function mergeAnswersIntoBrief(brief: Brief, questions: IntakeQuestion[], answers: IntakeAnswers): Brief {
  const b: Brief = structuredClone(brief);
  const extras: string[] = [];
  for (const q of questions) {
    const raw = answers[q.id];
    if (raw === undefined || raw === "" || (Array.isArray(raw) && !raw.length)) continue;
    const val = Array.isArray(raw) ? raw.join(", ") : raw.trim();
    switch (q.mapTo) {
      case undefined: break;
      case "services_text": b.services = parseServicesText(val); break;
      case "hours_text": b.hours = parseHoursText(val); break;
      case "features": b.features = Array.from(new Set([...b.features, ...(Array.isArray(raw) ? raw : [raw])])); break;
      case "extra": extras.push(`${q.label} : ${val}`); break;
      case "socials.instagram": case "socials.facebook": case "socials.tiktok": case "socials.google":
        b.socials = { ...b.socials, [q.mapTo.split(".")[1]]: val }; break;
      case "photoAssetIds": break;
      default: {
        const k = q.mapTo as keyof Brief;
        if (typeof b[k] === "string") (b as Record<string, unknown>)[k] = val;
      }
    }
  }
  if (extras.length) b.extra = [b.extra, "— Formulaire client —", ...extras].filter(Boolean).join("\n");
  return b;
}
