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
 * Recadre un logo sur son contenu : supprime les marges vides (transparentes ou de la couleur du fond)
 * qui font paraître le logo minuscule dans l'en-tête. En cas d'échec, le fichier d'origine est gardé.
 */
export async function trimLogo(buf: Buffer, mime: string): Promise<Buffer> {
  if (!/^image\/(png|jpeg|webp)$/.test(mime)) return buf;
  try {
    const sharp = (await import("sharp")).default;
    const img = sharp(buf);
    const meta = await img.metadata();
    const { data, info } = await img.trim({ threshold: 18 }).toBuffer({ resolveWithObject: true });
    // On ne garde le recadrage que s'il retire vraiment quelque chose et laisse un logo exploitable.
    if (!meta.width || !meta.height || info.width < 16 || info.height < 16) return buf;
    if (info.width * info.height > meta.width * meta.height * 0.92) return buf;
    return data;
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
