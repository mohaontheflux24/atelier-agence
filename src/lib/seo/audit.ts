import type { SiteDoc } from "../site/schema";

export type SeoStatus = "OK" | "WARN" | "MISSING";
export interface SeoCheck { key: string; label: string; status: SeoStatus; detail: string; page?: string }

const s = (v: unknown) => (typeof v === "string" ? v : "");

function words(doc: SiteDoc, pageIdx: number): number {
  const txt = JSON.stringify(doc.pages[pageIdx].sections.map((x) => x.props));
  return txt.replace(/"[a-zA-Z]+":/g, " ").replace(/https?:\/\/\S+/g, " ").split(/\s+/).filter((w) => /[a-zA-ZÀ-ÿ]{2,}/.test(w)).length;
}

/** Audit SEO automatique (sans IA), recalculé à chaque consultation. */
export function auditSite(doc: SiteDoc, ctx: { domain?: string; published?: boolean } = {}): SeoCheck[] {
  const out: SeoCheck[] = [];
  const city = doc.meta.city.toLowerCase();
  const indexable = doc.pages.filter((p) => !p.seo.noindex);

  for (const p of indexable) {
    const name = p.slug ? `/${p.slug}` : "Accueil";
    const t = p.seo.title.trim();
    out.push({ key: `title:${p.id}`, page: name, label: "Titre SEO", status: !t ? "MISSING" : t.length < 25 || t.length > 65 ? "WARN" : "OK", detail: !t ? "Aucun titre défini" : `${t.length} caractères${t.length > 65 ? " (trop long, > 65)" : t.length < 25 ? " (trop court)" : ""}` });
    const d = p.seo.description.trim();
    out.push({ key: `desc:${p.id}`, page: name, label: "Meta description", status: !d ? "MISSING" : d.length < 70 || d.length > 160 ? "WARN" : "OK", detail: !d ? "Aucune description" : `${d.length} caractères (idéal 120–155)` });
    const heroes = p.sections.filter((x) => x.type === "hero" && !x.hidden);
    out.push({ key: `h1:${p.id}`, page: name, label: "H1 unique", status: heroes.length === 1 && s(heroes[0].props.title) ? "OK" : heroes.length === 0 ? "MISSING" : "WARN", detail: heroes.length === 1 ? `« ${s(heroes[0].props.title).slice(0, 60)} »` : heroes.length === 0 ? "Aucun en-tête (H1) sur la page" : `${heroes.length} en-têtes : plusieurs H1` });
    const h2 = p.sections.filter((x) => s(x.props.title) && x.type !== "hero").length;
    out.push({ key: `h2:${p.id}`, page: name, label: "Structure H2/H3", status: h2 >= 2 ? "OK" : h2 === 1 ? "WARN" : "MISSING", detail: `${h2} section(s) titrée(s)` });
    const wc = words(doc, doc.pages.indexOf(p));
    out.push({ key: `content:${p.id}`, page: name, label: "Volume de contenu", status: wc >= 250 ? "OK" : wc >= 100 ? "WARN" : "MISSING", detail: `≈ ${wc} mots` });
    out.push({ key: `kw:${p.id}`, page: name, label: "Mots-clés", status: p.seo.keywords.length ? "OK" : "MISSING", detail: p.seo.keywords.join(", ") || "Aucun mot-clé" });
    if (p.slug && !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(p.slug)) out.push({ key: `url:${p.id}`, page: name, label: "URL", status: "WARN", detail: "Slug à simplifier (minuscules, tirets)" });
  }

  // Images / alt
  const images: { alt: string }[] = [];
  for (const p of doc.pages) for (const x of p.sections) {
    const pr = x.props as Record<string, unknown>;
    if (s(pr.image)) images.push({ alt: s(pr.imageAlt) || s(pr.title) });
    for (const k of ["images", "items", "members"]) if (Array.isArray(pr[k])) for (const it of pr[k] as Record<string, unknown>[]) { if (s(it?.src) || s(it?.image)) images.push({ alt: s(it.alt) || s(it.title) || s(it.name) }); }
  }
  const noAlt = images.filter((i) => !i.alt.trim()).length;
  out.push({ key: "alt", label: "Textes alternatifs des images", status: !images.length ? "MISSING" : noAlt ? "WARN" : "OK", detail: !images.length ? "Aucune image sur le site" : noAlt ? `${noAlt}/${images.length} image(s) sans texte alternatif` : `${images.length} image(s) décrites` });

  // Local
  const titlesWithCity = city ? indexable.filter((p) => p.seo.title.toLowerCase().includes(city)).length : 0;
  out.push({ key: "local", label: "SEO local (ville dans les titres)", status: !city ? "MISSING" : titlesWithCity ? "OK" : "WARN", detail: !city ? "Ville non renseignée" : `${titlesWithCity}/${indexable.length} page(s) mentionnent ${doc.meta.city}` });
  out.push({ key: "zone", label: "Zone d'intervention", status: doc.meta.areaServed.length ? "OK" : "WARN", detail: doc.meta.areaServed.length ? doc.meta.areaServed.slice(0, 6).join(", ") : "Non renseignée (utile pour les métiers qui se déplacent)" });
  const hasMap = doc.pages.some((p) => p.sections.some((x) => x.type === "contact" && x.props.showMap !== false)) && !!(doc.meta.address || doc.meta.city);
  out.push({ key: "maps", label: "Google Maps", status: hasMap ? "OK" : doc.meta.address ? "WARN" : "MISSING", detail: hasMap ? "Carte intégrée à la page contact" : doc.meta.address ? "Adresse connue mais carte non affichée" : "Adresse non renseignée" });
  const nap = [doc.meta.phone, doc.meta.address || doc.meta.city].filter(Boolean).length;
  out.push({ key: "schema", label: "Données structurées Schema.org", status: nap === 2 ? "OK" : nap === 1 ? "WARN" : "MISSING", detail: `${doc.meta.schemaType}${nap < 2 ? " — compléter téléphone et adresse" : " avec nom, téléphone, adresse, horaires"}` });
  out.push({ key: "hours", label: "Horaires", status: doc.meta.hours.length ? "OK" : "WARN", detail: doc.meta.hours.length ? `${doc.meta.hours.length} ligne(s)` : "Non renseignés" });
  const ogOk = indexable.some((p) => p.seo.ogImage || p.sections.some((x) => x.type === "hero" && s(x.props.image)));
  out.push({ key: "og", label: "Open Graph (partage réseaux)", status: ogOk ? "OK" : "WARN", detail: ogOk ? "Titre, description et image de partage" : "Pas d'image de partage (ajoutez une image au hero)" });
  out.push({ key: "sitemap", label: "Sitemap.xml", status: ctx.domain || doc.meta.siteUrl ? "OK" : "MISSING", detail: ctx.domain || doc.meta.siteUrl ? "Généré à la publication" : "Généré dès qu'un domaine est configuré" });
  out.push({ key: "robots", label: "Robots.txt", status: "OK", detail: "Généré à la publication" });
  out.push({ key: "index", label: "Indexation", status: ctx.published ? "OK" : "WARN", detail: ctx.published ? "Site publié et indexable (à soumettre dans Google Search Console)" : "Site non publié" });
  out.push({ key: "perf", label: "Performances", status: images.length > 30 ? "WARN" : "OK", detail: `HTML statique, CSS inline, chargement différé des images${images.length > 30 ? " — beaucoup d'images, pensez à les compresser" : ""}` });
  return out;
}

export function auditScore(checks: SeoCheck[]): number {
  if (!checks.length) return 0;
  const pts = checks.reduce((a, c) => a + (c.status === "OK" ? 1 : c.status === "WARN" ? 0.5 : 0), 0);
  return Math.round((pts / checks.length) * 100);
}
