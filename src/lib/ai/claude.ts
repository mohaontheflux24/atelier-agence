import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";
import { TARGETS } from "../site/product3d";
import { SECTION_TYPES, SECTION_VARIANTS, STYLES, safeParseSiteDoc, type SiteDoc } from "../site/schema";
import { applyOps, fixAnchors, OpSchema, outline, type Op } from "../site/patch";
import { findPreset, FONT_CHOICES, PRESETS } from "../site/presets";
import { enforceReadableTheme } from "../site/colors";
import { ICON_NAMES } from "../site/icons";
import type { GenerationInput } from "../site/generate-local";

/**
 * Intégration Claude (API Anthropic) pour :
 *  - générer un site complet (SiteDoc) à partir du dossier client,
 *  - appliquer des instructions en langage naturel sous forme d'opérations ciblées,
 *  - analyser le SEO.
 * Clé : ANTHROPIC_API_KEY (jamais dans le code). Modèle : ANTHROPIC_MODEL (défaut claude-opus-5-5).
 */

export class AIError extends Error {
  constructor(message: string, public code: "NOT_CONFIGURED" | "API" | "INVALID_OUTPUT" | "REFUSAL" | "RATE_LIMIT" | "AUTH") {
    super(message);
  }
}

export function aiStatus() {
  return { configured: !!process.env.ANTHROPIC_API_KEY, model: process.env.ANTHROPIC_MODEL || "claude-opus-5-5" };
}

function client(): Anthropic {
  if (!process.env.ANTHROPIC_API_KEY) throw new AIError("IA non configurée : ajoutez ANTHROPIC_API_KEY dans les variables d'environnement.", "NOT_CONFIGURED");
  // baseURL explicite : on ne réutilise pas une éventuelle variable ANTHROPIC_BASE_URL de l'environnement.
  return new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY, baseURL: process.env.ANTHROPIC_API_BASE_URL || "https://api.anthropic.com", maxRetries: 2 });
}

async function callClaude(opts: { system: string; messages: Anthropic.Beta.Messages.BetaMessageParam[]; effort: "low" | "medium" | "high"; maxTokens: number }): Promise<string> {
  const { model } = aiStatus();
  const c = client();
  try {
    const stream = c.beta.messages.stream({
      model,
      max_tokens: opts.maxTokens,
      system: [{ type: "text", text: opts.system, cache_control: { type: "ephemeral" } }],
      messages: opts.messages,
      thinking: { type: "adaptive" },
      output_config: { effort: opts.effort },
      // Repli côté serveur en cas de refus du modèle principal
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
    });
    const msg = await stream.finalMessage();
    if (msg.stop_reason === "refusal") throw new AIError("La demande a été refusée par le modèle. Reformulez l'instruction.", "REFUSAL");
    if (msg.stop_reason === "max_tokens") throw new AIError("Réponse IA tronquée (limite de longueur atteinte). Réessayez avec une demande plus ciblée.", "INVALID_OUTPUT");
    return msg.content.flatMap((b) => (b.type === "text" ? [b.text] : [])).join("");
  } catch (e) {
    if (e instanceof AIError) throw e;
    if (e instanceof Anthropic.AuthenticationError) throw new AIError("Clé API Anthropic invalide.", "AUTH");
    if (e instanceof Anthropic.RateLimitError) throw new AIError("Limite d'utilisation de l'API atteinte, réessayez dans un instant.", "RATE_LIMIT");
    if (e instanceof Anthropic.APIConnectionError) throw new AIError("Impossible de joindre l'API Anthropic (réseau).", "API");
    if (e instanceof Anthropic.APIError) throw new AIError(`Erreur API Anthropic (${e.status ?? "?"}) : ${e.message}`, "API");
    throw new AIError(e instanceof Error ? e.message : "Erreur inconnue", "API");
  }
}

