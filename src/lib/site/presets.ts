import type { SiteStyle, Theme } from "./schema";

/**
 * Directions artistiques par secteur. Servent :
 *  - de base au générateur structuré (sans IA),
 *  - d'inspiration / de contraintes pour l'IA (elle peut s'en écarter).
 */
export interface SectorPreset {
  key: string;
  label: string;
  schemaType: string;
  direction: string; // description artistique pour l'IA
  theme: Theme;
  heroVariant: string;
  servicesVariant: string;
  icon: string;
  keywords: string[];
  features: { title: string; description: string; icon: string }[];
  faq: { q: string; a: string }[];
  /** Couleurs de fond alternées des sections (hex). Si défini, les sites de ce secteur sont colorés automatiquement. */
  palette?: string[];
}

const T = (style: SiteStyle, colors: Theme["colors"], heading: string, body: string, extra: Partial<Theme> = {}): Theme => ({
  style, colors, fonts: { heading, body }, radius: "md", buttonStyle: "solid", headerStyle: "solid", density: "normal", animations: true, ...extra,
});

export const PRESETS: SectorPreset[] = [
  {
    key: "barber", label: "Barber", schemaType: "BarberShop", icon: "scissors",
    direction: "Ambiance masculine, sombre et contrastée, typographie condensée affirmée, touches dorées ou cuivrées, photos plein cadre des coupes. Ton direct et confiant.",
    theme: T("bold", { bg: "#0E0E0E", surface: "#181716", text: "#F4F1EA", muted: "#A39E93", primary: "#C8A165", onPrimary: "#0E0E0E", accent: "#C8A165", border: "#2B2925" }, "Oswald", "Inter", { radius: "none" }),
    heroVariant: "fullbleed", servicesVariant: "list", keywords: ["barbier", "coupe homme", "dégradé", "taille de barbe"],
    features: [
      { title: "Coupes précises", description: "Dégradés, contours et finitions au rasoir.", icon: "scissors" },
      { title: "Barbe sur mesure", description: "Taille, traçage et soin à la serviette chaude.", icon: "sparkles" },
      { title: "Sans perte de temps", description: "Prise de rendez-vous rapide, ponctualité.", icon: "clock" },
    ],
    faq: [{ q: "Faut-il prendre rendez-vous ?", a: "Le rendez-vous est conseillé pour éviter l'attente." }],
  },
  {
    key: "coiffure", label: "Coiffeur", schemaType: "HairSalon", icon: "brush",
    direction: "Salon lumineux et élégant, tons crème et terracotta ou rose poudré, typographie serif raffinée, beaucoup d'espace, photos de réalisations.",
    theme: T("editorial", { bg: "#FBF8F4", surface: "#F3EDE6", text: "#2A211C", muted: "#7A6D64", primary: "#B5654A", onPrimary: "#FFFFFF", accent: "#B5654A", border: "#E6DDD3" }, "Fraunces", "Inter", { radius: "lg" }),
    heroVariant: "editorial", servicesVariant: "list", keywords: ["coiffeur", "salon de coiffure", "coloration", "brushing"],
    features: [
      { title: "Diagnostic personnalisé", description: "Conseils adaptés à votre type de cheveux.", icon: "sparkles" },
      { title: "Couleurs maîtrisées", description: "Colorations, balayages et soins.", icon: "brush" },
      { title: "Un moment pour vous", description: "Accueil chaleureux, salon apaisant.", icon: "heart" },
    ],
    faq: [{ q: "Proposez-vous des soins ?", a: "Oui, des soins adaptés sont proposés lors de votre rendez-vous." }],
  },
  {
    key: "restaurant", label: "Restaurant", schemaType: "Restaurant", icon: "utensils",
    direction: "Gastronomique et chaleureux : tons profonds (vert bouteille, bordeaux, crème), serif expressive, mise en page éditoriale type carte de restaurant, grandes photos des plats.",
    theme: T("luxury", { bg: "#F7F3EC", surface: "#EFE8DC", text: "#1F2A24", muted: "#6B6A5E", primary: "#1F3D2F", onPrimary: "#F7F3EC", accent: "#A8763E", border: "#DDD3C2" }, "Cormorant Garamond", "Jost", { radius: "sm" }),
    heroVariant: "fullbleed", servicesVariant: "cards", keywords: ["restaurant", "cuisine maison", "réservation"],
    features: [
      { title: "Produits frais", description: "Une cuisine préparée à partir de produits sélectionnés.", icon: "leaf" },
      { title: "Fait maison", description: "Des plats cuisinés sur place.", icon: "utensils" },
      { title: "Réservation simple", description: "Réservez votre table en quelques secondes.", icon: "calendar" },
    ],
    faq: [{ q: "Faut-il réserver ?", a: "La réservation est recommandée, surtout le week-end." }],
  },
  {
    key: "snack", label: "Snack", schemaType: "FastFoodRestaurant", icon: "coffee",
    direction: "Énergique et appétissant : couleurs franches (jaune, rouge, noir), typographie ronde et grasse, cartes produits avec prix bien visibles, bouton commander/appeler partout.",
    theme: T("playful", { bg: "#FFF8E7", surface: "#FFFFFF", text: "#1C1917", muted: "#57534E", primary: "#E63E21", onPrimary: "#FFFFFF", accent: "#F5B700", border: "#1C1917" }, "Bricolage Grotesque", "DM Sans", { radius: "lg", buttonStyle: "pill" }),
    heroVariant: "split", servicesVariant: "images", keywords: ["snack", "à emporter", "livraison"],
    features: [
      { title: "Rapide", description: "Commandé, préparé, servi.", icon: "zap" },
      { title: "Sur place ou à emporter", description: "Comme vous préférez.", icon: "bag" },
      { title: "Généreux", description: "Des portions qui calent.", icon: "heart" },
    ],
    faq: [{ q: "Proposez-vous la livraison ?", a: "Renseignez-vous par téléphone sur les options disponibles." }],
  },
  {
    key: "fastfood", label: "Fast-food", schemaType: "FastFoodRestaurant", icon: "zap",
    direction: "Street-food moderne : fond sombre ou très coloré, typographie massive en capitales, gros visuels produits détourés, menus avec prix, appels à commander.",
    theme: T("bold", { bg: "#111111", surface: "#1B1B1B", text: "#FFFFFF", muted: "#B5B5B5", primary: "#FFC21A", onPrimary: "#111111", accent: "#FF4D2E", border: "#2C2C2C" }, "Anton", "Inter", { radius: "lg", buttonStyle: "pill" }),
    heroVariant: "centered", servicesVariant: "images", keywords: ["fast-food", "burger", "tacos", "livraison"],
    features: [
      { title: "Fait minute", description: "Préparé à la commande.", icon: "zap" },
      { title: "Menus complets", description: "Formules pour tous les appétits.", icon: "bag" },
      { title: "Ouvert tard", description: "Consultez nos horaires.", icon: "clock" },
    ],
    faq: [{ q: "Peut-on commander par téléphone ?", a: "Oui, appelez-nous pour passer commande." }],
  },
  {
    key: "chauffage", label: "Chauffagiste", schemaType: "HVACBusiness", icon: "flame",
    direction: "Technique, rassurant et réactif : bleu profond et orange chaleur, typographie sans-serif solide, mise en avant du dépannage, des certifications réelles, de la zone d'intervention et du devis gratuit.",
    theme: T("industrial", { bg: "#FFFFFF", surface: "#F3F5F8", text: "#0F1B2D", muted: "#556173", primary: "#0F3B6E", onPrimary: "#FFFFFF", accent: "#F26B1D", border: "#DDE3EA" }, "Archivo", "Inter", { radius: "sm" }),
    heroVariant: "split", servicesVariant: "icons", keywords: ["chauffagiste", "dépannage chaudière", "entretien chaudière", "pompe à chaleur"],
    features: [
      { title: "Intervention rapide", description: "Dépannage dans votre secteur.", icon: "zap" },
      { title: "Devis gratuit", description: "Un prix clair avant intervention.", icon: "shield" },
      { title: "Entretien annuel", description: "Pour la sécurité et la longévité de vos équipements.", icon: "thermometer" },
    ],
    faq: [{ q: "Intervenez-vous en urgence ?", a: "Contactez-nous par téléphone : nous vous indiquons nos disponibilités." }],
  },
  {
    key: "plomberie", label: "Plombier", schemaType: "Plumber", icon: "droplet",
    direction: "Clair, fiable et urgent quand il le faut : bleu franc, blanc, accents jaunes, gros bouton d'appel, zones d'intervention, services listés avec icônes.",
    theme: T("fresh", { bg: "#FFFFFF", surface: "#F2F7FC", text: "#0B1F33", muted: "#51657A", primary: "#1167D8", onPrimary: "#FFFFFF", accent: "#FFB000", border: "#DCE7F2" }, "Plus Jakarta Sans", "Inter", { radius: "lg" }),
    heroVariant: "split", servicesVariant: "icons", keywords: ["plombier", "fuite d'eau", "débouchage", "chauffe-eau"],
    features: [
      { title: "Réactif", description: "Fuites, débouchages, pannes de chauffe-eau.", icon: "zap" },
      { title: "Transparent", description: "Devis clair avant intervention.", icon: "shield" },
      { title: "Travail soigné", description: "Chantier propre et rangé.", icon: "check" },
    ],
    faq: [{ q: "Le déplacement est-il facturé ?", a: "Les conditions de déplacement vous sont précisées lors de l'appel." }],
  },
  {
    key: "garage", label: "Garage automobile", schemaType: "AutoRepair", icon: "car",
    direction: "Mécanique et sérieux : anthracite, rouge ou jaune signalétique, typographie condensée, liste des prestations avec prix indicatifs, prise de rendez-vous.",
    theme: T("industrial", { bg: "#F5F5F4", surface: "#FFFFFF", text: "#18181B", muted: "#52525B", primary: "#18181B", onPrimary: "#FFFFFF", accent: "#E11D2E", border: "#D6D3D1" }, "Barlow Condensed", "Barlow", { radius: "none" }),
    heroVariant: "fullbleed", servicesVariant: "numbered", keywords: ["garage", "entretien voiture", "vidange", "réparation automobile"],
    features: [
      { title: "Toutes marques", description: "Entretien et réparation.", icon: "wrench" },
      { title: "Devis avant travaux", description: "Aucune surprise.", icon: "shield" },
      { title: "Rendez-vous rapide", description: "Selon disponibilités de l'atelier.", icon: "calendar" },
    ],
    faq: [{ q: "Faut-il prendre rendez-vous ?", a: "Oui, appelez-nous pour planifier l'intervention." }],
  },
  {
    key: "nettoyage", label: "Entreprise de nettoyage", schemaType: "HousePainter", icon: "sparkles",
    direction: "Propre, frais et professionnel : blanc, vert menthe ou bleu ciel, beaucoup d'air, cartes de services arrondies, éléments de réassurance et demande de devis.",
    theme: T("fresh", { bg: "#FFFFFF", surface: "#F1FAF6", text: "#0F2A22", muted: "#4E6B61", primary: "#0E8F6A", onPrimary: "#FFFFFF", accent: "#3BC4A0", border: "#D7EEE5" }, "Manrope", "Manrope", { radius: "lg", buttonStyle: "pill" }),
    heroVariant: "centered", servicesVariant: "cards", keywords: ["entreprise de nettoyage", "nettoyage bureaux", "ménage", "fin de chantier"],
    features: [
      { title: "Équipes formées", description: "Méthodes et produits adaptés.", icon: "users" },
      { title: "Sur mesure", description: "Fréquence et prestations à la carte.", icon: "calendar" },
      { title: "Devis rapide", description: "Réponse sous 48 h.", icon: "shield" },
    ],
    faq: [{ q: "Intervenez-vous chez les particuliers ?", a: "Précisez votre besoin dans la demande de devis." }],
  },
  {
    key: "esthetique", label: "Esthétique", schemaType: "BeautySalon", icon: "sparkles",
    direction: "Doux, luxueux et apaisant : nude, rose poudré, sauge ou champagne, serif fine, beaucoup de respiration, cartes de soins avec durée et prix.",
    theme: T("luxury", { bg: "#FBF7F5", surface: "#F4ECE8", text: "#3A2E2B", muted: "#8A7A75", primary: "#8E6A5F", onPrimary: "#FFFFFF", accent: "#C9A48F", border: "#EADFD9" }, "Cormorant Garamond", "Montserrat", { radius: "full", buttonStyle: "pill", density: "airy" }),
    heroVariant: "split", servicesVariant: "list", keywords: ["institut de beauté", "soin du visage", "épilation", "massage"],
    features: [
      { title: "Soins personnalisés", description: "Un protocole adapté à votre peau.", icon: "sparkles" },
      { title: "Cadre apaisant", description: "Un moment de détente.", icon: "leaf" },
      { title: "Produits sélectionnés", description: "Des marques choisies avec soin.", icon: "heart" },
    ],
    faq: [{ q: "Combien de temps dure un soin ?", a: "La durée est indiquée pour chaque prestation." }],
  },
  {
    key: "onglerie", label: "Onglerie", schemaType: "NailSalon", icon: "brush",
    direction: "Tendance et féminin : couleurs vives ou pastel (lilas, rose, noir chic), typographie moderne, galerie de réalisations en avant, prise de RDV visible.",
    theme: T("minimal", { bg: "#FFFFFF", surface: "#F7F2FA", text: "#1E1726", muted: "#6E6378", primary: "#7B3FA0", onPrimary: "#FFFFFF", accent: "#E77FB3", border: "#ECE4F1" }, "Syne", "Inter", { radius: "lg", buttonStyle: "pill" }),
    heroVariant: "split", servicesVariant: "list", keywords: ["onglerie", "pose gel", "manucure", "nail art"],
    features: [
      { title: "Nail art", description: "Des créations uniques.", icon: "brush" },
      { title: "Hygiène irréprochable", description: "Matériel désinfecté.", icon: "shield" },
      { title: "Tenue longue durée", description: "Des produits de qualité.", icon: "sparkles" },
    ],
    faq: [{ q: "Combien de temps tient une pose ?", a: "La tenue dépend de la technique, demandez conseil." }],
  },
  {
    key: "decoration", label: "Décoration / Architecture d'intérieur", schemaType: "HomeAndConstructionBusiness", icon: "sparkles",
    direction: "Univers chaleureux, créatif et coloré pour un décorateur / architecte d'intérieur (y compris chambres et espaces d'enfants). Fond crème doux, grandes images aux coins arrondis, formes douces, police ronde et joyeuse. Multicolore : chaque grande section a sa propre couleur de fond (terracotta, vert olive, bleu cobalt, rose poudré) avec un texte toujours lisible et des cartes claires. Jaune moutarde en petites touches (icônes, détails). Ton bienveillant et rassurant pour les parents, qui fait rêver.",
    theme: T("fresh", { bg: "#F5EFE4", surface: "#FBF6EC", text: "#2E3A33", muted: "#6E7B6F", primary: "#C0532E", onPrimary: "#FBF6EC", accent: "#E0A020", border: "#E7DECF" }, "Nunito", "Nunito", { radius: "lg", buttonStyle: "pill" }),
    heroVariant: "split", servicesVariant: "cards", keywords: ["décoratrice d'intérieur", "architecte d'intérieur", "décoration chambre enfant", "aménagement intérieur"],
    palette: ["#D98BA0", "#5E6B4A", "#2B4CA8", "#C0532E"],
    features: [
      { title: "Sur mesure", description: "Chaque projet est pensé pour vous et votre enfant.", icon: "sparkles" },
      { title: "De l'idée à la pose", description: "Conception, décoration et réalisation complètes.", icon: "brush" },
      { title: "Des espaces qui grandissent", description: "Des aménagements durables et évolutifs.", icon: "heart" },
    ],
    faq: [
      { q: "Comment se passe un premier rendez-vous ?", a: "On échange sur vos envies, celles de votre enfant et les contraintes de la pièce, puis je vous propose une direction." },
      { q: "Intervenez-vous pour la pose ?", a: "Oui, de la conception jusqu'à la pose du dernier détail, selon la formule choisie." },
    ],
  },
  {
    key: "immobilier", label: "Immobilier", schemaType: "RealEstateAgent", icon: "key",
    direction: "Haut de gamme et rassurant : bleu nuit ou vert profond, blanc cassé, serif élégante, grandes photos d'intérieurs, chiffres clés réels, estimation gratuite.",
    theme: T("editorial", { bg: "#FAFAF8", surface: "#F0EFEA", text: "#14213D", muted: "#5F6675", primary: "#14213D", onPrimary: "#FFFFFF", accent: "#B08D57", border: "#E2E0D8" }, "Playfair Display", "Inter", { radius: "sm" }),
    heroVariant: "fullbleed", servicesVariant: "numbered", keywords: ["agence immobilière", "estimation", "vente maison", "location"],
    features: [
      { title: "Estimation offerte", description: "Un avis de valeur argumenté.", icon: "home" },
      { title: "Accompagnement complet", description: "De la mise en vente à la signature.", icon: "key" },
      { title: "Connaissance locale", description: "Votre secteur, notre terrain.", icon: "pin" },
    ],
    faq: [{ q: "L'estimation est-elle payante ?", a: "Contactez-nous pour connaître les conditions." }],
  },
  {
    key: "fitness", label: "Salle de sport", schemaType: "ExerciseGym", icon: "dumbbell",
    direction: "Puissant et motivant : noir, vert ou orange néon, typographie extra-grasse en capitales, photos d'entraînement dynamiques, abonnements clairs, essai gratuit si proposé.",
    theme: T("bold", { bg: "#0B0B0C", surface: "#151517", text: "#F5F5F5", muted: "#9CA3AF", primary: "#B6FF3B", onPrimary: "#0B0B0C", accent: "#B6FF3B", border: "#27272A" }, "Archivo Black", "Inter", { radius: "sm" }),
    heroVariant: "fullbleed", servicesVariant: "cards", keywords: ["salle de sport", "musculation", "coaching", "fitness"],
    features: [
      { title: "Équipements", description: "Musculation, cardio, espace fonctionnel.", icon: "dumbbell" },
      { title: "Coaching", description: "Un accompagnement selon vos objectifs.", icon: "users" },
      { title: "Horaires larges", description: "Entraînez-vous à votre rythme.", icon: "clock" },
    ],
    faq: [{ q: "Y a-t-il une séance d'essai ?", a: "Renseignez-vous à l'accueil." }],
  },
  {
    key: "boutique", label: "Boutique", schemaType: "Store", icon: "bag",
    direction: "Lifestyle et désirable : palette sobre avec une couleur signature, typographie moderne, mise en avant produits et univers de marque, infos magasin.",
    theme: T("minimal", { bg: "#FFFFFF", surface: "#F6F4F1", text: "#161514", muted: "#6D6A66", primary: "#161514", onPrimary: "#FFFFFF", accent: "#C4552B", border: "#E8E4DF" }, "Space Grotesk", "Inter", { radius: "none" }),
    heroVariant: "editorial", servicesVariant: "images", keywords: ["boutique", "magasin", "commerce local"],
    features: [
      { title: "Sélection pointue", description: "Des produits choisis avec soin.", icon: "bag" },
      { title: "Conseil en boutique", description: "Une équipe à votre écoute.", icon: "users" },
      { title: "Commerce local", description: "Au cœur de votre ville.", icon: "pin" },
    ],
    faq: [{ q: "Peut-on réserver un article ?", a: "Contactez la boutique par téléphone." }],
  },
  {
    key: "artisan", label: "Artisan", schemaType: "HomeAndConstructionBusiness", icon: "hammer",
    direction: "Authentique et solide : tons terre (ocre, bois, vert olive), serif ou slab robuste, réalisations en photo, savoir-faire, zone d'intervention et devis.",
    theme: T("warm", { bg: "#FAF7F2", surface: "#F1EADF", text: "#2B2620", muted: "#6F665A", primary: "#7A5C2E", onPrimary: "#FFFFFF", accent: "#4E6B3A", border: "#E3D9CA" }, "Libre Baskerville", "Source Sans 3", { radius: "md" }),
    heroVariant: "split", servicesVariant: "numbered", keywords: ["artisan", "rénovation", "travaux", "devis gratuit"],
    features: [
      { title: "Savoir-faire", description: "Un travail réalisé dans les règles de l'art.", icon: "hammer" },
      { title: "Devis détaillé", description: "Un prix clair avant les travaux.", icon: "shield" },
      { title: "Proximité", description: "Intervention dans votre secteur.", icon: "pin" },
    ],
    faq: [{ q: "Le devis est-il gratuit ?", a: "Contactez-nous pour en discuter." }],
  },
  {
    key: "independant", label: "Indépendant", schemaType: "ProfessionalService", icon: "users",
    direction: "Personnel et crédible : photo de la personne, couleur signature, typographie moderne, parcours, prestations et prise de contact simple.",
    theme: T("minimal", { bg: "#FCFCFB", surface: "#F3F2EF", text: "#1A1A19", muted: "#6B6A66", primary: "#2F4BDB", onPrimary: "#FFFFFF", accent: "#2F4BDB", border: "#E5E3DE" }, "Instrument Serif", "Inter", { radius: "md" }),
    heroVariant: "minimal", servicesVariant: "list", keywords: ["indépendant", "freelance", "consultant"],
    features: [
      { title: "Interlocuteur unique", description: "Un suivi direct et personnalisé.", icon: "users" },
      { title: "Réactivité", description: "Une réponse rapide à vos demandes.", icon: "zap" },
      { title: "Expertise", description: "Une approche adaptée à votre besoin.", icon: "award" },
    ],
    faq: [{ q: "Comment se passe un premier échange ?", a: "Contactez-moi : nous faisons le point sur votre besoin." }],
  },
  {
    key: "pme", label: "PME", schemaType: "Organization", icon: "award",
    direction: "Corporate moderne : bleu ou vert profond, gris clairs, typographie sans-serif nette, sections structurées (expertise, chiffres réels, références, contact).",
    theme: T("fresh", { bg: "#FFFFFF", surface: "#F4F6F8", text: "#101828", muted: "#566173", primary: "#174EA6", onPrimary: "#FFFFFF", accent: "#12B5A6", border: "#E3E8EF" }, "Sora", "Inter", { radius: "md" }),
    heroVariant: "split", servicesVariant: "cards", keywords: ["entreprise", "services aux entreprises"],
    features: [
      { title: "Expertise", description: "Des équipes spécialisées.", icon: "award" },
      { title: "Accompagnement", description: "Un interlocuteur dédié.", icon: "users" },
      { title: "Engagement", description: "Des délais tenus.", icon: "clock" },
    ],
    faq: [{ q: "Comment obtenir un devis ?", a: "Utilisez le formulaire de contact ou appelez-nous." }],
  },
];

