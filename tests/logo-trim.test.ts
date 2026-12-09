import { describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
vi.mock("@/lib/db", () => ({ db: {} }));
import sharp from "sharp";
import { trimLogo } from "@/lib/storage";

// Logo « chrome » typique d'une image IA : ovale métallisé gris + texte rouge, sur grande toile à fond gris uni.
const svgLogo = (bg: string) => Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="1536" height="1024">
  <rect width="1536" height="1024" fill="${bg}"/>
  <defs><linearGradient id="c" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f4f4f4"/><stop offset=".5" stop-color="#7a7a7a"/><stop offset="1" stop-color="#d8d8d8"/></linearGradient></defs>
  <ellipse cx="768" cy="512" rx="420" ry="170" fill="url(#c)" stroke="#333" stroke-width="10"/>
  <text x="768" y="545" font-size="120" font-family="sans-serif" font-weight="900" text-anchor="middle" fill="#C8102E">VYAS</text>
</svg>`);

describe("nettoyage automatique du logo", () => {
  it("rend transparent un fond gris uni et recadre sur le logo, sans trouer le chrome", async () => {
    const src = await sharp(svgLogo("#a3a3a3")).png().toBuffer();
    const out = await trimLogo(src, "image/png");
    const m = await sharp(out).metadata();
    expect(m.hasAlpha).toBe(true);
    expect(m.width).toBeLessThan(900);
    expect(m.width).toBeGreaterThan(820);
    const { data, info } = await sharp(out).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    const a = (x: number, y: number) => data[(y * info.width + x) * 4 + 3];
    expect(a(0, 0)).toBe(0); // coin : fond retiré
    expect(a(Math.round(info.width / 2), Math.round(info.height * 0.5))).toBe(255); // centre de l'ovale (gris chrome) conservé
  });
  it("fonctionne aussi avec un fond blanc (JPEG)", async () => {
    const src = await sharp(svgLogo("#ffffff")).jpeg().toBuffer();
    const out = await trimLogo(src, "image/jpeg");
    const m = await sharp(out).metadata();
    expect(m.format).toBe("png");
    expect(m.width).toBeLessThan(900);
  });
  it("laisse intact un logo déjà propre ou un fichier non image", async () => {
    const clean = await sharp({ create: { width: 300, height: 100, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
      .composite([{ input: await sharp({ create: { width: 300, height: 100, channels: 4, background: { r: 200, g: 16, b: 46, alpha: 1 } } }).png().toBuffer() }]).png().toBuffer();
    expect(await trimLogo(clean, "image/png")).toBe(clean);
    const svg = Buffer.from("<svg/>");
    expect(await trimLogo(svg, "image/svg+xml")).toBe(svg);
  });
});
