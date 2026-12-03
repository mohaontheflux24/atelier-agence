/**
 * Vérification avant publication — contrôle DÉTERMINISTE (sans IA) du site.
 * Repère les problèmes concrets qui font « mauvais effet » chez le client :
 * images manquantes, sections vides, liens cassés, SEO incomplet, textes de
 * remplissage laissés tels quels. Instantané et gratuit.
 */
import type { SiteDoc, Section } from "./schema";

export type AuditSeverity = "haute" | "moyenne" | "basse";
export type AuditIssue = { title: string; detail: string; severity: AuditSeverity; pageId?: string; sectionId?: string };

const PLACEHOLDER_RE: RegExp[] = [
  /\[à compléter\]/i, /\bà compléter\b/i, /lorem ipsum/i, /^titre principal$/i, /^nos services$/i,
  /une phrase qui explique ce que vous faites/i, /description du service/i, /présentez l'entreprise/i,
  /explication courte/i, /décrivez ce détail/i, /^bloc html$/i, /exemple@/i, /0470 00 00 00/i,
  /\b00 00 00 00\b/, /votre texte ici/i, /remplacez ce texte/i,
];
const isPlaceholder = (s: string) => { const t = s.trim(); return !!t && PLACEHOLDER_RE.some((re) => re.test(t)); };

// Clés qui contiennent une URL/une image (à ne pas tester comme du texte).
const URLISH = new Set(["href", "image", "src", "logo", "logoText", "favicon", "ogImage", "before", "after", "externalUrl", "icon", "anchor"]);

function walk(node: unknown, visit: (key: string, val: string) => void, key = ""): void {
  if (typeof node === "string") { visit(key, node); return; }
  if (Array.isArray(node)) { node.forEach((n) => walk(n, visit, key)); return; }
  if (node && typeof node === "object") for (const [k, v] of Object.entries(node)) walk(v, visit, k);
}

const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const str = (v: unknown): string => (typeof v === "string" ? v : "");
const nonEmptyImages = (v: unknown) => arr(v).filter((it) => it && typeof it === "object" && str((it as Record<string, unknown>).src).trim()).length;

/** Problèmes de contenu d'une section (vide, image manquante). */
function sectionIssues(s: Section, pageTitle: string): Omit<AuditIssue, "pageId">[] {
  const p = s.props as Record<string, unknown>;
  const out: Omit<AuditIssue, "pageId">[] = [];
  const emptyArr = (key: string, label: string, sev: AuditSeverity = "haute") => {
    if (arr(p[key]).length === 0) out.push({ title: `${label} vide`, detail: `La section « ${label} » (page ${pageTitle}) n'a aucun élément. Ajoutez-en ou masquez la section.`, severity: sev, sectionId: s.id });
  };
  switch (s.type) {
    case "gallery":
      if (nonEmptyImages(p.images) === 0) out.push({ title: "Galerie sans photo", detail: `La galerie (page ${pageTitle}) ne contient aucune image. Ajoutez des photos via l'onglet Images.`, severity: "haute", sectionId: s.id });
      break;
    case "image":
      if (!str(p.image).trim()) out.push({ title: "Grande image sans photo", detail: `La section « Grande image » (page ${pageTitle}) n'a pas d'image. Choisissez-en une.`, severity: "haute", sectionId: s.id });
      break;
    case "compare":
      arr(p.items).forEach((it, i) => { const o = (it ?? {}) as Record<string, unknown>; if (!str(o.before).trim() || !str(o.after).trim()) out.push({ title: "Avant/après incomplet", detail: `Un avant/après (page ${pageTitle}, élément ${i + 1}) n'a pas ses deux photos.`, severity: "haute", sectionId: s.id }); });
      break;
    case "services": emptyArr("items", "Services"); break;
    case "features": emptyArr("items", "Points forts", "moyenne"); break;
    case "faq": emptyArr("items", "FAQ", "moyenne"); break;
    case "pricing":
      if (arr(p.groups).every((g) => arr((g as Record<string, unknown>)?.items).length === 0)) out.push({ title: "Tarifs vides", detail: `La grille de tarifs (page ${pageTitle}) n'a aucune ligne.`, severity: "moyenne", sectionId: s.id });
      break;
    case "menu":
      if (arr(p.categories).every((g) => arr((g as Record<string, unknown>)?.items).length === 0)) out.push({ title: "Carte vide", detail: `La carte/menu (page ${pageTitle}) n'a aucun plat.`, severity: "moyenne", sectionId: s.id });
      break;
    case "team": emptyArr("members", "Équipe", "basse"); break;
    case "about":
      if (!str(p.image).trim()) out.push({ title: "« À propos » sans photo", detail: `La section « À propos » (page ${pageTitle}) gagnerait à avoir une photo.`, severity: "basse", sectionId: s.id });
      break;
  }
  return out;
}

