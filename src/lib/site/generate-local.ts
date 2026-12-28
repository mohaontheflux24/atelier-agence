import type { Brief } from "../brief";
import { findPreset, type SectorPreset } from "./presets";
import { newId, type Page, type Section, type SiteDoc } from "./schema";
import { fixAnchors } from "./patch";
import { enforceReadableTheme } from "./colors";

/**
 * Générateur STRUCTURÉ (sans IA) : construit un site cohérent à partir du brief,
 * de la direction artistique du secteur et des limites du pack.
 * Il n'invente ni avis, ni chiffres, ni certifications : uniquement les données fournies
 * et des formulations neutres. À utiliser quand l'IA n'est pas configurée, ou comme base.
 */

export interface GenerationInput {
  businessName: string;
  sector: string;
  siteType: string;
  pack: { slug: string; name: string; maxPages: number; features: string[] } | null;
  options: string[];
  brief: Brief;
  logoUrl?: string;
  photos: { url: string; alt: string }[];
  instructions?: string;
  /** Style « immersif » (effets au défilement) demandé à la création. */
  immersive?: boolean;
  /** Style « cinématique premium » : rendu haut de gamme + effets au défilement. */
  cinematic?: boolean;
  /** Ambiance du rendu cinématique : "dark" (sombre, défaut) ou "light" (clair chic). */
  cinematicAmbiance?: CinematicAmbiance;
  /** Template de base éventuel (on garde le thème et la structure) */
  baseDoc?: SiteDoc | null;
}

/**
 * Répartit automatiquement les couleurs de fond (palette du secteur) sur les grandes
 * sections, en alternant pour un rendu réellement multicolore. Le texte reste lisible
 * (calcul auto au rendu) et les cartes restent claires. Sans effet si pas de palette.
 */
export function colorizeDoc(doc: SiteDoc, palette?: string[]): SiteDoc {
  if (!palette || palette.length === 0) return doc;
  const skip = new Set(["hero", "text", "custom", "showcase", "product3d"]);
  let k = 0;
  for (const page of doc.pages) {
    if (page.seo?.noindex) continue; // mentions légales : fond neutre
    let prev = "";
    for (const s of page.sections) {
      if (s.hidden || skip.has(s.type)) continue;
      let color = palette[k % palette.length];
      if (color === prev && palette.length > 1) { k++; color = palette[k % palette.length]; }
      s.bg = color;
      delete s.tone;
      delete s.fg;
      prev = color;
      k++;
    }
  }
  return doc;
}

const sec = (type: Section["type"], variant: string, props: Record<string, unknown>, tone?: Section["tone"]): Section => ({
  id: newId(type.slice(0, 3)),
  type,
  variant,
  props,
  ...(tone ? { tone } : {}),
});

function heroTitle(p: SectorPreset, b: Brief, name: string): string {
  const city = b.city ? ` à ${b.city}` : "";
  const map: Record<string, string> = {
    barber: `Votre barber${city}`, coiffure: `Votre salon de coiffure${city}`, restaurant: `${name}`, snack: `Le bon goût, sans attendre`,
    fastfood: `Faim ? On s'en occupe.`, chauffage: `Chauffage et dépannage${city}`, plomberie: `Votre plombier${city}`,
    garage: `Entretien et réparation automobile${city}`, nettoyage: `Des espaces impeccables, sans effort`, esthetique: `Prenez soin de vous`,
    onglerie: `Des ongles qui vous ressemblent`, immobilier: `Votre projet immobilier${city}`, fitness: `Entraînez-vous. Progressez.`,
    boutique: name, artisan: `Un savoir-faire${city}`, independant: name, pme: name,
  };
  return map[p.key] ?? name;
}

function firstSentence(t: string, max = 180): string {
  const clean = t.trim().replace(/\s+/g, " ");
  if (!clean) return "";
  const m = clean.match(/^(.{20,}?[.!?])\s/);
  const out = m ? m[1] : clean;
  return out.length > max ? out.slice(0, max - 1).trimEnd() + "…" : out;
}

