import { NextResponse } from "next/server";
import { db } from "@/lib/db";

/**
 * Suivi de visites des sites PUBLIÉS (statiques, hébergés ailleurs).
 * Le site envoie un petit signal (navigator.sendBeacon) à chaque vue de page
 * et sur les actions clés (appel, WhatsApp, envoi de formulaire).
 * Agrégé par projet et par jour dans SiteVisit. Public, sans donnée personnelle.
 */
const COLUMN: Record<string, "views" | "calls" | "whatsapp" | "leads"> = {
  view: "views", call: "calls", whatsapp: "whatsapp", lead: "leads",
};

export async function POST(req: Request) {
  try {
    const raw = await req.text();
    const body = JSON.parse(raw || "{}") as { s?: string; e?: string };
    const projectId = typeof body.s === "string" ? body.s.slice(0, 40) : "";
    const col = COLUMN[body.e ?? "view"] ?? "views";
    if (!projectId) return new NextResponse(null, { status: 204 });
    const day = new Date().toISOString().slice(0, 10);
    await db.siteVisit.upsert({
      where: { projectId_day: { projectId, day } },
      create: { projectId, day, [col]: 1 },
      update: { [col]: { increment: 1 } },
    });
  } catch {
    // projet inconnu, JSON invalide, etc. : on ignore silencieusement.
  }
  return new NextResponse(null, { status: 204, headers: { "Access-Control-Allow-Origin": "*" } });
}

export function OPTIONS() {
  return new NextResponse(null, {
    status: 204,
    headers: { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Methods": "POST, OPTIONS", "Access-Control-Allow-Headers": "content-type" },
  });
}
