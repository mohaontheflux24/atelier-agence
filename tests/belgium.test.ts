import { describe, expect, it } from "vitest";
import { findPreset } from "@/lib/site/presets";
import { generateLocalSite } from "@/lib/site/generate-local";
import { renderPage } from "@/lib/site/render";
import { parseSiteDoc } from "@/lib/site/schema";
import { BriefSchema } from "@/lib/brief";

const metiers = ["couvreur", "façadier", "plafonneur", "terrassier", "électricien", "carreleur", "menuisier", "entreprise de rénovation", "chauffagiste", "plombier"];

describe("métiers du bâtiment (Belgique francophone)", () => {
  it("chaque métier produit un site valide, orienté devis/zone/réalisations", () => {
    for (const m of metiers) {
      const p = findPreset(m);
      expect(["artisan", "chauffage", "plomberie"]).toContain(p.key);
      const doc = generateLocalSite({
        businessName: `Test ${m}`, sector: m, siteType: "QUOTE",
        pack: { slug: "business", name: "Business", maxPages: 5, features: [] }, options: [],
        brief: BriefSchema.parse({ description: `Entreprise de ${m} à Liège.`, city: "Liège", phone: "04 00 00 00 00", zone: "Liège, Namur, Huy", services: [{ name: "Prestation", description: "", price: "" }] }),
        photos: [],
      });
      expect(() => parseSiteDoc(doc)).not.toThrow();
      const types = doc.pages.flatMap((pg) => pg.sections.map((x) => x.type));
      expect(types).toContain("quote"); // formulaire de devis
      const html = renderPage(doc, null, { mode: "export", pageHref: (x) => `/${x}` });
      expect(html).toContain("Liège");
      expect(html).toMatch(/viewport/);
    }
  });
});