function extractJson(text: string): unknown {
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/);
  const raw = fenced ? fenced[1] : text;
  const start = raw.search(/[{[]/);
  const end = Math.max(raw.lastIndexOf("}"), raw.lastIndexOf("]"));
  if (start < 0 || end < start) throw new AIError("La réponse de l'IA ne contient pas de JSON exploitable.", "INVALID_OUTPUT");
  try {
    return JSON.parse(raw.slice(start, end + 1));
  } catch {
    throw new AIError("JSON renvoyé par l'IA invalide.", "INVALID_OUTPUT");
  }
}

/* --------------------------------------------------------------- prompts */

const PROPS_REFERENCE = `Props par type de section (toutes facultatives sauf mention, chaînes en français) :
- hero : eyebrow, title, subtitle, image, imageAlt, ctaPrimary{label,href}, ctaSecondary{label,href}, badges[string]
- about : eyebrow, title, text (paragraphes séparés par une ligne vide), image, imageFit ("cover" = recadrée par défaut, "contain" = photo ENTIÈRE non coupée, idéal pour un portrait vertical), imageTop (true = photo au-dessus et texte en dessous, variante "stacked"), signature, stats[{value,label}]
- services : eyebrow, title, intro, items[{title, description, price, icon, image}]
- pricing : eyebrow, title, intro, groups[{name, items[{name, description, price}]}], note
- menu : eyebrow, title, intro, categories[{name, items[{name, description, price, tags[string]}]}], note
- gallery : eyebrow, title, intro, images[{src, alt, caption}]
- showcase : eyebrow, title, intro, image (grande image nette, obligatoire pour l'effet), imageAlt, steps[{title, text, focus}]  — SECTION IMMERSIVE : en défilant, l'image reste fixe et zoome sur chaque étape. "focus" (facultatif) = "x% y% zoom" vers lequel l'image zoome (ex "30% 35% 1.3") ; laisse "" pour un zoom automatique. 3 à 5 étapes idéalement.
- features : eyebrow, title, items[{title, description, icon}]
- stats : title, items[{value, label}]
- testimonials : title, items[{quote, author, role, rating}], note
- team : title, members[{name, role, image}]
- hours : eyebrow, title, note   (les horaires viennent de meta.hours)
- contact : eyebrow, title, text, showForm, showMap, formTitle   (coordonnées issues de meta)
- cta : title, text, button{label,href}, secondary{label,href}
- faq : eyebrow, title, items[{q, a}]
- booking : eyebrow, title, text, externalUrl, buttonLabel, services[string]
- quote : eyebrow, title, text, services[string]
- zone : eyebrow, title, text, cities[string]
- compare : eyebrow, title, intro, items[{before (url image AVANT), after (url image APRÈS), label}]  — COMPARATEUR avant/après avec un curseur glissant (idéal pour une galerie de transformations). N'utilise que des URLs d'images fournies.
- image : image (url), alt, caption, variant ("wide" = pleine largeur du contenu, "full" = bord à bord)  — une GRANDE image seule, affichée en entier.
- text : title, body
- product3d : eyebrow, title, subtitle, detailTitle, detailText, insideTitle, insideText, layers[string] (noms des couches de la vue éclatée, garder leur ordre et leur nombre), configTitle, materials[{name, color (hex), finish ("boucle"|"lin"|"velours"|"cuir", canapé seulement), price (vide si non fourni)}], points[{target, title, text}], showForm, showWhatsapp, formTitle, formText — PRODUIT 3D INTERACTIF animé au défilement, avec choix de finition, points à toucher et demande de devis. La variante est le modèle 3D (canape, montre, flacon). target : ${Object.entries(TARGETS).map(([m, t]) => `${m}=${Object.keys(t).join("|")}`).join(" ; ")}. À n'utiliser que si on le demande ou si le client vend ce type de produit. N'invente ni matière, ni prix.
- custom : html (HTML autonome, styles inline, pour un besoin vraiment spécifique)
Champ commun facultatif : anchor (ancre de la section). Liens : "#ancre", "page:slug" (autre page), "tel:" (téléphone du site), "whatsapp:", ou URL https.
Icônes disponibles : ${ICON_NAMES.join(", ")}.
Variantes : ${SECTION_TYPES.map((t) => `${t}=[${SECTION_VARIANTS[t].join("|")}]`).join(" ; ")}.
Section : {id, type, variant, tone?("default"|"surface"|"primary"|"dark"), hidden?, props}.`;

const DOC_SHAPE = `Format SiteDoc (JSON strict) :
{
 "version": 1,
 "meta": {"businessName","sector","lang":"fr","tagline","phone","whatsapp","email","address","city","postalCode","areaServed":[string],"hours":[{"day","hours"}],"socials":{"instagram":"https://…",…},"schemaType":"type schema.org (ex: BarberShop, Plumber, Restaurant)","siteUrl":"","favicon":""},
 "theme": {"style": un de [${STYLES.join(", ")}], "colors": {"bg","surface","text","muted","primary","onPrimary","accent","border"} (hexadécimal #RRGGBB, contraste AA garanti entre text/bg et onPrimary/primary), "fonts": {"heading","body"} (Google Fonts, de préférence parmi : ${FONT_CHOICES.join(", ")}), "radius": "none|sm|md|lg|full", "buttonStyle": "solid|outline|pill", "headerStyle": "solid|transparent|centered|dark" (dark = barre noire, idéal pour un logo métallisé ou clair), "density": "compact|normal|airy", "animations": boolean},
 "nav": {"logoText","logo":"(url fournie ou vide)","cta": {"label","href"} | null},
 "footer": {"text","showHours": true,"showContact": true (mettre false pour NE PAS répéter téléphone/email dans le pied de page — utile si le contact ne doit figurer que sur la page Contact), "cta": {"label":"...","href":"page:slug"} ou null (bouton affiché dans le pied de page À LA PLACE du texte — ex. un bouton vers la page FAQ avec href "page:faq")},
 "floating": {"call": boolean, "whatsapp": boolean},
 "pages": [{"id","slug" ("" pour l'accueil, sinon kebab-case),"title" (libellé du menu),"inNav": boolean,"seo": {"title" (≤ 60 car.),"description" (≤ 155 car.),"keywords":[string],"ogImage":"","noindex": false},"sections":[Section…]}]
}`;

const HONESTY = `Règles impératives d'honnêteté :
- N'invente JAMAIS d'avis clients, de notes, de chiffres (années, clients, interventions), de certifications/labels (RGE, Qualibat…), de récompenses ni de garanties. Utilise uniquement les données fournies.
- Si une information utile manque, écris une formulation neutre, ou "[à compléter]" pour une donnée factuelle indispensable.
- Laisse testimonials.items vide si aucun avis réel n'est fourni.
- N'invente pas d'URL d'image : utilise uniquement les URLs fournies, sinon "".
- Pas de promesse de résultat (classement Google, délais garantis) non fournie par le client.`;

function generationSystem(): string {
  return `Tu es directeur artistique, UX designer et rédacteur web senior dans une agence française qui crée des sites pour commerces locaux, artisans, indépendants et PME.
Tu produis un site complet sous forme de document JSON "SiteDoc", rendu ensuite par notre moteur.

Objectif : un site professionnel, crédible, différent pour chaque client — pas un template où l'on remplace le nom.
- Analyse le métier, la clientèle visée, les objectifs commerciaux (appel, réservation, devis, visite) et l'identité souhaitée.
- Conçois la structure (pages, ordre des sections, variantes, tons alternés) en fonction du métier : un restaurant met la carte et la réservation en avant ; un chauffagiste le dépannage, la zone d'intervention et le devis ; un barber l'ambiance, les prestations et la prise de RDV.
- Choisis une direction artistique cohérente (style, palette, typographies, rayons, densité). Varie les variantes de sections et alterne les fonds (tone) pour rythmer la page.
- SECTION IMMERSIVE (showcase) : dès qu'une image forte est disponible (produit, réalisation, intérieur, plat signature…), ajoute UNE section "showcase" variante "scroll" pour un effet premium — l'image zoome sur chaque étape au défilement. Remplis "image" avec une URL fournie et écris 3 à 5 "steps" (titre + texte) mettant en avant les atouts ou étapes. Si aucune image n'est fournie, n'ajoute pas cette section (elle serait vide). Une seule par site, de préférence sur l'accueil.
- Rédige des textes concrets, orientés bénéfices, en français naturel, sans jargon ni superlatifs creux. Titres courts et forts. Appels à l'action explicites.
- SEO local : titres et descriptions uniques par page incluant activité + ville quand pertinent, H1 unique (titre du hero), mots-clés réalistes.
- Respecte strictement les limites du pack (nombre de pages, fonctionnalités incluses). Ajoute une page "mentions-legales" (inNav=false, noindex=true) avec des champs [à compléter].

${HONESTY}

${DOC_SHAPE}

${PROPS_REFERENCE}

Réponds UNIQUEMENT avec le JSON du SiteDoc, sans texte autour.`;
}

function packRules(input: GenerationInput): string {
  const slug = input.pack?.slug ?? "starter";
  const max = input.pack?.maxPages ?? 1;
  const rules: Record<string, string> = {
    starter: `Pack Starter : UNE seule page (hors mentions légales) avec un hero + au maximum 3 sections principales + contact. Design propre et sobre, animations désactivées. Pas de galerie avancée, pas de FAQ, pas de pages supplémentaires.`,
    business: `Pack Business : jusqu'à ${max} pages (hors mentions légales). Design travaillé, structure adaptée au métier, page d'accueil complète, présentation, services, galerie si pertinente, contact avec formulaire, boutons appel + WhatsApp, Google Maps si adresse.`,
    premium: `Pack Premium : jusqu'à ${max} pages (hors mentions légales). Design haut de gamme, sections personnalisées, animations élégantes, galerie avancée, SEO poussé (descriptions soignées, FAQ utile), fonctionnalités adaptées au métier.`,
    "sur-mesure": `Pack Sur mesure : jusqu'à ${Math.max(max, 8)} pages, selon le besoin décrit.`,
  };
  return rules[slug] ?? rules.business;
}

export async function generateSiteWithAI(input: GenerationInput): Promise<SiteDoc> {
  const preset = findPreset(input.sector);
  const payload = {
    entreprise: input.businessName,
    secteur: input.sector,
    direction_artistique_suggeree: { secteur_reference: preset.label, description: preset.direction, theme_de_depart: preset.theme },
    autres_directions_bibliotheque: PRESETS.filter((p) => p.key !== preset.key).slice(0, 4).map((p) => ({ secteur: p.label, style: p.theme.style })),
    type_de_site: input.siteType,
    pack: input.pack,
    regles_pack: packRules(input),
    options_vendues: input.options,
    dossier_client: input.brief,
    logo: input.logoUrl || "",
    photos_fournies: input.photos,
    instructions_agence: input.instructions || "",
    structure_template_base: input.baseDoc ? outline(input.baseDoc) : null,
    theme_template_base: input.baseDoc?.theme ?? null,
    style_demande: input.immersive ? "IMMERSIF" : "classique",
  };
  const immersiveNote = input.immersive
    ? `\n\nSTYLE DEMANDÉ : IMMERSIF (effets au défilement). Conçois un site orienté « scrollytelling » : place au moins DEUX sections de type "showcase" (variante "scroll") aux moments forts (présentation du savoir-faire, mise en avant d'une réalisation/produit), avec 3 à 5 étapes chacune — l'image y reste fixe et zoome sur chaque point au défilement. Utilise les images fournies ; s'il en manque, laisse "image":"" (l'agence la déposera ensuite) mais garde la structure immersive. Grands visuels, en-tête ample, rythme aéré.`
    : "";
  const messages: Anthropic.Beta.Messages.BetaMessageParam[] = [
    { role: "user", content: `Crée le site de ce client.\n\n${JSON.stringify(payload, null, 2)}${immersiveNote}` },
  ];
  let text = await callClaude({ system: generationSystem(), messages, effort: "high", maxTokens: 64000 });
  for (let attempt = 0; attempt < 2; attempt++) {
    let candidate: unknown;
    let problem = "";
    try {
      candidate = extractJson(text);
      const parsed = safeParseSiteDoc(candidate);
      if (parsed.success) return enforceReadableTheme(fixAnchors(parsed.data));
      problem = parsed.error.issues.slice(0, 8).map((i) => `${i.path.join(".")} : ${i.message}`).join("\n");
    } catch (e) {
      problem = e instanceof Error ? e.message : "JSON invalide";
    }
    if (attempt === 1) break;
    messages.push({ role: "assistant", content: text }, { role: "user", content: `Le JSON ne respecte pas le format SiteDoc :\n${problem}\nRenvoie le SiteDoc complet corrigé, uniquement le JSON.` });
    text = await callClaude({ system: generationSystem(), messages, effort: "medium", maxTokens: 64000 });
  }
  throw new AIError("L'IA n'a pas produit un site valide après correction. Réessayez ou utilisez le générateur structuré.", "INVALID_OUTPUT");
}

/* --------------------------------------------------------------- traduction NL */

const translateSystem = `Tu traduis un site web (document JSON "SiteDoc") du français vers le NÉERLANDAIS (Nederlands), pour un public belge (Flandre/Bruxelles). Règles STRICTES :
- Traduis UNIQUEMENT les textes visibles par le visiteur : titres, sous-titres, paragraphes, intitulés de boutons (label), noms et descriptions de services/prestations, textes d'accroche, questions/réponses de FAQ, étapes, titres de pages (title), libellés de navigation, et le SEO (seo.title, seo.description, seo.keywords).
- NE TRADUIS PAS et NE MODIFIE PAS : les clés JSON, les identifiants (id), les slugs de page, les ancres (anchor), les couleurs, les polices, les URL (images, href), les numéros de téléphone, emails, adresses, noms propres et le nom de l'entreprise (businessName, logoText).
- Garde EXACTEMENT la même structure, le même nombre de pages et de sections, les mêmes slugs. Ne change pas meta.lang.
- Traduction naturelle et professionnelle, pas mot à mot.
Réponds UNIQUEMENT avec le SiteDoc complet traduit en JSON valide, rien d'autre.`;

export async function translateSiteToNL(doc: SiteDoc): Promise<SiteDoc> {
  const messages: Anthropic.Beta.Messages.BetaMessageParam[] = [
    { role: "user", content: `Traduis ce site en néerlandais :\n${JSON.stringify(doc)}` },
  ];
  let text = await callClaude({ system: translateSystem, messages, effort: "medium", maxTokens: 64000 });
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const parsed = safeParseSiteDoc(extractJson(text));
      if (parsed.success) return fixAnchors(parsed.data);
      if (attempt === 1) break;
      messages.push({ role: "assistant", content: text }, { role: "user", content: "JSON invalide. Renvoie le SiteDoc complet traduit, uniquement le JSON." });
      text = await callClaude({ system: translateSystem, messages, effort: "medium", maxTokens: 64000 });
    } catch {
      if (attempt === 1) break;
      text = await callClaude({ system: translateSystem, messages, effort: "medium", maxTokens: 64000 });
    }
  }
  throw new AIError("La traduction néerlandaise n'a pas pu être générée. Réessayez.", "INVALID_OUTPUT");
}

