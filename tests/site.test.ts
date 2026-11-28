import { describe, expect, it } from "vitest";
import { generateLocalSite } from "@/lib/site/generate-local";
import { renderPage, renderSiteFiles } from "@/lib/site/render";
import { applyOps } from "@/lib/site/patch";
import { parseSiteDoc } from "@/lib/site/schema";
import { BriefSchema } from "@/lib/brief";

const brief = BriefSchema.parse({
  description: "Barber shop au centre-ville. Coupes, dégradés et barbe.",
  services: [{ name: "Coupe homme", description: "Shampooing inclus", price: "20 €" }, { name: "Barbe", description: "", price: "12 €" }],
  hours: [{ day: "Mardi", hours: "9h – 19h" }],
  phone: "06 12 34 56 78", city: "Lyon", zone: "Lyon, Villeurbanne",
});
const gen = (slug: string, maxPages: number, sector = "barber", siteType = "VITRINE_MULTI") =>
  generateLocalSite({ businessName: "Atelier <Test>", sector, siteType, pack: { slug, name: slug, maxPages, features: [] }, options: [], brief, photos: [] });

describe("générateur structuré", () => {
  it("respecte les limites de pages du pack (hors mentions légales)", () => {
    expect(gen("starter", 1, "barber", "VITRINE_SIMPLE").pages.filter((p) => p.inNav).length).toBe(1);
    expect(gen("business", 5).pages.filter((p) => p.inNav).length).toBeLessThanOrEqual(5);
    expect(gen("premium", 8).pages.filter((p) => p.inNav).length).toBeLessThanOrEqual(8);
  });
  it("produit un document valide, des directions différentes par secteur", () => {
    const a = gen("business", 5, "barber");
    const b = gen("business", 5, "plombier");
    expect(() => parseSiteDoc(a)).not.toThrow();
    expect(a.theme.style).not.toBe(b.theme.style);
    expect(a.theme.colors.primary).not.toBe(b.theme.colors.primary);
  });
  it("n'invente pas d'avis clients", () => {
    const d = gen("premium", 8);
    const t = d.pages.flatMap((p) => p.sections).filter((s) => s.type === "testimonials");
    t.forEach((s) => expect((s.props.items as unknown[]).length).toBe(0));
    const html = renderPage(d, d.pages[0].id, { mode: "export", pageHref: (s) => `/${s}` });
    expect(html).not.toContain("Ils nous font confiance");
  });
  it("échappe le HTML et produit sitemap/robots", () => {
    const d = gen("business", 5);
    const html = renderPage(d, null, { mode: "export", pageHref: (s) => `/${s}` });
    expect(html).toContain("Atelier &lt;Test&gt;");
    expect(html).not.toContain("Atelier <Test>");
    expect(html).toContain('application/ld+json');
    const files = renderSiteFiles(d, { canonicalBase: "https://exemple.fr" });
    expect(files.map((f) => f.file)).toEqual(expect.arrayContaining(["index.html", "sitemap.xml", "robots.txt", "404.html"]));
  });
});

describe("modifications ciblées", () => {
  it("modifie uniquement la couleur demandée", () => {
    const d = gen("business", 5);
    const { doc, applied, errors } = applyOps(d, [{ op: "set", path: "theme/colors/primary", value: "#000000" }]);
    expect(errors).toEqual([]);
    expect(applied).toBe(1);
    expect(doc.theme.colors.primary).toBe("#000000");
    expect(doc.pages).toEqual(d.pages);
    expect(d.theme.colors.primary).not.toBe("#000000"); // original intact
  });
  it("adresse les sections par id et les pages par slug, ajoute une page", () => {
    const d = gen("business", 5);
    const hero = d.pages[0].sections[0];
    const r = applyOps(d, [
      { op: "set", path: `pages/home/sections/${hero.id}/props/title`, value: "Nouveau titre" },
      { op: "insert", path: "pages", value: { slug: "tarifs", title: "Tarifs", inNav: true, sections: [{ type: "pricing", variant: "table", props: { title: "Tarifs", groups: [] } }] } },
    ]);
    expect(r.errors).toEqual([]);
    expect(r.doc.pages[0].sections[0].props.title).toBe("Nouveau titre");
    expect(r.doc.pages.at(-1)!.slug).toBe("tarifs");
    expect(r.doc.pages.at(-1)!.sections[0].id).toBeTruthy();
  });
  it("rejette une modification qui rend le document invalide", () => {
    const d = gen("starter", 1);
    const r = applyOps(d, [{ op: "set", path: "theme/colors/primary", value: "rouge" }]);
    expect(r.applied).toBe(0);
    expect(r.doc).toBe(d);
  });
});
