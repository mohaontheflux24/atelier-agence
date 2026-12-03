import "server-only";

/**
 * Recherche de photos professionnelles libres de droits (Pexels).
 * Clé : PEXELS_API_KEY (gratuite sur pexels.com/api). Si absente, la
 * fonctionnalité est simplement désactivée (aucune image simulée).
 */

export type StockPhoto = { id: number; thumb: string; preview: string; download: string; alt: string; credit: string };

export function stockConfigured(): boolean {
  return !!process.env.PEXELS_API_KEY;
}

export async function searchStock(query: string, perPage = 24): Promise<StockPhoto[]> {
  const key = process.env.PEXELS_API_KEY;
  if (!key) throw new Error("NOT_CONFIGURED");
  const url = `https://api.pexels.com/v1/search?query=${encodeURIComponent(query)}&per_page=${Math.min(80, Math.max(1, perPage))}`;
  const res = await fetch(url, { headers: { Authorization: key }, cache: "no-store" });
  if (res.status === 401) throw new Error("AUTH");
  if (!res.ok) throw new Error(`Pexels ${res.status}`);
  const data = (await res.json()) as { photos?: Array<Record<string, unknown>> };
  return (data.photos ?? []).map((p) => {
    const src = (p.src ?? {}) as Record<string, string>;
    return {
      id: Number(p.id),
      thumb: src.tiny || src.small || src.medium || "",
      preview: src.medium || src.small || src.large || "",
      download: src.large2x || src.large || src.original || src.medium || "",
      alt: (typeof p.alt === "string" && p.alt) || query,
      credit: typeof p.photographer === "string" ? p.photographer : "Pexels",
    };
  }).filter((p) => p.download);
}