/* --------------------------------------------------------------- édition */

const EditResponse = z.object({ summary: z.string(), ops: z.array(OpSchema) });

function editSystem(): string {
  return `Tu modifies un site existant (document JSON "SiteDoc") selon l'instruction d'un web designer de l'agence.
Tu réponds par une liste d'OPÉRATIONS CIBLÉES, jamais par le document complet.

Principe absolu : préserve tout ce qui n'est pas concerné. Si l'on demande la couleur d'un bouton, ne touche qu'à cette couleur. Pour "rends le site plus premium", ajuste le thème (style, palette, typographies, densité), éventuellement quelques variantes et les textes d'accroche — mais conserve le contenu métier (services, prix, horaires, coordonnées).

TEXTE EXACT (verbatim) — RÈGLE PRIORITAIRE : quand l'instruction fournit un texte précis à placer (entre guillemets, après "écris exactement", ou un contenu manifestement copié-collé par le client), reprends-le MOT POUR MOT dans la valeur. N'améliore pas, ne résume pas, ne reformule pas, ne traduis pas, ne "corriges" pas la ponctuation ni la casse. Place-le dans le bon champ (title, description, text, q, a…). Si ce texte décrit PLUSIEURS éléments (plusieurs services, plusieurs prestations, plusieurs questions/réponses), crée UN élément par item (un objet par service, une paire q/a par question) plutôt que de tout entasser dans un seul champ. N'ajoute aucun élément, titre ou phrase que l'instruction n'a pas demandé.

Opérations (JSON) :
- {"op":"set","path":"…","value":…}        remplace une valeur (objet, tableau, chaîne…)
- {"op":"insert","path":"…liste","index":n,"value":…}   insère dans une liste (index omis = à la fin)
- {"op":"remove","path":"…"}                  supprime un élément
- {"op":"move","path":"…élément","to":n}       déplace un élément dans sa liste
Chemins : segments séparés par "/". Dans une liste, un segment désigne un élément par son id (ou slug de page, "home" = accueil) ou son index.
Exemples : "theme/colors/primary" ; "pages/home/sections/<id>/props/title" ; "pages/services/sections/<id>/props/items/2/price" ; "pages" (insert d'une page) ; "pages/home/sections" (insert d'une section).
Nouvelle section : {"id":"<court unique>","type":…,"variant":…,"props":{…}}. Nouvelle page : {"id","slug","title","inNav":true,"seo":{"title","description","keywords":[],"ogImage":"","noindex":false},"sections":[…]} — pense à la cohérence de la navigation et des liens ("page:slug").
Une image ne peut être remplacée que par une URL fournie dans le contexte (images disponibles), sinon laisse "" et signale-le dans summary.

COULEUR DE FOND DES SECTIONS. Chaque section a un fond, choisi de deux façons :
- "tone" = "surface" | "primary" | "dark" (ou absent = fond principal crème).
- "bg" = une couleur libre en hexadécimal, prioritaire sur tone (ex : {"op":"set","path":"pages/home/sections/<id>/bg","value":"#5E6B4A"}). Le texte reste lisible automatiquement ; tu peux forcer "fg" (hex) si besoin. Les cartes à l'intérieur restent toujours claires et lisibles, quelle que soit la couleur du fond.
Pour une demande du type "plus coloré" / "utilise toutes les couleurs du logo" : donne aux GRANDES sections des couleurs DIFFÉRENTES de la palette fournie, en les ALTERNANT d'une section à l'autre (jamais deux sections voisines de la même couleur), et répartis les couleurs sur TOUT le site (toutes les pages, pas seulement l'accueil). Garde un fond clair (crème) pour les sections très denses en texte (FAQ, mentions). Mets "bg" sur les sections concernées via des ops ciblées ; ne touche pas au contenu.
Pour retirer une couleur de fond et revenir au défaut : {"op":"remove","path":"pages/<page>/sections/<id>/bg"}.

${HONESTY}

${PROPS_REFERENCE}
Contraintes thème : style parmi [${STYLES.join(", ")}], couleurs en hexadécimal, polices Google Fonts (ex : ${FONT_CHOICES.slice(0, 14).join(", ")}…).

COMPTE-RENDU (summary) : rédige un bilan CONCRET et lisible par un non-technicien, en français, qui liste ce que tu as fait page par page — ex. « Page Services : 2 prestations ajoutées (Suivi après projet, Chambre évolutive). Pied de page : bouton vers la FAQ ajouté. » N'emploie jamais de termes techniques (ops, id, path, JSON). Si une partie de la demande n'a PAS pu être réalisée (image non fournie, élément introuvable, demande ambiguë), dis-le explicitement à la fin du summary, en clair (« ⚠️ Je n'ai pas trouvé d'image à placer : ajoutez-la via l'onglet Images. »).

Réponds UNIQUEMENT avec : {"summary":"bilan concret page par page (voir ci-dessus)","ops":[…]}`;
}

