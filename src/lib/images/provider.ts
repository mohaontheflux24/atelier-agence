import "server-only";

/**
 * Génération d'images IA — architecture à fournisseurs.
 * Fournisseurs implémentés :
 *  - OpenAI Images (gpt-image-1) via OPENAI_API_KEY ;
 *  - Google Gemini (« Nano Banana », gemini-2.5-flash-image) via GEMINI_API_KEY.
 * On choisit avec IMAGE_PROVIDER = "openai" (défaut) ou "gemini".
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
    const json = (await res.json().catch(() => null)) as { data?: { b64_json?: string; url?: string; revised_prompt?: string }[]; error?: { message?: string } } | null;
    if (!res.ok) throw new ImageGenError(`Fournisseur d'images : ${json?.error?.message ?? res.statusText} (${res.status})`, "API");
    const out: GeneratedImage[] = [];
    for (const d of json?.data ?? []) {
      if (d.b64_json) {
        out.push({ data: Buffer.from(d.b64_json, "base64"), mime: "image/png", revisedPrompt: d.revised_prompt });
      } else if (d.url) {
        // DALL·E renvoie parfois une URL temporaire : on télécharge l'image côté serveur.
        const r = await fetch(d.url);
        if (r.ok) out.push({ data: Buffer.from(await r.arrayBuffer()), mime: r.headers.get("content-type") || "image/png", revisedPrompt: d.revised_prompt });
      }
    }
    if (!out.length) throw new ImageGenError("Le fournisseur n'a renvoyé aucune image.", "API");
    return out;
  }

  private get isDalle() { return /^dall-e/.test(this.model); }
  // DALL·E 3 n'accepte que ces tailles.
  private dalle3Size(s: ImageSize) { return ({ "1536x1024": "1792x1024", "1024x1536": "1024x1792" } as Record<string, string>)[s] || "1024x1024"; }

  async generate(prompt: string, opts: { size: ImageSize; n: number }) {
    const body: Record<string, unknown> = { model: this.model, prompt };
    if (this.isDalle) {
      // DALL·E : une image à la fois, tailles fixes, sortie base64, qualité HD par défaut.
      body.size = this.model === "dall-e-3" ? this.dalle3Size(opts.size) : "1024x1024";
      body.n = 1;
      body.quality = process.env.OPENAI_IMAGE_QUALITY_DALLE || "hd";
    } else {
      body.size = opts.size;
      body.n = Math.min(4, Math.max(1, opts.n));
      // gpt-image-1 : qualité la plus élevée par défaut (réglable via OPENAI_IMAGE_QUALITY).
      if (/^gpt-image/.test(this.model)) body.quality = process.env.OPENAI_IMAGE_QUALITY || "high";
    }
    const res = await fetch("https://api.openai.com/v1/images/generations", {
      method: "POST",
      headers: { Authorization: `Bearer ${this.key}`, "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    return this.parse(res);
  }

  async edit(image: { data: Buffer; mime: string }, prompt: string, opts: { size: ImageSize }) {
    // Seuls gpt-image-1 et dall-e-2 acceptent /images/edits ; on route DALL·E vers dall-e-2.
    const model = this.isDalle ? "dall-e-2" : this.model;
    const fd = new FormData();
    fd.append("model", model);
    fd.append("prompt", prompt);
    fd.append("size", model === "dall-e-2" ? "1024x1024" : opts.size);
    if (/^gpt-image/.test(model)) fd.append("quality", process.env.OPENAI_IMAGE_QUALITY || "high");
    fd.append("image", new Blob([new Uint8Array(image.data)], { type: image.mime }), "source." + (image.mime.split("/")[1] || "png"));
    const res = await fetch("https://api.openai.com/v1/images/edits", { method: "POST", headers: { Authorization: `Bearer ${this.key}` }, body: fd });
    return this.parse(res);
  }
}

/** Google Gemini (« Nano Banana ») — génération et édition d'images via l'API Generative Language. */
class GeminiImages implements ImageProvider {
  name = "gemini";
  constructor(private key: string, private model = process.env.GEMINI_IMAGE_MODEL || "gemini-2.5-flash-image") {}

  private aspect(size: ImageSize): string {
    return size === "1536x1024" ? "4:3" : size === "1024x1536" ? "3:4" : "1:1";
  }

