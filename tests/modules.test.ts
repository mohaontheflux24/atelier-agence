import { describe, expect, it } from "vitest";
import { buildQuestions, mergeAnswersIntoBrief } from "@/lib/intake/questions";
import { BriefSchema } from "@/lib/brief";
import { auditSite, auditScore } from "@/lib/seo/audit";
import { generateLocalSite } from "@/lib/site/generate-local";
import { reviewLinkFromPlaceId } from "@/lib/gbp";
import { zip } from "@/lib/zip";

describe("formulaire de collecte", () => {
  it("adapte les questions au secteur", () => {
    const resto = buildQuestions("Pizzeria").questions.map((q) => q.id);
    const barber = buildQuestions("Barber").questions.map((q) => q.id);
    const artisan = buildQuestions("Menuisier").questions.map((q) => q.id);
    expect(resto).toContain("menu");
    expect(resto).toContain("allergens");
    expect(barber).toContain("team");
    expect(barber).toContain("bookingUrl");
    expect(artisan).toContain("zone");
    expect(artisan).toContain("certifs");
  });
  it("importe les réponses dans le brief sans écraser par du vide", () => {
    const { questions } = buildQuestions("Barber");
    const brief = BriefSchema.parse({ description: "ancienne", phone: "0102030405" });
    const b = mergeAnswersIntoBrief(brief, questions, { description: "Nouvelle description", phone: "", services: "Coupe | | 20 €", hours: "Mardi : 9h-19h", instagram: "https://instagram.com/x", features: ["Bouton WhatsApp"] });
    expect(b.description).toBe("Nouvelle description");
    expect(b.phone).toBe("0102030405");
    expect(b.services[0]).toEqual({ name: "Coupe", description: "", price: "20 €" });
    expect(b.hours[0]).toEqual({ day: "Mardi", hours: "9h-19h" });
    expect(b.socials.instagram).toBe("https://instagram.com/x");
    expect(b.features).toContain("Bouton WhatsApp");
  });
});

describe("SEO et Google", () => {
  it("audit : statuts et score", () => {
    const d = generateLocalSite({ businessName: "Test", sector: "plombier", siteType: "VITRINE_MULTI", pack: { slug: "business", name: "B", maxPages: 5, features: [] }, options: [], brief: BriefSchema.parse({ city: "Lyon", phone: "06", address: "1 rue" }), photos: [] });
    const checks = auditSite(d, {});
    expect(checks.some((c) => c.status === "OK")).toBe(true);
    expect(checks.find((c) => c.key === "sitemap")?.status).toBe("MISSING");
    expect(auditSite(d, { domain: "x.fr" }).find((c) => c.key === "sitemap")?.status).toBe("OK");
    const s = auditScore(checks);
    expect(s).toBeGreaterThan(0);
    expect(s).toBeLessThanOrEqual(100);
  });
  it("lien d'avis Google depuis un Place ID", () => {
    expect(reviewLinkFromPlaceId("ChIJabc")).toBe("https://search.google.com/local/writereview?placeid=ChIJabc");
  });
});

describe("export ZIP", () => {
  it("produit une archive valide", () => {
    const z = zip([{ name: "index.html", data: Buffer.from("<h1>ok</h1>") }]);
    expect(z.subarray(0, 2).toString()).toBe("PK");
    expect(z.readUInt32LE(z.length - 22)).toBe(0x06054b50);
  });
});
