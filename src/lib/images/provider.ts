import "server-only";

/**
 * Génération d'images IA — architecture à fournisseurs.
 * Fournisseur implémenté : OpenAI Images (gpt-image-1) via OPENAI_API_KEY.
 * Aucune image n'est simulée : sans clé, la fonction renvoie une erreur explicite.
 */

export class ImageGenError extends Error {
  constructor(message: string, public code: "NOT_CONFIGURED" | "API" | "INVALID") { super(message); }
}

export interface GeneratedImage { data: Buffer; mime: string; revisedPrompt?: string }
export type ImageSize = "1024x1024" | "1536x1024" | "1024x1536";

export interface ImageProvider {
  name: string;
  generate(prompt: string, opts: { size: ImageSize; n: number }): Promise<GeneratedImage[]>;
  edit(image: { data: Buffer; mime: string }, prompt: string, opts: { size: ImageSize }): Promise<GeneratedImage[]>;
}

class OpenAIImages implements ImageProvider {
  name = "openai";
  constructor(private key: string, private model = process.env.OPENAI_IMAGE_MODEL || "gpt-image-1") {}

  private async parse(res: Response): Promise<GeneratedImage[]> {
    const json = (await res.json().catch(() => null)) as { data?: { b64_json?: string; revised_prompt?: string }[]; error?: { message?: string } } | null;
    if (!res.ok) throw new ImageGenError(`Fournisseur d'images : ${json?.error?.message ?? res.statusText} (${res.status})`, "API");
    const out = (json?.data ?? []).filter((d) => d.b64_json).map((d) => ({ data: Buffer.from(d.b64_json!, "base64"), mime: "image/png", revisedPrompt: d.revised_prompt }));
    if (!out.length) throw new ImageGenError("Le fournisseur n'a renvoyé aucune image.", "API");
    return out;
  }

  async generate(prompt: string, opts: { size: ImageSize; n: number }) {
    const res = await fetch("https://api.openai.com/v1/images/generations", {
      method: "POST",
      headers: { Authorization: `Bearer ${this.key}`, "Content-Type": "application/json" },
      body: JSON.stringify({ model: this.model, prompt, size: opts.size, n: Math.min(4, Math.max(1, opts.n)) }),
    });
    return this.parse(res);
  }

  async edit(image: { data: Buffer; mime: string }, prompt: string, opts: { size: ImageSize }) {
    const fd = new FormData();
    fd.append("model", this.model);
    fd.append("prompt", prompt);
    fd.append("size", opts.size);
    fd.append("image", new Blob([new Uint8Array(image.data)], { type: image.mime }), "source." + (image.mime.split("/")[1] || "png"));
    const res = await fetch("https://api.openai.com/v1/images/edits", { method: "POST", headers: { Authorization: `Bearer ${this.key}` }, body: fd });
    return this.parse(res);
  }
}

export function imageStatus() {
  const provider = process.env.IMAGE_PROVIDER || "openai";
  const configured = provider === "openai" && !!process.env.OPENAI_API_KEY;
  return { provider, configured };
}

export function getImageProvider(): ImageProvider {
  const { provider } = imageStatus();
  if (provider === "openai") {
    if (!process.env.OPENAI_API_KEY) throw new ImageGenError("Génération d'images non configurée : ajoutez OPENAI_API_KEY.", "NOT_CONFIGURED");
    return new OpenAIImages(process.env.OPENAI_API_KEY);
  }
  throw new ImageGenError(`Fournisseur d'images inconnu : ${provider}`, "NOT_CONFIGURED");
}

/** Construit un prompt photo cohérent avec le site. */
export function buildImagePrompt(input: { subject: string; business: string; sector: string; style?: string; palette?: string[]; kind?: "hero" | "service" | "product" | "banner" | "ambiance" }): string {
  const kinds: Record<string, string> = {
    hero: "large horizontal hero photograph with negative space for a headline",
    service: "photograph illustrating the service in action",
    product: "clean product photograph on a simple background",
    banner: "wide banner photograph",
    ambiance: "atmospheric interior/ambiance photograph",
  };
  return [
    `Professional, realistic ${kinds[input.kind ?? "service"]} for the website of "${input.business}", a ${input.sector} business in France.`,
    `Subject: ${input.subject}.`,
    input.style ? `Art direction: ${input.style}.` : "",
    input.palette?.length ? `Colour mood harmonised with: ${input.palette.join(", ")}.` : "",
    "Natural light, high-end commercial photography, no text, no logos, no watermark, no identifiable real people's faces in close-up.",
  ].filter(Boolean).join(" ");
}

/** Test d'authentification du fournisseur d'images — appel réel et bon marché (liste des modèles), sans générer d'image. */
export async function testImageProvider(): Promise<string> {
  const { provider } = imageStatus();
  if (provider !== "openai") throw new ImageGenError(`Fournisseur inconnu : ${provider}`, "NOT_CONFIGURED");
  if (!process.env.OPENAI_API_KEY) throw new ImageGenError("Non configuré : OPENAI_API_KEY manquante.", "NOT_CONFIGURED");
  const res = await fetch("https://api.openai.com/v1/models", { headers: { Authorization: `Bearer ${process.env.OPENAI_API_KEY}` } });
  if (res.status === 401) throw new ImageGenError("Clé OpenAI refusée (401). Vérifiez la clé.", "API");
  if (!res.ok) {
    const j = (await res.json().catch(() => null)) as { error?: { message?: string } } | null;
    throw new ImageGenError(`OpenAI a répondu ${res.status}${j?.error?.message ? ` : ${j.error.message}` : ""}.`, "API");
  }
  return "Connexion OpenAI réussie. La génération d'images utilisera gpt-image-1 (facturée à l'usage, et peut nécessiter une organisation vérifiée).";
}
