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

import { siteCountry, waHref, fullAddress } from "@/lib/site/render";

describe("coordonnées belges", () => {
  const m = { address: "Rue des Moissons 3, 1210 Saint-Josse-ten-Noode", postalCode: "1210", city: "Bruxelles", phone: "0488 34 34 30" };
  it("déduit la Belgique et le bon indicatif WhatsApp", () => {
    expect(siteCountry(m)).toBe("BE");
    expect(waHref("0488 34 34 30", "BE")).toBe("https://wa.me/32488343430");
    expect(waHref("06 12 34 56 78", "FR")).toBe("https://wa.me/33612345678");
    expect(waHref("+32 488 34 34 30", "BE")).toBe("https://wa.me/32488343430");
    expect(siteCountry({ postalCode: "75011", city: "Paris" })).toBe("FR");
  });
  it("ne répète pas le code postal déjà présent dans l'adresse", () => {
    expect(fullAddress(m)).toBe("Rue des Moissons 3, 1210 Saint-Josse-ten-Noode");
    expect(fullAddress({ address: "Rue Neuve 5", postalCode: "4000", city: "Liège" })).toBe("Rue Neuve 5, 4000 Liège");
  });
});