export async function editSiteWithAI(
  doc: SiteDoc,
  instruction: string,
  ctx: { pageId?: string | null; sectionId?: string | null; images?: { url: string; alt: string }[]; clientMode?: boolean },
): Promise<{ doc: SiteDoc; summary: string; ops: Op[]; errors: string[] }> {
  const focus = [
    ctx.pageId ? `Page affichée dans l'éditeur : id=${ctx.pageId} (slug "${doc.pages.find((p) => p.id === ctx.pageId)?.slug || "home"}")` : "",
    ctx.sectionId ? `Section sélectionnée : id=${ctx.sectionId} (si l'instruction est locale, elle porte sur cette section)` : "",
  ].filter(Boolean).join("\n");
  const instrBlock = ctx.clientMode
    ? `MESSAGE CLIENT BRUT — l'agence te transmet ci-dessous le message d'un CLIENT FINAL (non technique), tel qu'il l'a écrit (souvent par WhatsApp). Interprète son INTENTION et applique les changements. Le client peut : demander plusieurs choses à la fois, être informel ou approximatif, parler du site à la 3e personne (« la page », « son site », « elle veut… »), écrire avec des fautes. Ignore les formules de politesse et le hors-sujet. Pour CHAQUE demande claire, fais la modification correspondante. Si un texte précis est fourni, place-le mot pour mot (règle TEXTE EXACT). Si une demande est trop vague pour agir sans risque de casser le site, ne la fais pas et explique-le simplement dans le summary. Si une demande nécessite une image non fournie, signale-le dans le summary (« ajoutez la photo via l'onglet Images »).\n\nMessage du client :\n"""\n${instruction}\n"""`
    : `Instruction : ${instruction}`;
  const messages: Anthropic.Beta.Messages.BetaMessageParam[] = [
    {
      role: "user",
      content: `Plan du site :\n${outline(doc)}\n\nDocument complet :\n${JSON.stringify(doc)}\n\n${focus}\nImages disponibles : ${JSON.stringify(ctx.images ?? [])}\n\n${instrBlock}`,
    },
  ];
  let text = await callClaude({ system: editSystem(), messages, effort: "medium", maxTokens: 32000 });
  for (let attempt = 0; attempt < 2; attempt++) {
    let problem = "";
    try {
      const parsed = EditResponse.safeParse(extractJson(text));
      if (parsed.success) {
        const r = applyOps(doc, parsed.data.ops);
        if (r.applied > 0 || parsed.data.ops.length === 0) return { doc: enforceReadableTheme(r.doc), summary: parsed.data.summary, ops: parsed.data.ops, errors: r.errors };
        problem = r.errors.join("\n");
      } else problem = parsed.error.issues.slice(0, 6).map((i) => `${i.path.join(".")} : ${i.message}`).join("\n");
    } catch (e) {
      problem = e instanceof Error ? e.message : "JSON invalide";
    }
    if (attempt === 1) break;
    messages.push({ role: "assistant", content: text }, { role: "user", content: `Tes opérations n'ont pas pu être appliquées :\n${problem}\nCorrige et renvoie uniquement {"summary","ops"}.` });
    text = await callClaude({ system: editSystem(), messages, effort: "medium", maxTokens: 32000 });
  }
  throw new AIError("Les modifications proposées par l'IA n'ont pas pu être appliquées. Le site n'a pas été modifié.", "INVALID_OUTPUT");
}

