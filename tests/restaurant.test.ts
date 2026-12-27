import { describe, it, expect } from "vitest";
import { generateLocalSite, applyRestaurantImmersif } from "../src/lib/site/generate-local";
import { renderPage } from "../src/lib/site/render";
import { parseBrief } from "../src/lib/brief";

function restoDoc() {
  const brief = parseBrief({
    businessName: "Forno Vivo", description: "Pizzeria au feu de bois.", city: "Bruxelles", phone: "02 555 11 22",
    services: [
      { name: "Margherita", description: "San Marzano, mozzarella.", price: "12 €" },
      { name: "Burrata", description: "Tomates confites, burrata.", price: "16 €" },
      { name: "Diavola", description: "Salami piquant, miel.", price: "15 €" },
    ],
    features: ["Réservation"],
  });
  const base = generateLocalSite({
    businessName: "Forno Vivo", sector: "restaurant", siteType: "RESTAURANT",
    pack: { slug: "premium", name: "Premium", maxPages: 5, features: [] }, options: [], brief, photos: [], baseDoc: null,
  });
  return applyRestaurantImmersif(base);
}

describe("restaurant immersif", () => {
  it("applique le thème sombre cinématique", () => {
    const doc = restoDoc();
    expect(doc.theme.style).toBe("cinematic");
    expect(doc.theme.colors.bg.toLowerCase()).toBe("#0b0b0d");
  });

  it("crée une section menu immersif avec les plats", () => {
    const doc = restoDoc();
    const sec = doc.pages[0].sections.find((s) => s.type === "immersivemenu");
    expect(sec).toBeTruthy();
    const dishes = (sec!.props as { dishes: { name: string }[] }).dishes;
    expect(dishes.length).toBe(3);
    expect(dishes[0].name).toBe("Margherita");
  });

  it("supprime l'ancienne section menu classique", () => {
    const doc = restoDoc();
    expect(doc.pages[0].sections.some((s) => s.type === "menu")).toBe(false);
  });

  it("utilise le mode 'scène' (PIZZA MANIA) par défaut", () => {
    const doc = restoDoc();
    const sec = doc.pages[0].sections.find((s) => s.type === "immersivemenu");
    expect(sec!.variant).toBe("scene");
  });

  it("rend les scènes plein écran, le mot géant, les boutons et le panier", () => {
    const doc = restoDoc();
    const html = renderPage(doc, doc.pages[0].id, { mode: "preview", pageHref: (s) => `#${s}` });
    expect(html).toContain("data-imenu");
    expect(html).toContain("pscene");
    expect(html).toContain("pscene-word");
    expect(html).toContain("imenu-add");
    expect(html).toContain("Ajouter à la commande");
    expect(html).toContain("data-imenu-order");
    expect(html).toContain("imenu-confirm");
  });

  it("utilise les prestations comme 'plats' quand il n'y a pas de carte", () => {
    const brief = parseBrief({ businessName: "Studio X", description: "Agence web.", city: "Paris", services: [{ name: "Site vitrine", description: "Design et dev.", price: "900 €" }] });
    const base = generateLocalSite({
      businessName: "Studio X", sector: "autre", siteType: "VITRINE",
      pack: { slug: "essentiel", name: "Essentiel", maxPages: 3, features: [] }, options: [], brief, photos: [], baseDoc: null,
    });
    const doc = applyRestaurantImmersif(base);
    const sec = doc.pages[0].sections.find((s) => s.type === "immersivemenu");
    expect(sec).toBeTruthy();
    expect((sec!.props as { dishes: unknown[] }).dishes.length).toBeGreaterThan(0);
    expect(doc.theme.style).toBe("cinematic");
  });
});
