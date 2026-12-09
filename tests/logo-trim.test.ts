import { describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
vi.mock("@/lib/db", () => ({ db: {} }));
import sharp from "sharp";
import { trimLogo } from "@/lib/storage";

describe("recadrage automatique du logo", () => {
  it("retire les grandes marges vides d'un logo", async () => {
    // Toile 1536×1024 transparente avec un logo 400×120 au centre (cas typique d'un logo généré par IA).
    const logo = await sharp({ create: { width: 400, height: 120, channels: 4, background: { r: 200, g: 16, b: 46, alpha: 1 } } }).png().toBuffer();
    const canvas = await sharp({ create: { width: 1536, height: 1024, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
      .composite([{ input: logo, left: 568, top: 452 }]).png().toBuffer();
    const out = await trimLogo(canvas, "image/png");
    const m = await sharp(out).metadata();
    expect(m.width).toBe(400);
    expect(m.height).toBe(120);
  });
  it("laisse intact un logo déjà serré ou un fichier non image", async () => {
    const tight = await sharp({ create: { width: 300, height: 100, channels: 3, background: { r: 10, g: 10, b: 10 } } }).png().toBuffer();
    expect(await trimLogo(tight, "image/png")).toBe(tight);
    const svg = Buffer.from("<svg/>");
    expect(await trimLogo(svg, "image/svg+xml")).toBe(svg);
  });
});