/* --------------------------------------------------------------- relecture / auto-correction */

const ReviewResponse = z.object({
  summary: z.string(),
  issues: z.array(z.object({
    title: z.string(),
    detail: z.string().default(""),
    severity: z.enum(["haute", "moyenne", "basse"]).default("moyenne"),
  })).default([]),
  ops: z.array(OpSchema).default([]),
});
export type ReviewIssue = { title: string; detail: string; severity: "haute" | "moyenne" | "basse" };

function reviewSystem(): string {
  return `Tu es directeur artistique et relecteur d'une agence web. On te donne un site (SiteDoc JSON) que l'IA vient de générer. Analyse-le comme le ferait un professionnel attentif et détecte les problèmes CONCRETS, puis propose les corrections.

Cherche notamment :
- COULEURS GLOBALES DU THÈME (theme/colors) — c'est le plus visible, vérifie-le en PREMIER :
  · Le pied de page et les cartes utilisent "surface". Si "surface" est une couleur VIVE/saturée (rose, bleu, vert…), le texte devient illisible → corrige theme/colors/surface pour une couleur CLAIRE et douce (ex. crème très clair).
  · "bg" (fond général) doit être clair ; "text" doit être foncé ; "muted" (texte secondaire) doit rester lisible sur bg et surface. Vérifie le contraste bg/text, surface/text, surface/muted ; corrige si c'est faible.
  · "on-primary" (onPrimary) est le texte posé sur la couleur principale : il doit CONTRASTER fortement avec "primary" (souvent blanc/crème si primary est foncé). S'il est trop proche de primary, corrige-le (titres et boutons deviennent sinon invisibles).
  Pour corriger : {"op":"set","path":"theme/colors/surface","value":"#FBF6EC"} etc. Garde les couleurs de marque (primary) mais rends tout LISIBLE.
- Textes vides, de remplissage ou "à compléter" / placeholder laissés tels quels.
- Incohérences et répétitions (deux sections qui disent la même chose, titres génériques type "Titre principal", "Nos services" sans contenu réel).
- Logique : un bouton sans libellé, un appel à l'action qui renvoie nulle part, une section vide (galerie sans images, avis sans avis), un ordre de sections illogique.
- Lisibilité par section : si une section force une couleur (bg) peu lisible, ou un texte (fg) peu contrasté — corrige la couleur, pas le contenu. Préfère retirer un "bg"/"fg" douteux (op remove) pour revenir au réglage sûr.
- Fautes d'orthographe ou de français évidentes.
Priorité : signale et corrige d'abord les problèmes VISIBLES (couleurs, lisibilité, boutons invisibles, sections vides) avant les détails invisibles (SEO, alt).

Règles :
- Ne touche JAMAIS aux faits : prix, téléphone, email, adresse, horaires, nom. Sauf si c'est un placeholder évident ("0470 00 00 00", "à compléter", "exemple@…").
- Chaque correction = une opération ciblée (même format que l'éditeur). Préserve tout le reste.
${HONESTY}

Opérations : {"op":"set","path":"…","value":…} · {"op":"insert","path":"…liste","index":n,"value":…} · {"op":"remove","path":"…"} · {"op":"move","path":"…","to":n}. Chemins "/"-séparés, un segment = id/slug/index. Ex : "pages/home/sections/<id>/props/title", "pages/home/sections/<id>/bg".

Réponds UNIQUEMENT avec : {"summary":"bilan en 1-2 phrases","issues":[{"title":"problème court","detail":"explication + correction","severity":"haute|moyenne|basse"}],"ops":[…]}. Si rien à corriger, renvoie issues:[] et ops:[].`;
}

