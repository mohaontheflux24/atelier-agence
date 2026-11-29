import { NextResponse } from "next/server";
import { readStored, mimeFromPath } from "@/lib/storage";

/**
 * Sert les fichiers (logos, photos, images IA) — utilisés par les aperçus clients.
 * Deux formes : fichiers locaux (uploads/…) et fichiers en base (db/<id>.<ext>).
 * Les identifiants sont aléatoires (144 bits) et non listables. Les PDF ne sont pas servis ici.
 */
export async function GET(_req: Request, { params }: { params: Promise<{ path: string[] }> }) {
  const { path } = await params;
  const rel = path.join("/");
  const okLocal = /^uploads\/[a-z]+\/[A-Za-z0-9_-]{20,}\.(jpg|png|webp|gif|svg|avif)$/.test(rel);
  const okDb = /^db\/[A-Za-z0-9_-]{20,}\.(jpg|png|webp|gif|svg|avif)$/.test(rel);
  if (!okLocal && !okDb) return new NextResponse("Not found", { status: 404 });
  try {
    const buf = await readStored(rel);
    const mime = mimeFromPath(rel);
    return new NextResponse(new Uint8Array(buf), {
      headers: {
        "Content-Type": mime,
        "Cache-Control": "public, max-age=31536000, immutable",
        "X-Content-Type-Options": "nosniff",
        ...(mime === "image/svg+xml" ? { "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; sandbox" } : {}),
      },
    });
  } catch {
    return new NextResponse("Not found", { status: 404 });
  }
}
