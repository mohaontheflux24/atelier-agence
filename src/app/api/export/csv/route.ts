import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getSession } from "@/lib/auth";

const cell = (v: unknown) => { const s = v === null || v === undefined ? "" : String(v); return /[;"\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
const eur = (c: number) => (c / 100).toFixed(2).replace(".", ",");

/** Exports CSV (séparateur ;, compatible Excel FR). */
export async function GET(req: Request) {
  if (!(await getSession())) return new NextResponse("Non authentifié", { status: 401 });
  const type = new URL(req.url).searchParams.get("type");
  let rows: unknown[][] = [];
  if (type === "payments") {
    const list = await db.payment.findMany({ include: { client: true, project: true }, orderBy: { date: "desc" } });
    rows = [["Date", "Client", "Projet", "Type", "Statut", "Montant (€)", "Moyen", "Notes"], ...list.map((p) => [p.date.toISOString().slice(0, 10), p.client.company, p.project?.name ?? "", p.type, p.status, eur(p.amount), p.method, p.notes])];
  } else if (type === "invoices") {
    const list = await db.invoice.findMany({ include: { client: true }, orderBy: { issuedAt: "desc" } });
    rows = [["Numéro", "Date", "Client", "Libellé", "Total (€)", "Statut", "Échéance"], ...list.map((i) => [i.number, i.issuedAt.toISOString().slice(0, 10), i.client.company, i.label, eur(i.total), i.status, i.dueAt?.toISOString().slice(0, 10) ?? ""])];
  } else if (type === "expenses") {
    const list = await db.expense.findMany({ orderBy: { date: "desc" } });
    rows = [["Date", "Libellé", "Catégorie", "Montant (€)", "Notes"], ...list.map((e) => [e.date.toISOString().slice(0, 10), e.label, e.category, eur(e.amount), e.notes])];
  } else if (type === "clients") {
    const list = await db.client.findMany({ orderBy: { company: "asc" } });
    rows = [["Entreprise", "Prénom", "Nom", "Secteur", "Téléphone", "Email", "Adresse", "CP", "Ville", "Statut", "Créé le"], ...list.map((c) => [c.company, c.firstName, c.lastName, c.sector, c.phone, c.email, c.address, c.postalCode, c.city, c.status, c.createdAt.toISOString().slice(0, 10)])];
  } else return new NextResponse("Type inconnu", { status: 400 });
  const csv = "﻿" + rows.map((r) => r.map(cell).join(";")).join("\r\n");
  return new NextResponse(csv, { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="${type}-${new Date().toISOString().slice(0, 10)}.csv"` } });
}
