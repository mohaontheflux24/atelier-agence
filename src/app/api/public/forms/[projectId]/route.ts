import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { logActivity } from "@/lib/activity";

/** PUBLIC — réception des formulaires des sites publiés (contact, devis, réservation). */
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Methods": "POST, OPTIONS", "Access-Control-Allow-Headers": "Content-Type" };
const hits = new Map<string, number[]>();

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: CORS });
}

export async function POST(req: Request, { params }: { params: Promise<{ projectId: string }> }) {
  const { projectId } = await params;
  const ip = (req.headers.get("x-forwarded-for") ?? "").split(",")[0].trim() || "inconnue";
  const now = Date.now();
  const list = (hits.get(ip) ?? []).filter((t) => now - t < 10 * 60_000);
  if (list.length >= 10) return NextResponse.json({ error: "Trop de demandes" }, { status: 429, headers: CORS });
  hits.set(ip, [...list, now]);
  let body: Record<string, unknown>;
  try {
    const text = await req.text();
    if (text.length > 20_000) return NextResponse.json({ error: "Message trop long" }, { status: 413, headers: CORS });
    body = JSON.parse(text);
  } catch {
    return NextResponse.json({ error: "Format invalide" }, { status: 400, headers: CORS });
  }
  if (body._hp) return NextResponse.json({ ok: true }, { headers: CORS }); // pot de miel anti-spam
  const project = await db.project.findUnique({ where: { id: projectId }, select: { id: true, clientId: true, site: { select: { id: true } } } });
  if (!project?.site) return NextResponse.json({ error: "Site inconnu" }, { status: 404, headers: CORS });
  const data = Object.fromEntries(Object.entries(body).filter(([k, v]) => !k.startsWith("_") && typeof v === "string").slice(0, 20).map(([k, v]) => [k.slice(0, 40), String(v).slice(0, 4000)]));
  if (!Object.values(data).some((v) => v.trim())) return NextResponse.json({ error: "Formulaire vide" }, { status: 400, headers: CORS });
  const type = typeof body._type === "string" ? body._type.slice(0, 30) : "contact";
  await db.formSubmission.create({ data: { projectId, type, page: typeof body._page === "string" ? body._page.slice(0, 120) : "", data, ip } });
  await logActivity("FORM_SUBMISSION", `Nouveau message (${type}) reçu via le site`, { projectId, clientId: project.clientId });
  return NextResponse.json({ ok: true }, { headers: CORS });
}
