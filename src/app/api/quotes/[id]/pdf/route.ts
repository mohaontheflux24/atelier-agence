import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getSession } from "@/lib/auth";
import { readStored } from "@/lib/storage";
import { buildQuotePdf } from "@/app/actions/quotes";

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!(await getSession())) return NextResponse.json({ error: "Non authentifié" }, { status: 401 });
  const { id } = await params;
  const q = await db.quote.findUnique({ where: { id } });
  if (!q) return NextResponse.json({ error: "Devis introuvable" }, { status: 404 });
  let pdf: Uint8Array;
  try { pdf = q.pdfPath ? await readStored(q.pdfPath) : await buildQuotePdf(id); } catch { pdf = await buildQuotePdf(id); }
  return new NextResponse(Buffer.from(pdf), { headers: { "Content-Type": "application/pdf", "Content-Disposition": `inline; filename="${q.number}.pdf"`, "Cache-Control": "private, no-store" } });
}
