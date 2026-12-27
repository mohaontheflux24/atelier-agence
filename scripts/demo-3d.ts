// Écrit une page de démonstration de chaque modèle 3D : npx tsx scripts/demo-3d.ts <dossier>
import { mkdirSync, writeFileSync, copyFileSync } from "fs";
import { generateLocalSite } from "../src/lib/site/generate-local";
import { renderPage } from "../src/lib/site/render";
import { applyProduct3d, MODELS_3D } from "../src/lib/site/product3d";
import { BriefSchema } from "../src/lib/brief";

const out = process.argv[2] ?? "demo-3d";
mkdirSync(`${out}/3d`, { recursive: true });
copyFileSync("public/3d/atelier3d.js", `${out}/3d/atelier3d.js`);
const names = { canape: ["Maison Test", "Mobilier sur mesure"], montre: ["Horloger Test", "Horlogerie"], flacon: ["Parfum Test", "Parfumerie"] };
for (const m of MODELS_3D) for (const amb of ["dark", "light"] as const) {
  const doc = generateLocalSite({ businessName: names[m][0], sector: names[m][1], siteType: "VITRINE_MULTI", pack: { slug: "business", name: "Business", maxPages: 5, features: [] }, options: [], brief: BriefSchema.parse({ description: "Entreprise fictive pour la démonstration.", phone: "06 00 00 00 00", city: "Lyon" }), photos: [], cinematic: true, cinematicAmbiance: amb });
  writeFileSync(`${out}/${m}-${amb}.html`, renderPage(applyProduct3d(doc, m), null, { mode: "export", pageHref: (s) => `/${s}`, formEndpoint: "/form" }));
}
