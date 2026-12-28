import { describe, it, expect } from "vitest";
import { generateLocalSite, applyRenovationJourney } from "../src/lib/site/generate-local";
import { renderPage } from "../src/lib/site/render";
import { parseBrief } from "../src/lib/brief";

function renoDoc() {
  const brief = parseBrief({
    businessName: "Réno Pro", description: "Rénovation tous corps de métier de A à Z.", city: "Bruxelles", phone: "02 555 00 11",
    services: [{ name: "Carrelage", description: "Pose grand format.", price: "" }, { name: "Peinture", description: "Murs et plafonds.", price: "" }],
    features: ["Réservation"],
  });
  const base = generateLocalSite({
    businessName: "Réno Pro", sector: "batiment", siteType: "VITRINE",
    pack: { slug: "premium", name: "Premium", maxPages: 5, features: [] }, options: [], brief, photos: [], baseDoc: null,
  });
  return applyRenovationJourney(base);
}

describe("rénovation immersive (parcours)", () => {
  it("insère une section parcours avec des étapes", () => {
    const doc = renoDoc();
    const sec = doc.pages[0].sections.find((s) => s.type === "journey");
    expect(sec).toBeTruthy();
    const steps = (sec!.props as { steps: { title: string }[] }).steps;
    expect(steps.length).toBe(6);
    expect(steps[0].title).toContain("Avant");
  });

  it("rend le visuel collant, les étapes et le badge", () => {
    const doc = renoDoc();
    const html = renderPage(doc, doc.pages[0].id, { mode: "preview", pageHref: (s) => `#${s}` });
    expect(html).toContain("data-journey");
    expect(html).toContain("jrny-img");
    expect(html).toContain("jrny-step");
    expect(html).toContain("jrny-badge");
  });

  it("est idempotent (pas de double parcours)", () => {
    const doc = applyRenovationJourney(renoDoc());
    expect(doc.pages[0].sections.filter((s) => s.type === "journey").length).toBe(1);
  });
});