export async function reviewSiteWithAI(doc: SiteDoc): Promise<{ summary: string; issues: ReviewIssue[]; ops: Op[]; willApply: number }> {
  const messages: Anthropic.Beta.Messages.BetaMessageParam[] = [
    { role: "user", content: `Plan du site :\n${outline(doc)}\n\nDocument complet :\n${JSON.stringify(doc)}\n\nAnalyse ce site et propose les corrections.` },
  ];
  let text = await callClaude({ system: reviewSystem(), messages, effort: "medium", maxTokens: 32000 });
  for (let attempt = 0; attempt < 2; attempt++) {
    const parsed = ReviewResponse.safeParse(extractJson(text));
    if (parsed.success) {
      // Dry-run : on ne garde que les opérations réellement applicables.
      const r = applyOps(doc, parsed.data.ops);
      return { summary: parsed.data.summary, issues: parsed.data.issues, ops: parsed.data.ops, willApply: r.applied };
    }
    if (attempt === 1) break;
    messages.push({ role: "assistant", content: text }, { role: "user", content: `Format invalide. Renvoie uniquement {"summary","issues","ops"}.` });
    text = await callClaude({ system: reviewSystem(), messages, effort: "medium", maxTokens: 32000 });
  }
  throw new AIError("La relecture de l'IA est illisible. Réessayez.", "INVALID_OUTPUT");
}

