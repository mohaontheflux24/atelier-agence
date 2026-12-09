import "server-only";
import { promises as fs } from "fs";
import path from "path";
import { randomBytes } from "crypto";
import { db } from "./db";

/**
 * Stockage des fichiers (logos, photos, images IA, PDF). Trois pilotes, choisis automatiquement :
 *  - VERCEL BLOB   : si BLOB_READ_WRITE_TOKEN est défini (stockage objet dédié).
 *  - BASE DE DONNÉES : en ligne (Vercel) sans Blob — les fichiers sont stockés dans la table StoredBlob.
 *  - LOCAL         : sur l'ordinateur (dossier STORAGE_DIR), par défaut en développement.
 * Identifiant d'un fichier (`path`) : une URL https (Blob), un chemin "db/<id>.<ext>" (base), ou un chemin relatif (local).
 * L'interface est identique partout ; aucun autre fichier n'a besoin de savoir lequel est utilisé.
 */
const ROOT = path.resolve(process.env.STORAGE_DIR || path.join(process.cwd(), "storage"));
const blobEnabled = () => !!process.env.BLOB_READ_WRITE_TOKEN;
// En ligne sur Vercel sans Blob -> stockage en base (le disque y est en lecture seule / éphémère).
const dbEnabled = () => !blobEnabled() && (process.env.FILE_STORAGE === "db" || !!process.env.VERCEL);

export const ALLOWED_IMAGE_TYPES: Record<string, string> = {
  "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/gif": "gif", "image/svg+xml": "svg", "image/avif": "avif",
};
export const MAX_UPLOAD_BYTES = 12 * 1024 * 1024;

export interface StoredFile { path: string; size: number; mime: string }

