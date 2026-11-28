import "server-only";
import { promises as fs } from "fs";
import path from "path";
import { randomBytes } from "crypto";

/**
 * Stockage des fichiers (logos, photos, images IA, PDF).
 * Pilote local : dossier STORAGE_DIR (défaut ./storage). Les noms sont aléatoires (non devinables).
 * Pour un hébergement serverless (Vercel), remplacer ce pilote par un stockage objet (S3, Vercel Blob…)
 * en conservant la même interface.
 */
const ROOT = path.resolve(process.env.STORAGE_DIR || path.join(process.cwd(), "storage"));

export const ALLOWED_IMAGE_TYPES: Record<string, string> = {
  "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/gif": "gif", "image/svg+xml": "svg", "image/avif": "avif",
};
export const MAX_UPLOAD_BYTES = 12 * 1024 * 1024;

export interface StoredFile { path: string; size: number; mime: string }

function safeJoin(rel: string): string {
  const p = path.resolve(ROOT, rel);
  if (!p.startsWith(ROOT + path.sep)) throw new Error("Chemin de fichier invalide");
  return p;
}

export async function saveBuffer(buf: Buffer, mime: string, folder = "uploads"): Promise<StoredFile> {
  const ext = ALLOWED_IMAGE_TYPES[mime] ?? (mime === "application/pdf" ? "pdf" : null);
  if (!ext) throw new Error(`Type de fichier non autorisé : ${mime}`);
  if (buf.length > MAX_UPLOAD_BYTES) throw new Error("Fichier trop volumineux (12 Mo maximum)");
  const rel = `${folder}/${randomBytes(18).toString("base64url")}.${ext}`;
  const abs = safeJoin(rel);
  await fs.mkdir(path.dirname(abs), { recursive: true });
  await fs.writeFile(abs, buf);
  return { path: rel, size: buf.length, mime };
}

export async function saveUpload(file: File, folder = "uploads"): Promise<StoredFile> {
  const buf = Buffer.from(await file.arrayBuffer());
  return saveBuffer(buf, file.type, folder);
}

export async function readStored(rel: string): Promise<Buffer> {
  return fs.readFile(safeJoin(rel));
}

export async function deleteStored(rel: string): Promise<void> {
  try { await fs.unlink(safeJoin(rel)); } catch { /* déjà supprimé */ }
}

export function fileUrl(rel: string): string {
  return `/api/files/${rel}`;
}

export function mimeFromPath(p: string): string {
  const ext = p.split(".").pop()?.toLowerCase() ?? "";
  const m: Record<string, string> = { jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp", gif: "image/gif", svg: "image/svg+xml", avif: "image/avif", pdf: "application/pdf" };
  return m[ext] ?? "application/octet-stream";
}
