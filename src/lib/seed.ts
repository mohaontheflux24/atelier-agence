/* Données initiales — idempotent : ne remplace jamais ce qui existe déjà.
   Exécuté automatiquement au démarrage du serveur (src/instrumentation.ts) et par `npm run db:seed`. */
import type { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";
import { DEFAULT_REVISION_RULES } from "./constants";
import { generateLocalSite } from "./site/generate-local";
import { PRESETS } from "./site/presets";
import { BriefSchema } from "./brief";

const e = (v: number) => Math.round(v * 100);

export async function seedDatabase(db: PrismaClient) {
  // Paramètres
  await db.settings.upsert({
    where: { id: "default" },
    update: {},
    create: {
      id: "default",
      revisionRules: DEFAULT_REVISION_RULES,
      quoteConditions:
        "Acompte de 30 % à la signature, solde à la mise en ligne. Délai de réalisation indicatif à compter de la réception de l'ensemble des contenus (textes, photos, logo). Les modifications gratuites s'entendent après la présentation du site ; au-delà, chaque modification est facturée au tarif en vigueur. Les nouvelles pages, fonctionnalités ou refontes font l'objet d'un devis complémentaire. Les services tiers (nom de domaine, hébergement, abonnements externes) sont refacturés s'ils ne sont pas inclus. Aucun classement Google ni nombre d'avis n'est garanti.",
    },
  });

  // Admin
  await ensureAdmin(db);

  // Packs
  const packs = [
    {
      slug: "starter", name: "Starter", price: e(199), sortOrder: 1, maxPages: 1, pagesLabel: "1 page · jusqu'à 3 sections principales", revisionsIncluded: 1, deliveryDays: 10,
      tagline: "La solution la plus accessible",
      audience: "Petits commerces et indépendants qui veulent simplement une présence professionnelle en ligne.",
      features: ["Site vitrine simple", "Jusqu'à 3 sections principales", "Design propre et professionnel", "Adapté mobile et tablette", "Présentation de l'activité et des services", "Coordonnées et bouton d'appel", "Liens vers vos réseaux sociaux", "Formulaire de contact simple", "SEO technique de base", "Mise en ligne", "1 modification gratuite après présentation"],
      excluded: ["Pages supplémentaires", "Galerie de réalisations", "Bouton WhatsApp", "Google Maps", "Optimisation SEO des titres et descriptions", "Structure adaptée au référencement local"],
    },
    {
      slug: "business", name: "Business", price: e(299), sortOrder: 2, maxPages: 5, pagesLabel: "Jusqu'à 5 pages", revisionsIncluded: 3, deliveryDays: 14, highlighted: true, badge: "Le plus populaire",
      tagline: "Le meilleur rapport qualité-prix",
      audience: "Commerces, artisans et entreprises qui veulent un vrai site personnalisé, pensé pour attirer des clients localement.",
      features: ["Site professionnel personnalisé", "Jusqu'à 5 pages", "Design plus travaillé", "Structure adaptée à votre métier", "Page d'accueil professionnelle", "Présentation de l'entreprise", "Pages de services", "Galerie de réalisations ou photos", "Page contact avec formulaire", "Boutons d'appel et WhatsApp", "Liens vers vos réseaux sociaux", "Google Maps si pertinent", "Responsive mobile, tablette, ordinateur", "SEO de base", "Optimisation des titres et descriptions", "Structure adaptée au référencement local", "Mise en ligne", "3 modifications gratuites après présentation"],
      excluded: ["Animations avancées", "Sections sur mesure", "Galerie avancée", "SEO approfondi"],
    },
    {
      slug: "premium", name: "Premium", price: e(499), sortOrder: 3, maxPages: 8, pagesLabel: "Jusqu'à 8 pages", revisionsIncluded: 5, deliveryDays: 21,
      tagline: "Un site plus complet et plus personnalisé",
      audience: "Entreprises qui veulent une expérience haut de gamme, un design sur mesure et davantage de fonctionnalités.",
      features: ["Site web premium", "Jusqu'à 8 pages", "Design haut de gamme personnalisé", "Structure avancée adaptée au secteur", "Toutes les fonctionnalités Business", "Sections personnalisées", "Animations et interactions élégantes", "Galerie avancée", "SEO plus poussé", "Optimisation des performances", "Structure des pages optimisée", "Fonctionnalités adaptées au métier", "Traitement prioritaire du projet", "5 modifications gratuites après présentation"],
      excluded: ["Fonctionnalités nécessitant un service externe, une API ou un abonnement (facturées en supplément)", "E-commerce et paiement en ligne (sur mesure)"],
    },
    {
      slug: "sur-mesure", name: "Sur mesure", price: 0, sortOrder: 4, maxPages: 20, pagesLabel: "Selon le projet", revisionsIncluded: 5, deliveryDays: 30, isCustom: true,
      tagline: "Prix établi selon votre projet",
      audience: "Besoins spécifiques : e-commerce, paiement, réservation avancée, catalogue, multilingue, fonctionnalités métier.",
      features: ["Site complexe", "E-commerce et paiement en ligne", "Réservation avancée", "Catalogue", "Fonctionnalités métier", "Plusieurs langues", "Système de gestion", "Développement personnalisé"],
      excluded: [],
    },
  ];
  for (const p of packs) {
    await db.pack.upsert({ where: { slug: p.slug }, update: {}, create: { ...p, highlighted: !!p.highlighted, isCustom: !!p.isCustom, badge: p.badge ?? "" } });
  }

  // Options
  type O = [slug: string, name: string, cat: string, price: number, billing?: string, extra?: Partial<{ description: string; unit: string; includes: string[]; featured: boolean; requiresExternal: boolean; durationMonths: number }>];
  const options: O[] = [
    ["pack-visibilite-google-nfc", "Pack visibilité Google + NFC", "VISIBILITY", 100, "ONE_TIME", {
      featured: true,
      description: "Votre fiche Google configurée ou optimisée, et une plaquette NFC pour récolter facilement des avis : vos clients approchent leur téléphone et arrivent directement sur la page d'avis.",
      includes: ["Configuration ou optimisation de Google Business Profile (avec vos accès)", "Vérification des informations de l'entreprise", "Nom de l'établissement, description professionnelle", "Catégories appropriées", "Coordonnées, horaires, adresse ou zone d'intervention", "Liens vers le site", "Conseils de référencement local", "Configuration d'une plaquette NFC vers votre page d'avis Google", "Personnalisation de la plaquette selon les possibilités", "Test de fonctionnement", "Instructions d'utilisation"],
    }],
    ["modification-supplementaire", "Modification supplémentaire", "DESIGN", 30, "ONE_TIME", { description: "Une modification simple au-delà du quota inclus.", unit: "modification" }],
    ["changement-couleurs", "Changement de couleurs", "DESIGN", 30, "ONE_TIME", { description: "Nouvelle palette appliquée à l'ensemble du site." }],
    ["changement-typographie", "Changement de typographie", "DESIGN", 30],
    ["refonte-visuelle", "Refonte visuelle", "DESIGN", 150, "ONE_TIME", { description: "Nouvelle direction artistique complète sur le contenu existant." }],
    ["modification-avancee", "Modification avancée", "DESIGN", 60, "ONE_TIME", { description: "Réorganisation de page, nouvelle mise en page de section." }],
    ["ajout-section", "Ajout de section", "DESIGN", 40, "ONE_TIME", { unit: "section" }],
    ["ajout-page", "Ajout d'une page", "DESIGN", 40, "ONE_TIME", { unit: "page", description: "Page supplémentaire au-delà du pack." }],
    ["galerie-supplementaire", "Galerie supplémentaire", "DESIGN", 50],
    ["creation-banniere", "Création d'une bannière", "DESIGN", 40],
    ["ajout-photos", "Ajout de photos", "DESIGN", 5, "ONE_TIME", { unit: "photo" }],
    ["creation-logo", "Création d'un logo", "DESIGN", 120, "ONE_TIME", { description: "Logo simple avec 2 propositions et déclinaisons." }],
    ["reservation", "Réservation / prise de rendez-vous", "FEATURE", 120, "ONE_TIME", { description: "Formulaire de demande de rendez-vous, ou intégration d'un outil de réservation externe (abonnement à la charge du client)." }],
    ["formulaire-avance", "Formulaire avancé", "FEATURE", 60],
    ["demande-devis", "Formulaire de demande de devis", "FEATURE", 60],
    ["menu-interactif", "Menu interactif", "FEATURE", 80, "ONE_TIME", { description: "Carte par catégories, navigation rapide, allergènes." }],
    ["catalogue-produits", "Catalogue de produits", "FEATURE", 150, "ONE_TIME", { description: "Présentation de produits sans paiement en ligne." }],
    ["bouton-whatsapp", "Bouton WhatsApp", "FEATURE", 15],
    ["multilingue", "Version multilingue", "FEATURE", 150, "ONE_TIME", { unit: "langue", description: "Traduction et version du site dans une langue supplémentaire." }],
    ["animations", "Animations", "FEATURE", 60],
    ["integration-reseaux", "Intégration réseaux sociaux", "FEATURE", 30],
    ["fonctionnalite-personnalisee", "Fonctionnalité personnalisée", "FEATURE", 0, "ONE_TIME", { requiresExternal: true, description: "Sur devis : développement spécifique, API ou service externe." }],
    ["seo-avance", "SEO avancé", "SERVICE", 80, "ONE_TIME", { description: "Recherche de mots-clés, optimisation de chaque page, contenus de services, maillage. Aucun classement garanti." }],
    ["google-business-profile", "Google Business Profile", "SERVICE", 60, "ONE_TIME", { description: "Configuration ou optimisation de la fiche (nécessite vos accès)." }],
    ["optimisation-google-maps", "Optimisation Google Maps", "SERVICE", 40],
    ["redaction-contenu", "Rédaction de contenu", "SERVICE", 50, "ONE_TIME", { unit: "page" }],
    ["recherche-images", "Recherche / génération d'images", "SERVICE", 30],
    ["nom-de-domaine", "Nom de domaine", "SERVICE", 15, "YEARLY", { description: "Réservation et renouvellement du domaine (.fr, .com)." }],
    ["hebergement", "Hébergement", "SERVICE", 9, "MONTHLY"],
    ["maintenance", "Maintenance", "SERVICE", 29, "MONTHLY", { description: "Sauvegardes, surveillance, mises à jour, petites corrections." }],
    ["mises-a-jour", "Mises à jour de contenu", "SERVICE", 19, "MONTHLY"],
    ["support", "Support prioritaire", "SERVICE", 15, "MONTHLY"],
    ["gestion-mensuelle", "Gestion mensuelle", "SERVICE", 59, "MONTHLY", { description: "Modifications mensuelles incluses et suivi." }],
  ];
  let order = 0;
  for (const [slug, name, category, price, billing = "ONE_TIME", extra = {}] of options) {
    await db.option.upsert({
      where: { slug },
      update: {},
      create: { slug, name, category, price: e(price), billing, sortOrder: order++, description: extra.description ?? "", unit: extra.unit ?? "", includes: extra.includes ?? [], featured: !!extra.featured, requiresExternal: !!extra.requiresExternal, durationMonths: extra.durationMonths ?? null },
    });
  }

  // Produits NFC
  if (!(await db.nfcProduct.count())) {
    await db.nfcProduct.createMany({
      data: [
        { name: "Plaque NFC avis Google", type: "PLATE", price: e(35), unitCost: e(9), description: "Plaque de comptoir avec QR code de secours.", sortOrder: 1 },
        { name: "Carte NFC", type: "CARD", price: e(20), unitCost: e(4), sortOrder: 2 },
        { name: "Sticker NFC", type: "STICKER", price: e(12), unitCost: e(2), sortOrder: 3 },
        { name: "Plaque NFC personnalisée (logo)", type: "PLATE", price: e(49), unitCost: e(14), sortOrder: 4 },
        { name: "Pack 3 plaques", type: "PACK", price: e(89), unitCost: e(26), quantity: 3, sortOrder: 5 },
      ],
    });
  }

  // Abonnements
  if (!(await db.subscriptionPlan.count())) {
    await db.subscriptionPlan.createMany({
      data: [
        { name: "Hébergement", price: e(9), interval: "MONTHLY", content: ["Hébergement du site", "Certificat SSL", "Sauvegardes"], sortOrder: 1 },
        { name: "Maintenance", price: e(29), interval: "MONTHLY", content: ["Hébergement", "Sauvegardes", "Surveillance", "Mises à jour", "1 petite modification / mois"], sortOrder: 2 },
        { name: "Gestion complète", price: e(59), interval: "MONTHLY", content: ["Maintenance", "Modifications mensuelles", "Support prioritaire", "Suivi SEO mensuel"], sortOrder: 3 },
        { name: "SEO mensuel", price: e(79), interval: "MONTHLY", content: ["Suivi des positions", "Optimisations mensuelles", "Rapport mensuel", "Aucun classement garanti"], sortOrder: 4 },
      ],
    });
  }

  // Templates intégrés : un design par secteur, généré à partir d'un brief de démonstration
  if (!(await db.template.count({ where: { builtIn: true } }))) {
    const demo: Record<string, { name: string; services: string[] }> = {
      barber: { name: "Black Fade Barber", services: ["Coupe homme | Shampooing et coiffage | 22 €", "Dégradé américain | | 25 €", "Taille de barbe | Serviette chaude | 15 €"] },
      coiffure: { name: "Maison Lila", services: ["Coupe femme | | 45 €", "Balayage | | 95 €", "Brushing | | 30 €"] },
      restaurant: { name: "Le Comptoir des Halles", services: ["Menu du midi | Entrée, plat ou plat, dessert | 19 €", "Pièce du boucher | Frites maison | 24 €"] },
      snack: { name: "Chez Sami", services: ["Sandwich maison | | 7,50 €", "Assiette | | 11 €", "Menu étudiant | | 8 €"] },
      fastfood: { name: "Smash Club", services: ["Smash burger | Double steak, cheddar | 9 €", "Tacos XL | | 10 €", "Menu complet | | 13 €"] },
      chauffage: { name: "Thermo Services", services: ["Dépannage chaudière | Gaz et fioul", "Entretien annuel | Attestation fournie | 120 €", "Installation pompe à chaleur"] },
      plomberie: { name: "Plomberie Martin", services: ["Recherche de fuite", "Débouchage | Canalisations et WC", "Remplacement de chauffe-eau"] },
      garage: { name: "Garage du Centre", services: ["Vidange | À partir de | 69 €", "Freinage", "Diagnostic électronique | | 49 €"] },
      nettoyage: { name: "Net & Clair", services: ["Nettoyage de bureaux", "Fin de chantier", "Vitrerie"] },
      esthetique: { name: "Institut Éclat", services: ["Soin du visage | 60 min | 65 €", "Épilation | | dès 10 €", "Massage relaxant | 45 min | 55 €"] },
      onglerie: { name: "Nail Studio", services: ["Pose gel | | 40 €", "Semi-permanent | | 25 €", "Nail art | | dès 5 €"] },
      immobilier: { name: "Agence Horizon", services: ["Estimation", "Vente", "Gestion locative"] },
      fitness: { name: "Iron Club", services: ["Abonnement mensuel | Accès illimité | 29 €/mois", "Coaching personnel | | 40 €/séance"] },
      boutique: { name: "Atelier Nomade", services: ["Prêt-à-porter", "Accessoires", "Idées cadeaux"] },
      artisan: { name: "Bois & Savoir-faire", services: ["Menuiserie sur mesure", "Agencement intérieur", "Rénovation"] },
      independant: { name: "Claire Dubois — Consultante", services: ["Audit", "Accompagnement", "Formation"] },
      pme: { name: "Nova Industrie", services: ["Études", "Fabrication", "Maintenance"] },
    };
    for (const p of PRESETS) {
      const d = demo[p.key];
      if (!d) continue;
      const brief = BriefSchema.parse({
        description: `${d.name} — texte de présentation de démonstration. Remplacé par les informations réelles du client lors de la création.`,
        services: d.services.map((l) => { const [name, description = "", price = ""] = l.split("|").map((x) => x.trim()); return { name, description, price }; }),
        hours: [{ day: "Lundi – Vendredi", hours: "9h – 19h" }, { day: "Samedi", hours: "9h – 17h" }],
        phone: "01 23 45 67 89", city: "Ville", zone: "Ville, Communes voisines",
        menuText: ["restaurant", "snack", "fastfood"].includes(p.key) ? `# Entrées\nPlat de démonstration | description | 9 €\n# Plats\nPlat signature | description | 18 €\n# Desserts\nDessert maison | | 7 €` : "",
      });
      const doc = generateLocalSite({ businessName: d.name, sector: p.key, siteType: ["restaurant", "snack", "fastfood"].includes(p.key) ? "RESTAURANT" : "VITRINE_MULTI", pack: { slug: "business", name: "Business", maxPages: 5, features: [] }, options: [], brief, photos: [] });
      await db.template.create({ data: { name: `${p.label} — ${d.name}`, category: p.key, description: p.direction, doc: JSON.parse(JSON.stringify(doc)), builtIn: true } });
    }
  }
  console.log("✔ Base initialisée");
}


/**
 * Garantit l'existence du compte administrateur, synchronisé sur les variables d'environnement.
 * Email mis en minuscules (comme à la connexion) pour éviter toute non-correspondance de casse.
 * Le mot de passe est aligné sur ADMIN_PASSWORD (source de vérité) à chaque démarrage :
 * pour le changer, modifier ADMIN_PASSWORD dans l'hébergement puis redéployer.
 */
export async function ensureAdmin(db: PrismaClient) {
  const email = (process.env.ADMIN_EMAIL || "admin@agence.local").trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD;
  if (!password || password.length < 10) {
    console.error("[admin] ADMIN_PASSWORD manquant ou trop court (10 caractères min.) : compte admin non configuré.");
    return;
  }
  const passwordHash = await bcrypt.hash(password, 12);
  const existing = await db.user.findUnique({ where: { email } });
  if (existing) {
    await db.user.update({ where: { email }, data: { passwordHash } });
    console.log(`✔ Compte admin synchronisé : ${email}`);
  } else {
    await db.user.create({ data: { email, name: "Administrateur", passwordHash } });
    console.log(`✔ Compte admin créé : ${email}`);
  }
}
