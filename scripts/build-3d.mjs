// Compile le moteur 3D (src/3d) en un seul fichier servi tel quel et copié dans les sites exportés.
import { build } from "esbuild";
await build({ entryPoints: ["src/3d/moteur.js"], bundle: true, minify: true, format: "esm", target: "es2020", legalComments: "inline", outfile: "public/3d/atelier3d.js", logLevel: "info" });
