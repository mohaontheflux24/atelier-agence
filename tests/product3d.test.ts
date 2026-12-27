import { describe, expect, it, vi } from "vitest";
import { generateLocalSite } from "@/lib/site/generate-local";
import { renderPage } from "@/lib/site/render";
import { applyProduct3d, modelForSector, MODELS_3D, product3dDefaults, switchModel3d, TARGETS } from "@/lib/site/product3d";
import { ENGINE_3D } from "@/lib/site/product3d-render";
import { defaultSection, parseSiteDoc } from "@/lib/site/schema";
import { buildDeploymentFiles } from "@/lib/deploy/vercel";
import { BriefSchema } from "@/lib/brief";

vi.mock("server-only", () => ({}));

const base = () => generateLocalSite({ businessName: "Maison </script> Test", sector: "Mobilier", siteType: "VITRINE_MULTI", pack: { slug: "business", name: "Business", maxPages: 5, features: [] }, options: [], brief: BriefSchema.parse({ description: "Canapés.", phone: "06 12 34 56 78", city: "Lyon" }), photos: [], cinematic: true });
const o = { mode: "export" as const, pageHref: (s: string) => `/${s}` };

describe("produit 3D interactif", () => {
  it("ouvre l'accueil à la place du hero, avec un seul h1, et reste valide", () => {
    const d = applyProduct3d(base(), "canape");
    expect(() => parseSiteDoc(d)).not.toThrow();
    const types = d.pages[0].sections.map((s) => s.type);
    expect(types[0]).toBe("product3d");
    expect(types).not.toContain("hero");
    expect(types).not.toContain("showcase");
    const html = renderPage(d, d.pages[0].id, { ...o, formEndpoint: "https://x/form" });
    expect(html.match(/<h1/g)?.length).toBe(1);
    expect(html).toContain(ENGINE_3D);
    expect(html).toContain('name="configuration"');
    expect(html).toContain("https://wa.me/33612345678");
    expect(applyProduct3d(d, "montre")).toBe(d); // idempotent
  });
  it("ne charge pas le moteur sur les pages sans 3D", () => {
    const d = applyProduct3d(base(), "canape");
    expect(renderPage(d, d.pages[1].id, o)).not.toContain(ENGINE_3D);
  });
  it("neutralise le contenu dangereux dans les réglages", () => {
    const d = applyProduct3d(base(), "canape");
    d.pages[0].sections[0].props.materials = [{ name: "</script><img onerror=x>", color: "#112233" }, { name: "Piège", color: "red;background:url(x)" }];
    const html = renderPage(d, null, o);
    const cfg = html.match(/data-p3-cfg>(.*?)<\/script>/)![1];
    expect(JSON.parse(cfg).materials).toHaveLength(1);
    expect(html).not.toContain("<img onerror");
    expect(html).not.toContain("url(x)");
  });
  it("tient avec des props vides, pour chaque modèle", () => {
    for (const m of MODELS_3D) {
      const d = applyProduct3d(base(), m);
      d.pages[0].sections[0].props = {};
      expect(renderPage(d, null, o)).toContain("data-p3d");
      for (const p of product3dDefaults(m).points as { target: string }[]) expect(TARGETS[m]).toHaveProperty(p.target);
      expect((product3dDefaults(m).materials as { price: string }[]).every((x) => x.price === "")).toBe(true);
    }
    expect(defaultSection("product3d").variant).toBe("canape");
  });
  it("conserve les textes personnalisés au changement de modèle", () => {
    const p = { ...product3dDefaults("canape"), title: "Mon titre" };
    const q = switchModel3d(p, "canape", "montre");
    expect(q.title).toBe("Mon titre");
    expect(q.configTitle).toBe(product3dDefaults("montre").configTitle);
    expect(q.materials).toEqual(product3dDefaults("montre").materials);
  });
  it("choisit le modèle selon le métier", () => {
    expect(modelForSector("Horlogerie")).toBe("montre");
    expect(modelForSector("Institut de beauté")).toBe("flacon");
    expect(modelForSector("Mobilier")).toBe("canape");
  });
  it("embarque le moteur dans le site publié, une seule fois, et seulement s'il sert", async () => {
    const withIt = await buildDeploymentFiles(applyProduct3d(base(), "canape"), {});
    expect(withIt.filter((f) => f.file === "3d/atelier3d.js")).toHaveLength(1);
    expect((await buildDeploymentFiles(base(), {})).some((f) => f.file.startsWith("3d/"))).toBe(false);
  });
});
