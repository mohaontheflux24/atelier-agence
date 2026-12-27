"use server";
import { assertAdmin } from "@/lib/auth";
import { run, type ActionResult } from "@/lib/action";
import { aiStatus, decorateInterior, type DecorIdeas, type DecorImage } from "@/lib/ai/claude";
import { stockConfigured, searchStock } from "@/lib/images/pexels";

const MAX_IMAGES = 4;
const MAX_DATA_CHARS = 8_000_000; // ~6 Mo en base64 par image

export type DecorResult = {
  ideas: DecorIdeas;
  /** Pour chaque concept (même ordre) : URLs d'images d'inspiration (Pexels), éventuellement vide. */
  moodboards: { preview: string; credit: string }[][];
  stock: boolean;
};

type DecorPayload = {
  images: DecorImage[];
  roomType?: string;
  budget?: string;
  style?: string;
  notes?: string;
};

export async function proposeDecor(payload: DecorPayload): Promise<ActionResult<DecorResult>> {
  return run<DecorResult>(async () => {
    await assertAdmin();
    if (!aiStatus().configured) return { ok: false, message: "IA non configurée : ajoutez ANTHROPIC_API_KEY dans les paramètres." };

    const images = (payload.images ?? []).slice(0, MAX_IMAGES).filter((im) => im && typeof im.data === "string" && im.data.length > 0);
    if (!images.length) return { ok: false, message: "Ajoutez au moins une photo de la pièce." };
    for (const im of images) {
      if (im.data.length > MAX_DATA_CHARS) return { ok: false, message: "Une photo est trop lourde. Réessayez (elles sont normalement réduites automatiquement)." };
      if (!/^image\/(jpeg|png|webp|gif)$/.test(im.mediaType)) im.mediaType = "image/jpeg";
    }

    const ideas = await decorateInterior(images, {
      roomType: payload.roomType?.trim() || undefined,
      budget: payload.budget?.trim() || undefined,
      style: payload.style?.trim() || undefined,
      notes: payload.notes?.trim() || undefined,
    });

    // Planches d'inspiration (photos libres de droits) par concept — best effort.
    const stock = stockConfigured();
    let moodboards: DecorResult["moodboards"] = ideas.concepts.map(() => []);
    if (stock) {
      moodboards = await Promise.all(
        ideas.concepts.map(async (c) => {
          const q = c.stockQuery || `${ideas.roomType} ${c.name}`;
          try {
            const photos = await searchStock(q, 6);
            return photos.slice(0, 4).map((p) => ({ preview: p.preview, credit: p.credit }));
          } catch {
            return [];
          }
        })
      );
    }

    return { ok: true, data: { ideas, moodboards, stock } };
  });
}