export const GENERIC_PRESET: SectorPreset = {
  key: "autre", label: "Autre", schemaType: "LocalBusiness", icon: "star",
  direction: "Direction à définir selon le métier : moderne, lisible, une couleur signature cohérente avec l'activité.",
  theme: T("minimal", { bg: "#FFFFFF", surface: "#F5F5F4", text: "#1C1917", muted: "#6B6560", primary: "#1F5F4A", onPrimary: "#FFFFFF", accent: "#D97B29", border: "#E7E5E4" }, "DM Sans", "Inter"),
  heroVariant: "split", servicesVariant: "cards", keywords: [],
  features: [
    { title: "Qualité", description: "Un travail soigné.", icon: "award" },
    { title: "Proximité", description: "Une relation directe.", icon: "pin" },
    { title: "Réactivité", description: "Nous vous répondons rapidement.", icon: "zap" },
  ],
  faq: [],
};

/** Retrouve un preset depuis une clé ou un libellé libre (métier personnalisé). */
export function findPreset(sector: string): SectorPreset {
  const s = sector.toLowerCase();
  const direct = PRESETS.find((p) => p.key === s || p.label.toLowerCase() === s);
  if (direct) return direct;
  const guesses: [RegExp, string][] = [
    [/barb/, "barber"], [/coiff|capill/, "coiffure"], [/resto|restaur|brasserie|bistro|pizz|traiteur|crêp|creper/, "restaurant"],
    [/snack|kebab|sandwich|boulang|pâtiss|patiss|café|coffee/, "snack"], [/burger|tacos|fast|street/, "fastfood"],
    [/décor|decor|intérieur|interieur|aménag|amenag|home.?stag|architecte|chambre enfant|déco enfant/, "decoration"],
    [/chauff|chaudi|clim|pompe à chaleur|\bpac\b|climatis|géotherm|geotherm/, "chauffage"], [/plomb|sanitaire/, "plomberie"], [/garage|méca|meca|auto|carross|pneu/, "garage"],
    [/nettoy|ménage|menage|propret/, "nettoyage"], [/esth|beaut|spa|massage|institut/, "esthetique"], [/ongl|nail|manucur/, "onglerie"],
    [/immo|agence immo/, "immobilier"], [/sport|fitness|gym|muscu|coach|crossfit|yoga|pilates/, "fitness"],
    [/boutique|magasin|shop|prêt-à|fleur/, "boutique"], [/artisan|menuis|maçon|macon|électric|electric|peint|carrel|couvr|toiture|charpent|zinguer|façad|facad|plâtr|platr|plafonn|enduit|terrass|isolation|rénov|renov|gros.?œuvre|gros.?oeuvre|btp|bâtiment|batiment|ébén|ebén|paysag|serrur|vitrier|véranda|veranda|ravalement|étanch|etanch|cuisiniste|parquet|placo/, "artisan"],
    [/freelance|indépendant|independant|consult|photograph|avocat|thérap|therap/, "independant"], [/pme|société|entreprise|industr|b2b/, "pme"],
  ];
  for (const [re, key] of guesses) if (re.test(s)) return PRESETS.find((p) => p.key === key)!;
  return { ...GENERIC_PRESET, label: sector || "Autre" };
}

export const FONT_CHOICES = [
  "Inter", "DM Sans", "Manrope", "Plus Jakarta Sans", "Sora", "Space Grotesk", "Syne", "Jost", "Montserrat", "Barlow", "Barlow Condensed",
  "Oswald", "Anton", "Archivo", "Archivo Black", "Bricolage Grotesque", "Source Sans 3", "Playfair Display", "Cormorant Garamond",
  "DM Serif Display", "Fraunces", "Libre Baskerville", "Lora", "EB Garamond", "Instrument Serif", "Bodoni Moda", "Merriweather",
];