/* --------------------------------------------------------------- SEO */

const SeoResponse = z.object({
  summary: z.string(),
  suggestions: z.array(z.object({ title: z.string(), detail: z.string(), priority: z.enum(["haute", "moyenne", "basse"]) })),
  ops: z.array(OpSchema).default([]),
});

export async function analyzeSeoWithAI(doc: SiteDoc, keywords: string): Promise<z.infer<typeof SeoResponse>> {
  const system = `Tu es consultant SEO local pour des commerces et artisans français. Analyse le site (SiteDoc JSON) et propose des améliorations concrètes : titres SEO, meta descriptions, structure H1/H2, contenu des pages de services, SEO local (ville, zone, Google Business Profile), textes alternatifs des images, maillage interne, données structurées.
Ne promets aucun classement. ${HONESTY}
Fournis aussi des opérations ciblées (même format que l'éditeur : {"op":"set","path":"pages/<slug>/seo/title","value":"…"}) pour les corrections sûres (titres, descriptions, alt, mots-clés). N'invente pas de contenu factuel.
Réponds UNIQUEMENT avec {"summary","suggestions":[{"title","detail","priority":"haute|moyenne|basse"}],"ops":[…]}.`;
  const text = await callClaude({ system, messages: [{ role: "user", content: `Mots-clés / zone visés : ${keywords || "(non précisés)"}\n\nPlan :\n${outline(doc)}\n\nSite :\n${JSON.stringify(doc)}` }], effort: "medium", maxTokens: 24000 });
  const parsed = SeoResponse.safeParse(extractJson(text));
  if (!parsed.success) throw new AIError("Analyse SEO de l'IA illisible. Réessayez.", "INVALID_OUTPUT");
  return parsed.data;
}