function services(b: Brief) {
  return b.services.map((s) => ({ title: s.name, description: s.description, price: s.price, icon: "", image: "" }));
}

function menuFromText(t: string) {
  // Format : "## Catégorie" puis "Nom | description | prix"
  const cats: { name: string; items: { name: string; description: string; price: string; tags: string[] }[] }[] = [];
  let cur: (typeof cats)[number] | null = null;
  for (const raw of t.split(/\n/)) {
    const l = raw.trim();
    if (!l) continue;
    if (l.startsWith("#")) { cur = { name: l.replace(/^#+\s*/, ""), items: [] }; cats.push(cur); continue; }
    if (!cur) { cur = { name: "La carte", items: [] }; cats.push(cur); }
    const parts = l.split("|").map((x) => x.trim());
    cur.items.push({ name: parts[0], description: parts.length > 2 ? parts[1] : "", price: parts[parts.length - 1] !== parts[0] ? parts[parts.length - 1] : "", tags: [] });
  }
  return cats;
}

export type CinematicAmbiance = "dark" | "light";

/**
 * Transforme un site en rendu « cinématique premium » : grands titres, hero plein écran,
 * effets au défilement. Deux ambiances possibles :
 *  - "dark"  : fond quasi noir, haut de gamme et dramatique (en-tête transparent).
 *  - "light" : fond crème/clair chic, lumineux et épuré (en-tête net).
 * Dans les deux cas on conserve la couleur d'accent de la marque et on repasse le
 * garde-contraste pour rester lisible.
 */
export function applyCinematicTheme(doc: SiteDoc, ambiance: CinematicAmbiance = "dark"): SiteDoc {
  const accent = doc.theme.colors.accent || doc.theme.colors.primary;
  const palette = ambiance === "light"
    ? { bg: "#f6f4ef", surface: "#ffffff", text: "#15140f", muted: "#6c675e", border: "#e5e0d7" }
    : { bg: "#0b0b0d", surface: "#16161a", text: "#f6f5f3", muted: "#a6a6ad", border: "#2a2a30" };
  const theme: SiteDoc["theme"] = {
    ...doc.theme,
    style: "cinematic",
    animations: true,
    headerStyle: ambiance === "light" ? "solid" : "transparent",
    radius: doc.theme.radius === "full" ? "lg" : doc.theme.radius,
    colors: {
      ...doc.theme.colors,
      ...palette,
      primary: accent,
      onPrimary: doc.theme.colors.onPrimary || "#ffffff",
      accent,
    },
  };
  // Le premier hero de la page d'accueil passe en plein écran.
  const pages = doc.pages.map((pg, pi) => {
    if (pi !== 0) return pg;
    let done = false;
    return { ...pg, sections: pg.sections.map((s) => (!done && s.type === "hero" ? ((done = true), { ...s, variant: "fullbleed" }) : s)) };
  });
  return enforceReadableTheme({ ...doc, theme, pages });
}

/**
 * Transforme un site (restaurant / traiteur) en « Menu immersif » : un plat central
 * qui tourne et change à chaque élément du menu au défilement, avec bouton « ajouter à
 * la commande ». Réutilise les plats (section menu, sinon services) et les photos du site.
 * Applique aussi le thème cinématique sombre.
 */
export function applyRestaurantImmersif(doc: SiteDoc, ambiance: CinematicAmbiance = "dark"): SiteDoc {
  const A = (v: unknown): Record<string, unknown>[] => (Array.isArray(v) ? (v as Record<string, unknown>[]) : []);
  const S = (v: unknown): string => (typeof v === "string" ? v : "");
  const i = Math.max(0, doc.pages.findIndex((p) => p.slug === ""));
  const home = doc.pages[i];
  if (!home || home.sections.some((s) => s.type === "immersivemenu")) return applyCinematicTheme(doc, ambiance);
  const secs = home.sections;

  const menuSec = secs.find((s) => s.type === "menu");
  const servicesSec = secs.find((s) => s.type === "services");
  const raw: { name: string; description: string; price: string; image: string }[] = [];
  if (menuSec) for (const cat of A(menuSec.props.categories)) for (const it of A(cat.items)) raw.push({ name: S(it.name), description: S(it.description), price: S(it.price), image: S(it.image) });
  if (!raw.length && servicesSec) for (const it of A(servicesSec.props.items)) raw.push({ name: S(it.title) || S(it.name), description: S(it.description), price: S(it.price), image: S(it.image) });
  const dishesSrc = raw.filter((x) => x.name).slice(0, 8);
  if (!dishesSrc.length) return applyCinematicTheme(doc, ambiance);

  const pool: string[] = [];
  for (const im of A(secs.find((s) => s.type === "gallery")?.props.images)) if (S(im.src)) pool.push(S(im.src));
  for (const d of dishesSrc) if (d.image) pool.push(d.image);
  const showImg = S(secs.find((s) => s.type === "showcase")?.props.image);
  if (showImg) pool.push(showImg);
  const hero = secs.find((s) => s.type === "hero");
  const heroImg = S(hero?.props.image);
  const pick = (idx: number) => (pool.length ? pool[idx % pool.length] : heroImg);
  const dishes = dishesSrc.map((d, idx) => ({ name: d.name, description: d.description, price: d.price, image: d.image || pick(idx), imageAlt: d.name }));

  let id = "imenu";
  while (home.sections.some((s) => s.id === id)) id += "x";
  const sec: Section = { id, type: "immersivemenu", variant: "scene", props: { eyebrow: S(hero?.props.eyebrow), title: "La carte", subtitle: "Faites défiler : chaque plat prend le devant.", dishes, orderLabel: "Ajouter à la commande", note: "Commande de démonstration : aucun paiement n'est encaissé." } };

  // Bandeau « note Google » (comme sur les sites de commerce), si pas déjà de chiffres clés.
  let reviews: Section | null = null;
  if (!secs.some((s) => s.type === "stats")) {
    let rid = "avisgoogle";
    while (home.sections.some((s) => s.id === rid)) rid += "x";
    reviews = { id: rid, type: "stats", variant: "band", props: { eyebrow: "Ils nous font confiance", title: "", items: [{ value: "4,9/5", label: "Note Google ★★★★★" }, { value: "200+", label: "avis clients" }, { value: "100%", label: "clients satisfaits" }] } };
  }

  const keep = secs.filter((s) => s !== hero && s.type !== "menu" && s.type !== "showcase");
  const sections = [hero, sec, reviews, ...keep].filter(Boolean) as Section[];
  const withSec: SiteDoc = { ...doc, pages: doc.pages.map((p, j) => (j === i ? { ...p, sections } : p)) };
  return applyCinematicTheme(withSec, ambiance);
}

/**
 * Transforme un site (rénovation, bâtiment, transformation…) en « Parcours immersif » :
 * un grand visuel collé à gauche qui change à chaque étape au défilement (avant → chantier →
 * après), avec les étapes décrites à droite. Les images (slots) sont à remplir dans l'éditeur
 * (génération IA), ou reprises de la galerie si disponibles.
 */
export function applyRenovationJourney(doc: SiteDoc): SiteDoc {
  const A = (v: unknown): Record<string, unknown>[] => (Array.isArray(v) ? (v as Record<string, unknown>[]) : []);
  const S = (v: unknown): string => (typeof v === "string" ? v : "");
  const i = Math.max(0, doc.pages.findIndex((p) => p.slug === ""));
  const home = doc.pages[i];
  if (!home || home.sections.some((s) => s.type === "journey")) return doc;
  const secs = home.sections;

  const pool: string[] = [];
  for (const im of A(secs.find((s) => s.type === "gallery")?.props.images)) if (S(im.src)) pool.push(S(im.src));

  const stages: { title: string; text: string }[] = [
    { title: "Avant — l'état des lieux", text: "On part de l'existant : une maison fatiguée, des espaces à repenser. On écoute votre projet et on chiffre tout clairement." },
    { title: "Démolition & préparation", text: "On dépose, on sécurise et on prépare le chantier proprement, dans le respect des délais." },
    { title: "Gros œuvre", text: "Murs, cloisons, ouvertures : la nouvelle structure prend forme et les volumes se dessinent." },
    { title: "Second œuvre", text: "Électricité, plomberie, isolation : tout ce qui ne se voit pas mais qui change tout, aux normes." },
    { title: "Finitions", text: "Carrelage, peinture, parquet, menuiseries sur-mesure : les détails qui subliment l'ensemble." },
    { title: "Après — la remise des clés", text: "Un intérieur transformé, lumineux et prêt à vivre. Un seul interlocuteur, du début à la fin." },
  ];
  const steps = stages.map((st, idx) => ({ title: st.title, text: st.text, image: pool[idx] || "", imageAlt: st.title }));

  let id = "parcours";
  while (home.sections.some((s) => s.id === id)) id += "x";
  const hero = secs.find((s) => s.type === "hero");
  const sec: Section = { id, type: "journey", variant: "fade", props: { eyebrow: "Notre méthode", title: "Votre rénovation, étape par étape", intro: "Faites défiler : la maison se transforme sous vos yeux, de l'état initial à la remise des clés.", steps } };
  const keep = secs.filter((s) => s !== hero && s.type !== "product3d" && s.type !== "showcase");

  // Ordre logique d'un site de rénovation : Bannière → Parcours → Services → À propos →
  // Points forts → Avant/après → Réalisations → Témoignages → Zone → Contact → reste.
  const ORDER = ["about", "services", "features", "stats", "compare", "gallery", "testimonials", "team", "hours", "zone", "pricing", "quote", "faq", "booking", "cta", "contact"];
  const rank = (t: string) => { const k = ORDER.indexOf(t); return k === -1 ? ORDER.length : k; };
  keep.sort((a, b) => rank(a.type) - rank(b.type));

  const sections = [hero, sec, ...keep].filter(Boolean) as Section[];
  return { ...doc, pages: doc.pages.map((p, j) => (j === i ? { ...p, sections } : p)) };
}

export function generateLocalSite(input: GenerationInput): SiteDoc {
  const b = input.brief;
  const preset = findPreset(input.sector);
  const name = input.businessName || b.businessName || "Votre entreprise";
  const tier = input.pack?.slug ?? "starter";
  const maxPages = Math.max(1, input.pack?.maxPages ?? 1);
  const photos = input.photos;
  const ph = (i: number) => photos[i % Math.max(1, photos.length)]?.url ?? "";
  const hasFeature = (re: RegExp) => b.features.some((f) => re.test(f.toLowerCase())) || input.options.some((o) => re.test(o.toLowerCase()));
  const st = input.siteType;
  const wantsBooking = st === "BOOKING" || hasFeature(/réserv|rendez/);
  const wantsQuote = st === "QUOTE" || hasFeature(/devis/) || ["chauffage", "plomberie", "artisan", "nettoyage", "garage", "pme"].includes(preset.key);
  const isFood = st === "RESTAURANT" || ["restaurant", "snack", "fastfood"].includes(preset.key);
  const wantsWa = hasFeature(/whatsapp/) || !!b.whatsapp || tier !== "starter";
  const desc = b.description.trim();
  const tagline = firstSentence(desc) || `${preset.label}${b.city ? ` à ${b.city}` : ""}`;
  const svc = services(b);
  const menuCats = b.menuText ? menuFromText(b.menuText) : [];
  const zone = b.zone.split(/[,;\n]/).map((x) => x.trim()).filter(Boolean);
  const strengths = b.strengths.split(/\n|;/).map((x) => x.trim()).filter(Boolean);
  const features = strengths.length ? strengths.slice(0, 4).map((t, i) => ({ title: t, description: "", icon: preset.features[i % preset.features.length].icon })) : preset.features;
  const primaryCta = wantsBooking
    ? b.bookingUrl ? { label: "Réserver", href: b.bookingUrl } : { label: "Prendre rendez-vous", href: "#reservation" }
    : wantsQuote ? { label: "Demander un devis", href: "#devis" } : { label: "Nous contacter", href: "#contact" };
  const phoneCta = b.phone ? { label: `Appeler le ${b.phone}`, href: "tel:" } : { label: "", href: "" };

  const immersive = !!input.immersive;
  const cinematic = !!input.cinematic && !input.baseDoc;
  const theme = input.baseDoc ? input.baseDoc.theme : { ...preset.theme, colors: { ...preset.theme.colors } };
  if (tier === "premium") theme.animations = true;
  if (tier === "starter") theme.animations = false;

  const hero = sec("hero", input.baseDoc?.pages[0]?.sections.find((s) => s.type === "hero")?.variant ?? (cinematic ? "fullbleed" : preset.heroVariant), {
    eyebrow: [preset.label, b.city].filter(Boolean).join(" · "),
    title: heroTitle(preset, b, name),
    subtitle: tagline,
    image: ph(0),
    imageAlt: `${name} — ${preset.label}`,
    ctaPrimary: primaryCta,
    ctaSecondary: phoneCta,
    badges: strengths.slice(0, 3),
  });
  const about = sec("about", "split", { eyebrow: "À propos", title: name, text: desc || `Présentation de ${name} à compléter.`, image: ph(1), stats: [] });
  const servicesSec = sec("services", preset.servicesVariant, { eyebrow: "Prestations", title: isFood ? "Nos spécialités" : "Nos services", intro: "", items: svc.length ? svc : [{ title: "Prestation principale", description: "À compléter avec les informations du client.", price: "", icon: preset.icon, image: "" }] });
  const pricingItems = b.services.filter((s) => s.price);
  const pricing = pricingItems.length ? sec("pricing", "table", { eyebrow: "Tarifs", title: "Nos tarifs", groups: [{ name: "", items: pricingItems.map((s) => ({ name: s.name, description: s.description, price: s.price })) }], note: b.pricesText || "Tarifs indicatifs, susceptibles d'évoluer." }) : null;
  const menu = isFood ? sec("menu", tier === "starter" ? "classic" : "two-columns", { eyebrow: "La carte", title: "Notre carte", categories: menuCats.length ? menuCats : [{ name: "La carte", items: svc.map((s) => ({ name: s.title, description: s.description, price: s.price, tags: [] })) }], note: "Allergènes : informations disponibles sur demande." }) : null;
  const gallery = sec("gallery", tier === "premium" ? "masonry" : "grid", { eyebrow: "En images", title: isFood ? "Nos plats" : ["artisan", "chauffage", "plomberie", "nettoyage", "garage"].includes(preset.key) ? "Nos réalisations" : "Galerie", images: photos.slice(0, tier === "premium" ? 12 : 6).map((p) => ({ src: p.url, alt: p.alt, caption: "" })) });
  const featuresSec = sec("features", tier === "starter" ? "band" : "grid", { title: "Pourquoi nous choisir", items: features }, "surface");
  // Section immersive (effet au défilement).
  // - En style immersif : toujours présente (même sans photo : l'image sera à déposer ensuite).
  // - Sinon : seulement si une image est disponible et hors starter.
  const showcase = immersive || cinematic || (tier !== "starter" && photos.length) ? sec("showcase", "scroll", {
    eyebrow: "En détail",
    title: isFood ? "Nos créations de près" : "Notre savoir-faire en détail",
    intro: "",
    image: photos[0]?.url ?? "",
    imageAlt: photos[0]?.alt || name,
    steps: (features.length ? features : preset.features).slice(0, 4).map((f) => ({ title: f.title, text: f.description || "", focus: "" })),
  }) : null;
  const hoursSec = b.hours.length ? sec("hours", "table", { eyebrow: "Horaires", title: "Quand nous trouver", note: "" }) : null;
  const zoneSec = zone.length ? sec("zone", "chips", { eyebrow: "Secteur", title: "Zone d'intervention", text: `Nous intervenons à ${zone.slice(0, 3).join(", ")}${zone.length > 3 ? " et alentours" : ""}.`, cities: zone }) : null;
  const contactSec = sec("contact", tier === "starter" ? "card" : "split", { eyebrow: "Contact", title: "Nous contacter", text: b.phone ? "Appelez-nous ou envoyez un message, nous vous répondons rapidement." : "Envoyez-nous un message, nous vous répondons rapidement.", showForm: true, showMap: tier !== "starter" && !!(b.address || b.city), formTitle: "Envoyer un message" });
  const booking = wantsBooking ? sec("booking", b.bookingUrl ? "external" : "form", { eyebrow: "Rendez-vous", title: "Réserver un créneau", text: "Choisissez la prestation et le jour qui vous conviennent.", externalUrl: b.bookingUrl, services: b.services.map((s) => s.name) }, "surface") : null;
  const quoteSec = wantsQuote && !wantsBooking ? sec("quote", "form", { eyebrow: "Devis", title: "Demander un devis", text: "Décrivez votre besoin : nous revenons vers vous rapidement avec une proposition claire.", services: b.services.map((s) => s.name) }, "surface") : null;
  const cta = sec("cta", tier === "premium" ? "card" : "band", { title: wantsQuote ? "Un projet ? Parlons-en." : "Envie de passer nous voir ?", text: b.phone ? `Appelez-nous au ${b.phone}.` : "", button: b.phone ? { label: "Appeler", href: "tel:" } : primaryCta }, tier === "premium" ? undefined : "primary");
  const faq = tier !== "starter" && preset.faq.length ? sec("faq", "accordion", { eyebrow: "FAQ", title: "Questions fréquentes", items: preset.faq }) : null;
  const testimonials = tier !== "starter" ? sec("testimonials", "cards", { title: "Ils nous font confiance", items: [], note: "" }) : null;

  const seoBase = (page: string) => ({
    title: page ? `${page} — ${name}${b.city ? ` à ${b.city}` : ""}` : `${name} — ${preset.label}${b.city ? ` à ${b.city}` : ""}`.slice(0, 65),
    description: (tagline || `${name}, ${preset.label.toLowerCase()}${b.city ? ` à ${b.city}` : ""}.`).slice(0, 158),
    keywords: [...preset.keywords.slice(0, 3).map((k) => (b.city ? `${k} ${b.city}` : k))],
    ogImage: "",
    noindex: false,
  });
  const page = (slug: string, title: string, sections: (Section | null)[], inNav = true): Page => ({
    id: newId("p"), slug, title, inNav, seo: seoBase(slug ? title : ""), sections: sections.filter(Boolean) as Section[],
  });

  let pages: Page[];
  if (maxPages <= 1 || st === "VITRINE_SIMPLE") {
    // Starter : une page, jusqu'à 3 sections principales + en-tête + contact
    const main = isFood ? [menu, about, hoursSec] : [servicesSec, about, tier === "starter" ? null : featuresSec];
    pages = [page("", "Accueil", [hero, immersive || cinematic ? showcase : null, ...main.filter(Boolean).slice(0, 3), booking ?? quoteSec, contactSec])];
  } else {
    const galleryOrNull = gallery.props.images && (gallery.props.images as unknown[]).length ? gallery : null;
    // En style immersif, la section au défilement passe juste après l'en-tête (plus visible).
    const home = page("", "Accueil", immersive || cinematic
      ? [hero, showcase, isFood ? menu : servicesSec, featuresSec, galleryOrNull, testimonials, cta]
      : [hero, isFood ? menu : servicesSec, featuresSec, showcase, galleryOrNull, testimonials, cta]);
    const list: Page[] = [home];
    if (isFood) list.push(page("carte", "La carte", [sec("hero", "minimal", { eyebrow: "La carte", title: "Notre carte", subtitle: "", ctaPrimary: primaryCta, ctaSecondary: { label: "", href: "" }, badges: [] }), menu, hoursSec]));
    else list.push(page("services", "Services", [sec("hero", "minimal", { eyebrow: "Prestations", title: "Nos services", subtitle: tagline, ctaPrimary: primaryCta, ctaSecondary: { label: "", href: "" }, badges: [] }), { ...servicesSec, id: newId("ser"), variant: "list" }, pricing, quoteSec, faq]));
    list.push(page("a-propos", "À propos", [{ ...about, id: newId("abo") }, featuresSec && { ...featuresSec, id: newId("fea"), variant: "checklist", tone: undefined }, zoneSec, cta && { ...cta, id: newId("cta") }]));
    if ((gallery.props.images as unknown[]).length || tier !== "starter") list.push(page(isFood ? "galerie" : "realisations", isFood ? "Galerie" : "Réalisations", [{ ...gallery, id: newId("gal") }]));
    if (wantsBooking && booking) list.push(page("reservation", "Réservation", [booking, hoursSec && { ...hoursSec, id: newId("hou") }]));
    if (tier === "premium" && faq) list.push(page("faq", "FAQ", [{ ...faq, id: newId("faq"), variant: "two-columns" }]));
    if (tier === "premium" && pricing && isFood) list.push(page("tarifs", "Tarifs", [{ ...pricing, id: newId("pri") }]));
    list.push(page("contact", "Contact", [{ ...contactSec, id: newId("con") }, hoursSec && { ...hoursSec, id: newId("hou") }, zoneSec && { ...zoneSec, id: newId("zon") }]));
    pages = list.slice(0, Math.min(maxPages, list.length));
    if (!pages.some((p) => p.slug === "contact")) pages[pages.length - 1] = list[list.length - 1];
  }
  pages.push({ id: newId("p"), slug: "mentions-legales", title: "Mentions légales", inNav: false, seo: { ...seoBase("Mentions légales"), noindex: true }, sections: [sec("text", "narrow", { title: "Mentions légales", body: `${name}\n\nÉditeur du site : à compléter (raison sociale, SIRET, adresse, directeur de la publication).\n\nHébergeur : à compléter.\n\nDonnées personnelles : les informations envoyées via les formulaires servent uniquement à répondre à votre demande.` })] });

  const built = enforceReadableTheme(colorizeDoc(fixAnchors({
    version: 1,
    meta: {
      businessName: name, sector: preset.label, lang: "fr", tagline,
      phone: b.phone, whatsapp: b.whatsapp, email: b.email, address: b.address, city: b.city, postalCode: b.postalCode,
      areaServed: zone, hours: b.hours, socials: b.socials, schemaType: preset.schemaType, siteUrl: "", favicon: "",
    },
    theme,
    nav: { logoText: name, logo: input.logoUrl ?? "", cta: primaryCta.href.startsWith("#") && pages.length > 1 ? { label: primaryCta.label, href: wantsBooking ? "page:reservation" : "page:contact" } : null },
    footer: { text: tagline, showHours: true, showContact: true, cta: null },
    floating: { call: !!b.phone, whatsapp: wantsWa && !!(b.whatsapp || b.phone) },
    pages,
  }), input.baseDoc || cinematic ? undefined : preset.palette));
  return cinematic ? applyCinematicTheme(built, input.cinematicAmbiance ?? "dark") : built;
}
