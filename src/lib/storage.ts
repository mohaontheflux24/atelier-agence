import "server-only";
import { promises as fs } from "fs";
import path from "path";
import { randomBytes } from "crypto";

/**
 * Stockage des fichiers (logos, photos, images IA, PDF).
 *
 * Deux pilotes, choisis automatiquement :
 *  - LOCAL (défaut) : dossier STORAGE_DIR (défaut ./storage). Pour l'usage sur un ordinateur.
 *  - VERCEL BLOB : activé dès que BLOB_READ_WRITE_TOKEN est défini (hébergement en ligne).
 * L'interface est identique dans les deux cas ; le reste de l'application n'a pas à savoir lequel est utilisé.
 * Un fichier stocké est identifié par `path` : un chemin relatif en local, ou une URL https complète sur Blob.
 */
const ROOT = path.resolve(process.env.STORAGE_DIR || path.join(process.cwd(), "storage"));
const blobEnabled = () => !!process.env.BLOB_READ_WRITE_TOKEN;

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

export async function saveBuffer(buf: Buffer, mime: string, folder = "uploads"): Promise<StoredFile> {
  const ext = extFor(mime);
  if (buf.length > MAX_UPLOAD_BYTES) throw new Error("Fichier trop volumineux (12 Mo maximum)");
  const key = `${folder}/${randomBytes(18).toString("base64url")}.${ext}`;
  if (blobEnabled()) {
    const { put } = await import("@vercel/blob");
    const res = await put(key, buf, { access: "public", contentType: mime, token: process.env.BLOB_READ_WRITE_TOKEN, addRandomSuffix: false });
    return { path: res.url, size: buf.length, mime };
  }
  const abs = safeJoin(key);
  await fs.mkdir(path.dirname(abs), { recursive: true });
  await fs.writeFile(abs, buf);
  return { path: key, size: buf.length, mime };
}

export async function saveUpload(file: File, folder = "uploads"): Promise<StoredFile> {
  const buf = Buffer.from(await file.arrayBuffer());
  return saveBuffer(buf, file.type, folder);
}

export async function readStored(ref: string): Promise<Buffer> {
  if (isUrl(ref)) {
    const res = await fetch(ref);
    if (!res.ok) throw new Error(`Fichier distant introuvable (${res.status})`);
    return Buffer.from(await res.arrayBuffer());
  }
  return fs.readFile(safeJoin(ref));
}

export async function deleteStored(ref: string): Promise<void> {
  try {
    if (isUrl(ref)) {
      const { del } = await import("@vercel/blob");
      await del(ref, { token: process.env.BLOB_READ_WRITE_TOKEN });
    } else {
      await fs.unlink(safeJoin(ref));
    }
  } catch { /* déjà supprimé */ }
}

/** URL utilisable dans le navigateur : l'URL Blob telle quelle, ou la route locale protégée. */
export function fileUrl(ref: string): string {
  return isUrl(ref) ? ref : `/api/files/${ref}`;
}

export function mimeFromPath(p: string): string {
  const ext = p.split("?")[0].split(".").pop()?.toLowerCase() ?? "";
  const m: Record<string, string> = { jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp", gif: "image/gif", svg: "image/svg+xml", avif: "image/avif", pdf: "application/pdf" };
  return m[ext] ?? "application/octet-stream";
}