function extFor(mime: string): string {
  const ext = ALLOWED_IMAGE_TYPES[mime] ?? (mime === "application/pdf" ? "pdf" : null);
  if (!ext) throw new Error(`Type de fichier non autorisé : ${mime}`);
  return ext;
}
function safeJoin(rel: string): string {
  const p = path.resolve(ROOT, rel);
  if (!p.startsWith(ROOT + path.sep)) throw new Error("Chemin de fichier invalide");
  return p;
}
const isUrl = (p: string) => /^https?:\/\//.test(p);
const isDb = (p: string) => p.startsWith("db/");
const dbId = (p: string) => p.replace(/^db\//, "").replace(/\.[a-z0-9]+$/i, "");

/**
 * Fond parfaitement uni autour d'un logo (blanc, gris…) rendu transparent, par remplissage depuis les bords
 * (tolérance volontairement faible : un fond en dégradé ou un logo gris flou sont laissés tels quels) :
 * seuls les pixels de la couleur du fond *reliés au bord* deviennent transparents, les gris du logo
 * lui-même (chrome, ombres) sont conservés. Modifie `px` ; renvoie false si l'image n'a pas de fond uni
 * (le tableau doit alors être ignoré).
 */
export function removeFlatBackground(px: Uint8Array, w: number, h: number, tol = 10): boolean {
  const at = (x: number, y: number) => (y * w + x) * 4;
  const corners = [at(0, 0), at(w - 1, 0), at(0, h - 1), at(w - 1, h - 1)];
  // Déjà transparent sur les bords : rien à faire.
  if (corners.every((i) => px[i + 3] < 16)) return false;
  const [r0, g0, b0] = [0, 1, 2].map((k) => Math.round(corners.reduce((a, i) => a + px[i + k], 0) / 4));
  const dist = (i: number) => Math.max(Math.abs(px[i] - r0), Math.abs(px[i + 1] - g0), Math.abs(px[i + 2] - b0));
  if (corners.some((i) => dist(i) > tol)) return false; // coins de couleurs différentes : pas un fond uni
  const seen = new Uint8Array(w * h);
  const stack: number[] = [];
  const push = (x: number, y: number) => { const n = y * w + x; if (!seen[n]) { seen[n] = 1; stack.push(n); } };
  for (let x = 0; x < w; x++) { push(x, 0); push(x, h - 1); }
  for (let y = 0; y < h; y++) { push(0, y); push(w - 1, y); }
  let cleared = 0;
  while (stack.length) {
    const n = stack.pop()!;
    const i = n * 4;
    const d = dist(i);
    if (d > tol * 2) continue;
    // Bord adouci : transparence partielle entre tol et 2×tol pour éviter un liseré gris.
    px[i + 3] = d <= tol ? 0 : Math.min(px[i + 3], Math.round(((d - tol) / tol) * 255));
    cleared++;
    if (d > tol) continue;
    const x = n % w, y = (n - x) / w;
    if (x > 0) push(x - 1, y);
    if (x < w - 1) push(x + 1, y);
    if (y > 0) push(x, y - 1);
    if (y < h - 1) push(x, y + 1);
  }
  // Trop peu retiré : pas de vrai fond. Presque tout retiré : l'image *est* une couleur unie, on n'y touche pas.
  return cleared > w * h * 0.05 && cleared < w * h * 0.9;
}

/**
 * Prépare un logo pour l'en-tête : fond uni rendu transparent (PNG), puis marges vides retirées,
 * pour qu'il s'affiche grand, net et sans rectangle autour. En cas d'échec, le fichier d'origine est gardé.
 */
export async function trimLogo(buf: Buffer, mime: string): Promise<Buffer> {
  if (!/^image\/(png|jpeg|webp)$/.test(mime)) return buf;
  try {
    const sharp = (await import("sharp")).default;
    const meta = await sharp(buf).metadata();
    if (!meta.width || !meta.height) return buf;
    const { data, info } = await sharp(buf).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    const px = new Uint8Array(data); // copie : on ne l'adopte que si un fond uni a bien été retiré
    const changedBg = removeFlatBackground(px, info.width, info.height);
    const base = sharp(changedBg ? Buffer.from(px) : data, { raw: { width: info.width, height: info.height, channels: 4 } });
    const { data: out, info: o } = await base.png().toBuffer({ resolveWithObject: true }).then(({ data: p }) => sharp(p).trim({ threshold: 18 }).png().toBuffer({ resolveWithObject: true }));
    if (o.width < 16 || o.height < 16) return buf;
    const trimmedEnough = o.width * o.height <= meta.width * meta.height * 0.92;
    if (!changedBg && !trimmedEnough) return buf;
    // Le logo ne dépasse pas 1200 px de large : assez pour un écran Retina, bien plus léger.
    return o.width > 1200 ? await sharp(out).resize({ width: 1200 }).png().toBuffer() : out;
  } catch {
    return buf;
  }
}

export async function saveBuffer(buf: Buffer, mime: string, folder = "uploads"): Promise<StoredFile> {
  if (folder === "uploads/logos") buf = await trimLogo(buf, mime);
  const ext = extFor(mime);
  if (buf.length > MAX_UPLOAD_BYTES) throw new Error("Fichier trop volumineux (12 Mo maximum)");
  const name = `${randomBytes(18).toString("base64url")}.${ext}`;
  if (blobEnabled()) {
    const { put } = await import("@vercel/blob");
    const res = await put(`${folder}/${name}`, buf, { access: "public", contentType: mime, token: process.env.BLOB_READ_WRITE_TOKEN, addRandomSuffix: false });
    return { path: res.url, size: buf.length, mime };
  }
  if (dbEnabled()) {
    const id = `${folder.replace(/[^a-z0-9]/gi, "_")}_${randomBytes(18).toString("base64url")}`;
    await db.storedBlob.create({ data: { id, mime, data: new Uint8Array(buf), size: buf.length } });
    return { path: `db/${id}.${ext}`, size: buf.length, mime };
  }
  const abs = safeJoin(`${folder}/${name}`);
  await fs.mkdir(path.dirname(abs), { recursive: true });
  await fs.writeFile(abs, buf);
  return { path: `${folder}/${name}`, size: buf.length, mime };
}

export async function saveUpload(file: File, folder = "uploads"): Promise<StoredFile> {
  return saveBuffer(Buffer.from(await file.arrayBuffer()), file.type, folder);
}

export async function readStored(ref: string): Promise<Buffer> {
  if (isUrl(ref)) {
    const res = await fetch(ref);
    if (!res.ok) throw new Error(`Fichier distant introuvable (${res.status})`);
    return Buffer.from(await res.arrayBuffer());
  }
  if (isDb(ref)) {
    const row = await db.storedBlob.findUnique({ where: { id: dbId(ref) } });
    if (!row) throw new Error("Fichier introuvable");
    return Buffer.from(row.data);
  }
  return fs.readFile(safeJoin(ref));
}

export async function deleteStored(ref: string): Promise<void> {
  try {
    if (isUrl(ref)) {
      const { del } = await import("@vercel/blob");
      await del(ref, { token: process.env.BLOB_READ_WRITE_TOKEN });
    } else if (isDb(ref)) {
      await db.storedBlob.delete({ where: { id: dbId(ref) } });
    } else {
      await fs.unlink(safeJoin(ref));
    }
  } catch { /* déjà supprimé */ }
}

/** URL affichable dans le navigateur. */
export function fileUrl(ref: string): string {
  return isUrl(ref) ? ref : `/api/files/${ref}`;
}

export function mimeFromPath(p: string): string {
  const ext = p.split("?")[0].split(".").pop()?.toLowerCase() ?? "";
  const m: Record<string, string> = { jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp", gif: "image/gif", svg: "image/svg+xml", avif: "image/avif", pdf: "application/pdf" };
  return m[ext] ?? "application/octet-stream";
}