  private async call(parts: unknown[], aspectRatio: string): Promise<GeneratedImage[]> {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${this.model}:generateContent`;
    const headers = { "x-goog-api-key": this.key, "Content-Type": "application/json" };
    const body = (withAspect: boolean) => JSON.stringify({
      contents: [{ parts }],
      generationConfig: { responseModalities: ["IMAGE"], ...(withAspect ? { imageConfig: { aspectRatio } } : {}) },
    });
    let res = await fetch(url, { method: "POST", headers, body: body(true) });
    // Certaines versions de modèle ne connaissent pas imageConfig/aspectRatio : on réessaie sans.
    if (res.status === 400) res = await fetch(url, { method: "POST", headers, body: body(false) });
    const json = (await res.json().catch(() => null)) as { candidates?: { content?: { parts?: { inlineData?: { data?: string; mimeType?: string } }[] } }[]; error?: { message?: string } } | null;
    if (!res.ok) throw new ImageGenError(`Fournisseur d'images (Gemini) : ${json?.error?.message ?? res.statusText} (${res.status})`, "API");
    const out: GeneratedImage[] = [];
    for (const c of json?.candidates ?? []) {
      for (const p of c.content?.parts ?? []) {
        if (p.inlineData?.data) out.push({ data: Buffer.from(p.inlineData.data, "base64"), mime: p.inlineData.mimeType || "image/png" });
      }
    }
    if (!out.length) throw new ImageGenError("Gemini n'a renvoyé aucune image (contenu refusé, quota, ou modèle sans génération d'images).", "API");
    return out;
  }

  async generate(prompt: string, opts: { size: ImageSize; n: number }) {
    const n = Math.min(4, Math.max(1, opts.n));
    const aspect = this.aspect(opts.size);
    const results = await Promise.all(Array.from({ length: n }, () => this.call([{ text: prompt }], aspect)));
    return results.flat();
  }

  async edit(image: { data: Buffer; mime: string }, prompt: string, opts: { size: ImageSize }) {
    return this.call([{ text: prompt }, { inlineData: { mimeType: image.mime, data: image.data.toString("base64") } }], this.aspect(opts.size));
  }
}

function geminiKey() { return process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || ""; }

export function imageStatus() {
  const provider = process.env.IMAGE_PROVIDER || "openai";
  const configured = provider === "openai" ? !!process.env.OPENAI_API_KEY : provider === "gemini" ? !!geminiKey() : false;
  return { provider, configured };
}

export function getImageProvider(): ImageProvider {
  const { provider } = imageStatus();
  if (provider === "openai") {
    if (!process.env.OPENAI_API_KEY) throw new ImageGenError("Génération d'images non configurée : ajoutez OPENAI_API_KEY.", "NOT_CONFIGURED");
    return new OpenAIImages(process.env.OPENAI_API_KEY);
  }
  if (provider === "gemini") {
    const key = geminiKey();
    if (!key) throw new ImageGenError("Génération d'images non configurée : ajoutez GEMINI_API_KEY.", "NOT_CONFIGURED");
    return new GeminiImages(key);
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
  if (provider === "openai") {
    if (!process.env.OPENAI_API_KEY) throw new ImageGenError("Non configuré : OPENAI_API_KEY manquante.", "NOT_CONFIGURED");
    const res = await fetch("https://api.openai.com/v1/models", { headers: { Authorization: `Bearer ${process.env.OPENAI_API_KEY}` } });
    if (res.status === 401) throw new ImageGenError("Clé OpenAI refusée (401). Vérifiez la clé.", "API");
    if (!res.ok) {
      const j = (await res.json().catch(() => null)) as { error?: { message?: string } } | null;
      throw new ImageGenError(`OpenAI a répondu ${res.status}${j?.error?.message ? ` : ${j.error.message}` : ""}.`, "API");
    }
    return "Connexion OpenAI réussie. La génération d'images utilisera gpt-image-1 (facturée à l'usage, et peut nécessiter une organisation vérifiée).";
  }
  if (provider === "gemini") {
    const key = geminiKey();
    if (!key) throw new ImageGenError("Non configuré : GEMINI_API_KEY manquante.", "NOT_CONFIGURED");
    const res = await fetch("https://generativelanguage.googleapis.com/v1beta/models", { headers: { "x-goog-api-key": key } });
    if (res.status === 401 || res.status === 403) throw new ImageGenError(`Clé Google refusée (${res.status}). Vérifiez la clé et la vérification d'âge du compte Google.`, "API");
    if (!res.ok) {
      const j = (await res.json().catch(() => null)) as { error?: { message?: string } } | null;
      throw new ImageGenError(`Google a répondu ${res.status}${j?.error?.message ? ` : ${j.error.message}` : ""}.`, "API");
    }
    return `Connexion Google (Gemini) réussie. Les images utiliseront ${process.env.GEMINI_IMAGE_MODEL || "gemini-2.5-flash-image"} (« Nano Banana »).`;
  }
  throw new ImageGenError(`Fournisseur inconnu : ${provider}`, "NOT_CONFIGURED");
}