/* --------------------------------------------------------------- textes */

export async function writeTextWithAI(prompt: string): Promise<string> {
  const text = await callClaude({
    system: `Tu es rédacteur pour une agence web française. Rédige des textes professionnels, concrets et honnêtes pour des commerces locaux. ${HONESTY} Réponds uniquement avec le texte demandé, sans préambule.`,
    messages: [{ role: "user", content: prompt }],
    effort: "low",
    maxTokens: 4000,
  });
  return text.trim();
}

/* ------------------------------------------------------ décorateur intérieur */

const DecorResponse = z.object({
  roomType: z.string().default("Pièce"),
  current: z.string().default(""),
  concepts: z.array(z.object({
    name: z.string(),
    summary: z.string().default(""),
    palette: z.array(z.object({ hex: z.string(), name: z.string().default("") })).default([]),
    materials: z.array(z.string()).default([]),
    keyChanges: z.array(z.string()).default([]),
    furniture: z.array(z.string()).default([]),
    budget: z.string().default(""),
    stockQuery: z.string().default(""),
  })).min(1),
});
export type DecorIdeas = z.infer<typeof DecorResponse>;
export type DecorImage = { mediaType: string; data: string };

const decorSystem = () => `Tu es architecte d'intérieur et décorateur professionnel. On te montre une ou plusieurs photos d'une pièce réelle. Observe précisément ce qui est VISIBLE sur les photos (volume, lumière, sol, murs, menuiseries, mobilier existant, style actuel, défauts). Puis propose une rénovation / redécoration réaliste et inspirante.

Règles :
- Base-toi uniquement sur ce que montrent les photos et le contexte fourni ; n'invente pas d'éléments qu'on ne peut pas déduire.
- Propose EXACTEMENT 3 concepts distincts (styles différents), chacun cohérent et réalisable.
- Reste réaliste sur les budgets (fourchettes en euros) pour un particulier.
- Palettes : 4 à 5 couleurs par concept, en hexadécimal, avec un nom simple en français.
- "keyChanges" : 4 à 6 changements concrets et actionnables (peinture, sol, mobilier, éclairage, textiles…).
- "stockQuery" : 3 à 5 mots-clés EN ANGLAIS décrivant le rendu du concept, pour rechercher des photos d'inspiration (ex : "scandinavian living room warm wood").
- Écris en français clair, concret, sans jargon inutile.

Réponds UNIQUEMENT avec un JSON de la forme :
{"roomType":"…","current":"…","concepts":[{"name":"…","summary":"…","palette":[{"hex":"#RRGGBB","name":"…"}],"materials":["…"],"keyChanges":["…"],"furniture":["…"],"budget":"… €","stockQuery":"…"}]}`;

export async function decorateInterior(images: DecorImage[], ctx: { roomType?: string; budget?: string; style?: string; notes?: string }): Promise<DecorIdeas> {
  if (!images.length) throw new AIError("Ajoutez au moins une photo de la pièce.", "INVALID_OUTPUT");
  const ctxLines = [
    ctx.roomType ? `Type de pièce : ${ctx.roomType}` : "",
    ctx.budget ? `Budget visé : ${ctx.budget}` : "",
    ctx.style ? `Style souhaité : ${ctx.style}` : "",
    ctx.notes ? `Précisions du client : ${ctx.notes}` : "",
  ].filter(Boolean).join("\n") || "(aucune précision fournie)";
  const content: Anthropic.Beta.Messages.BetaMessageParam["content"] = [
    ...images.map((im) => ({ type: "image" as const, source: { type: "base64" as const, media_type: im.mediaType as "image/jpeg" | "image/png" | "image/webp" | "image/gif", data: im.data } })),
    { type: "text" as const, text: `Voici la/les photo(s) de la pièce.\n\nContexte :\n${ctxLines}\n\nPropose la rénovation au format JSON demandé.` },
  ];
  let text = await callClaude({ system: decorSystem(), messages: [{ role: "user", content }], effort: "high", maxTokens: 12000 });
  let parsed = DecorResponse.safeParse(extractJson(text));
  if (!parsed.success) {
    text = await callClaude({ system: decorSystem(), messages: [{ role: "user", content }], effort: "medium", maxTokens: 12000 });
    parsed = DecorResponse.safeParse(extractJson(text));
  }
  if (!parsed.success) throw new AIError("La réponse de l'IA était illisible. Réessayez.", "INVALID_OUTPUT");
  return { ...parsed.data, concepts: parsed.data.concepts.slice(0, 3) };
}