/**
 * Analyse complète du site. Renvoie la liste des problèmes, triés par gravité
 * (haute → basse). Une liste vide = le site est prêt à être publié.
 */
export function auditSite(doc: SiteDoc): AuditIssue[] {
  const issues: AuditIssue[] = [];
  const slugs = new Set(doc.pages.map((p) => p.slug)); // "" = accueil

  for (const page of doc.pages) {
    const where = { pageId: page.id };
    // SEO (hors pages noindex type mentions légales)
    if (!page.seo.noindex) {
      if (!page.seo.title.trim()) issues.push({ ...where, title: "Titre SEO manquant", detail: `La page « ${page.title} » n'a pas de titre SEO (affiché dans Google et l'onglet du navigateur).`, severity: "moyenne" });
      if (!page.seo.description.trim()) issues.push({ ...where, title: "Description SEO manquante", detail: `La page « ${page.title} » n'a pas de méta-description (le résumé sous le lien dans Google).`, severity: "basse" });
    }
    const visible = page.sections.filter((s) => !s.hidden);
    if (visible.length === 0) issues.push({ ...where, title: "Page vide", detail: `La page « ${page.title} » n'a aucune section visible.`, severity: "haute" });

    for (const s of visible) {
      // Contenu / images
      for (const it of sectionIssues(s, page.title)) issues.push({ ...where, ...it });
      // Liens & textes de remplissage
      walk(s.props, (key, val) => {
        if (key === "href") {
          const v = val.trim();
          if (v.startsWith("page:")) { const slug = v.slice(5); if (!slugs.has(slug)) issues.push({ ...where, sectionId: s.id, title: "Lien cassé", detail: `Un bouton pointe vers une page inexistante (« ${v} ») dans « ${page.title} ».`, severity: "haute" }); }
        } else if (!URLISH.has(key) && isPlaceholder(val)) {
          issues.push({ ...where, sectionId: s.id, title: "Texte à compléter", detail: `Un texte de remplissage subsiste dans « ${page.title} » : « ${val.trim().slice(0, 50)} ».`, severity: "moyenne" });
        }
      });
    }
  }

  // Liens du menu / pied de page
  const checkCta = (cta: { label: string; href: string } | null, label: string) => {
    if (!cta) return;
    if (cta.href.startsWith("page:") && !slugs.has(cta.href.slice(5))) issues.push({ title: "Lien cassé", detail: `Le ${label} pointe vers une page inexistante (« ${cta.href} »).`, severity: "haute" });
    if (!cta.label.trim()) issues.push({ title: "Bouton sans texte", detail: `Le ${label} n'a pas de libellé.`, severity: "moyenne" });
  };
  checkCta(doc.nav.cta, "bouton du menu");
  checkCta(doc.footer.cta, "bouton du pied de page");

  // Coordonnées de base
  if (!doc.meta.phone.trim() && !doc.meta.email.trim()) issues.push({ title: "Aucun moyen de contact", detail: "Le site n'a ni téléphone ni email dans ses informations — le client ne pourra pas être joint.", severity: "haute" });

  const rank: Record<AuditSeverity, number> = { haute: 0, moyenne: 1, basse: 2 };
  return issues.sort((a, b) => rank[a.severity] - rank[b.severity]);
}
