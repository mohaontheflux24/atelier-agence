import type { SiteDoc, Section } from "./schema";

/**
 * Section « Produit 3D interactif » : contenus par défaut de chaque modèle.
 * La variante de la section choisit le modèle ; le moteur est dans src/3d.
 * Les textes par défaut restent neutres : ni prix, ni promesse à la place du client.
 */
export const MODELS_3D = ["canape", "montre", "flacon"] as const;
export type Model3d = (typeof MODELS_3D)[number];
export const MODEL_3D_LABELS: Record<Model3d, string> = { canape: "Canapé", montre: "Montre", flacon: "Flacon de parfum" };
export const isModel3d = (v: unknown): v is Model3d => (MODELS_3D as readonly unknown[]).includes(v);

export const FINISHES: Record<string, string> = { boucle: "Bouclette", lin: "Lin tissé", velours: "Velours", cuir: "Cuir" };
/** Zones du produit sur lesquelles un point à toucher peut être posé. */
export const TARGETS: Record<Model3d, Record<string, string>> = {
  canape: { assise: "Assise", dossier: "Dossier", accoudoir: "Accoudoir", pied: "Piètement", coussin: "Coussin" },
  montre: { cadran: "Cadran", lune: "Phase de lune", lunette: "Lunette", couronne: "Couronne", bracelet: "Bracelet" },
  flacon: { bouchon: "Bouchon", bague: "Bague", etiquette: "Étiquette", parfum: "Parfum" },
};

type Props = Record<string, unknown>;
const mat = (name: string, color: string, finish = "") => ({ name, color, ...(finish ? { finish } : {}), price: "" });
const pt = (target: string, title: string, text: string) => ({ target, title, text });

const BY_MODEL: Record<Model3d, Props> = {
  canape: {
    title: "Un canapé fait pour votre salon", subtitle: "Faites défiler pour l'ouvrir, puis choisissez son tissu.",
    detailTitle: "Un tissu qui se voit de près", detailText: "La matière, la couture gansée et le galbe des coussins font la différence dès le premier regard.",
    insideTitle: "Tout ce qu'on ne voit pas", insideText: "Une structure en bois, des sangles, une mousse épaisse : le confort se construit couche par couche.",
    layers: ["Piètement", "Structure en bois", "Sangles", "Mousse", "Assises", "Dossier et accoudoirs", "Coussins"],
    configTitle: "Choisissez votre tissu",
    materials: [mat("Bouclette écrue", "#e6ddcf", "boucle"), mat("Lin sable", "#c2ab8b", "lin"), mat("Velours olive", "#5d6440", "velours"), mat("Velours terracotta", "#a5512f", "velours"), mat("Cuir cognac", "#8a4a24", "cuir")],
    points: [pt("assise", "L'assise", "Mousse et housse rembourrée, avec une couture gansée sur tout le tour."), pt("accoudoir", "Les accoudoirs", "Larges et arrondis, on peut s'y appuyer ou y poser la tête."), pt("pied", "Le piètement", "Un socle en bois, légèrement en retrait, qui allège la silhouette.")],
  },
  montre: {
    title: "Une montre, pièce par pièce", subtitle: "Faites défiler pour l'ouvrir, puis choisissez son cadran.",
    detailTitle: "Le détail avant tout", detailText: "Index appliqués, aiguilles facettées et phase de lune : chaque pièce accroche la lumière.",
    insideTitle: "Le mécanisme à découvert", insideText: "Du verre au fond de boîte, chaque élément a sa place et sa fonction.",
    layers: ["Verre", "Lunette", "Aiguilles", "Cadran", "Phase de lune", "Mouvement", "Boîte", "Fond"],
    configTitle: "Choisissez votre cadran",
    materials: [mat("Bleu nuit", "#24508a"), mat("Vert sapin", "#1f6b4c"), mat("Bordeaux", "#7d2434"), mat("Gris ardoise", "#5c636b")],
    points: [pt("cadran", "Le cadran", "Un brossage soleil dont le reflet tourne avec la lumière."), pt("lune", "La phase de lune", "Un disque qui suit le cycle lunaire dans son guichet."), pt("couronne", "La couronne", "Cannelée, pour remonter et régler la montre facilement.")],
  },
  flacon: {
    title: "Un parfum, un objet", subtitle: "Faites défiler pour l'ouvrir, puis choisissez votre version.",
    detailTitle: "Le geste commence ici", detailText: "Un bouchon poli, une bague dorée, un verre épais que l'on a envie de prendre en main.",
    insideTitle: "Six pièces, un seul geste", insideText: "Du verre au bouchon, tout s'emboîte avec précision.",
    layers: ["Verre", "Parfum", "Tube", "Vaporisateur", "Bague", "Bouchon"],
    configTitle: "Choisissez votre version",
    materials: [mat("Ambre", "#c9782c"), mat("Rose", "#d98a92"), mat("Vert figuier", "#7d9a56"), mat("Bleu nuit", "#2d4a78")],
    points: [pt("bouchon", "Le bouchon", "Laqué et poli, dans la teinte de la version choisie."), pt("etiquette", "L'étiquette", "Votre nom, marqué à chaud sur le verre."), pt("parfum", "Le parfum", "La teinte du jus change avec la version.")],
  },
};

export function product3dDefaults(model: Model3d): Props {
  return structuredClone({
    eyebrow: "", ...BY_MODEL[model], showForm: true, showWhatsapp: true,
    formTitle: "Recevoir un devis", formText: "Votre choix est déjà joint à la demande. Laissez vos coordonnées, nous revenons vers vous.",
  });
}

/** Change de modèle : les textes déjà personnalisés sont conservés, les autres suivent le nouveau modèle. */
export function switchModel3d(props: Props, from: Model3d, to: Model3d): Props {
  const a = product3dDefaults(from), b = product3dDefaults(to), out = { ...props };
  const technical = new Set(["layers", "materials", "points"]); // propres au modèle : ne se transposent pas
  for (const k of Object.keys(b)) if (technical.has(k) || !(k in props) || JSON.stringify(props[k]) === JSON.stringify(a[k])) out[k] = b[k];
  return out;
}

/** Modèle le plus proche du métier du client. */
export function modelForSector(sector: string): Model3d {
  const s = sector.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  if (/montre|horlog|bijou|joaill/.test(s)) return "montre";
  if (/parfum|cosmet|beaute|institut|spa\b|coiff|barb|onglerie/.test(s)) return "flacon";
  return "canape";
}

/** Site 3D : la section 3D ouvre l'accueil, à la place du hero (dont elle reprend les textes) et de la section immersive. */
export function applyProduct3d(doc: SiteDoc, model: Model3d): SiteDoc {
  const i = Math.max(0, doc.pages.findIndex((p) => p.slug === ""));
  const home = doc.pages[i];
  if (!home || home.sections.some((s) => s.type === "product3d")) return doc;
  const hero = home.sections.find((s) => s.type === "hero");
  const props = product3dDefaults(model);
  for (const k of ["eyebrow", "title"]) if (typeof hero?.props[k] === "string" && hero.props[k]) props[k] = hero.props[k];
  let id = "produit3d";
  while (home.sections.some((s) => s.id === id)) id += "x";
  const sec: Section = { id, type: "product3d", variant: model, props };
  const sections = [sec, ...home.sections.filter((s) => s !== hero && s.type !== "showcase")];
  return { ...doc, pages: doc.pages.map((p, j) => (j === i ? { ...p, sections } : p)) };
}
