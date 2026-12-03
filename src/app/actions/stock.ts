"use server";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { assertAdmin } from "@/lib/auth";
import { run, type ActionResult } from "@/lib/action";
import { logActivity } from "@/lib/activity";
import { parseBrief } from "@/lib/brief";
import { saveBuffer, fileUrl } from "@/lib/storage";
import { searchStock, stockConfigured, type StockPhoto } from "@/lib/images/pexels";

type StockAsset = { id: string; url: string; alt: string; filename: string; kind: string };

/** Recherche de photos pro gratuites. `configured=false` si la clé PEXELS_API_KEY manque. */
export async function stockSearch(query: string): Promise<ActionResult<{ configured: boolean; photos: StockPhoto[] }>> {
  return run<{ configured: boolean; photos: StockPhoto[] }>(async () => {
    await assertAdmin();
    if (!stockConfigured()) return { ok: true, message: "", data: { configured: false, photos: [] } };
    const q = query.trim();
    if (!q) return { ok: true, message: "", data: { configured: true, photos: [] } };
    try {
      const photos = await searchStock(q);
      return { ok: true, message: `${photos.length} photo(s)`, data: { configured: true, photos } };
    } catch (e) {
      const msg = e instanceof Error && e.message === "AUTH" ? "Clé PEXELS_API_KEY invalide." : "Recherche de photos indisponible pour le moment.";
      return { ok: false, message: msg };
    }
  });
}

/** Télécharge une photo Pexels et l'ajoute aux images du projet. */
export async function importStockPhoto(projectId: string, downloadUrl: string, alt: string): Promise<ActionResult<{ asset: StockAsset }>> {
  return run<{ asset: StockAsset }>(async () => {
    await assertAdmin();
    if (!/^https:\/\/images\.pexels\.com\//.test(downloadUrl)) return { ok: false, message: "Source d'image non autorisée" };
    const p = await db.project.findUniqueOrThrow({ where: { id: projectId } });
    const res = await fetch(downloadUrl, { cache: "no-store" });
    if (!res.ok) return { ok: false, message: "Téléchargement de l'image échoué" };
    const mime = (res.headers.get("content-type") || "image/jpeg").split(";")[0].trim();
    const buf = Buffer.from(await res.arrayBuffer());
    let stored;
    try {
      stored = await saveBuffer(buf, mime, "uploads/stock");
    } catch {
      return { ok: false, message: "Image trop lourde ou format non supporté." };
    }
    const base = (alt || "photo").toLowerCase().replace(/[^a-z0-9]+/gi, "-").replace(/^-+|-+$/g, "").slice(0, 60) || "photo";
    const a = await db.asset.create({
      data: { projectId, clientId: p.clientId, kind: "PHOTO", source: "ADMIN", path: stored.path, filename: `${base}.jpg`, mime: stored.mime, size: stored.size, alt: alt.slice(0, 200), meta: { source: "pexels" } },
    });
    const b = parseBrief(p.brief);
    await db.project.update({ where: { id: projectId }, data: { brief: { ...b, photoAssetIds: [...b.photoAssetIds, a.id] } } });
    await logActivity("SITE_EDITED", "Photo pro ajoutée (banque d'images)", { projectId, clientId: p.clientId });
    revalidatePath(`/projets/${projectId}`);
    return { ok: true, message: "Photo ajoutée aux images du projet", data: { asset: { id: a.id, url: fileUrl(a.path), alt: a.alt, filename: a.filename, kind: a.kind } } };
  });
}
