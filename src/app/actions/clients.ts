"use server";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { assertAdmin } from "@/lib/auth";
import { fd, run } from "@/lib/action";
import { logActivity } from "@/lib/activity";
import { saveUpload, deleteStored } from "@/lib/storage";
import { createIntakeProject } from "@/lib/intake/create";

const ClientInput = z.object({
  firstName: z.string().max(80),
  lastName: z.string().max(80),
  company: z.string().min(1, "Nom de l'entreprise requis").max(160),
  sector: z.string().max(80),
  phone: z.string().max(40),
  email: z.union([z.literal(""), z.string().email("Email invalide")]),
  address: z.string().max(240),
  city: z.string().max(120),
  postalCode: z.string().max(12),
  website: z.string().max(240),
  notes: z.string().max(5000),
  status: z.enum(["PROSPECT", "ACTIVE", "INACTIVE", "LOST"]),
  socials: z.record(z.string()),
});

function parse(form: FormData) {
  const f = fd(form);
  return ClientInput.parse({
    firstName: f.s("firstName"), lastName: f.s("lastName"), company: f.s("company"), sector: f.s("sector"), phone: f.s("phone"),
    email: f.s("email"), address: f.s("address"), city: f.s("city"), postalCode: f.s("postalCode"), website: f.s("website"),
    notes: f.s("notes"), status: f.s("status") || "PROSPECT",
    socials: Object.fromEntries(["instagram", "facebook", "tiktok", "linkedin", "google"].map((k) => [k, f.s(`social_${k}`)]).filter(([, v]) => v)),
  });
}

export async function createClient(form: FormData) {
  return run(async () => {
    await assertAdmin();
    const data = parse(form);
    const logo = fd(form).file("logo");
    const stored = logo ? await saveUpload(logo, "uploads/logos") : null;
    const c = await db.client.create({ data: { ...data, logoPath: stored?.path ?? null } });
    await logActivity("CLIENT_CREATED", `Nouveau client : ${c.company}`, { clientId: c.id });
    revalidatePath("/clients");
    if (fd(form).b("withIntake")) {
      const p = await createIntakeProject(db, c);
      await db.client.update({ where: { id: c.id }, data: { status: "ACTIVE" } });
      await logActivity("INTAKE_SENT", `Formulaire de collecte créé pour ${c.company}`, { clientId: c.id, projectId: p.id });
      revalidatePath("/projets");
      return { ok: true, message: "Client créé — formulaire de collecte prêt à envoyer", redirect: `/projets/${p.id}?tab=collecte`, data: { id: c.id, company: c.company } };
    }
    return { ok: true, message: "Client créé", redirect: fd(form).s("stay") ? undefined : `/clients/${c.id}`, data: { id: c.id, company: c.company } };
  });
}

export async function updateClient(id: string, form: FormData) {
  return run(async () => {
    await assertAdmin();
    const data = parse(form);
    const logo = fd(form).file("logo");
    const existing = await db.client.findUniqueOrThrow({ where: { id } });
    let logoPath = existing.logoPath;
    if (logo) {
      logoPath = (await saveUpload(logo, "uploads/logos")).path;
      if (existing.logoPath) await deleteStored(existing.logoPath);
    }
    await db.client.update({ where: { id }, data: { ...data, logoPath } });
    await logActivity("CLIENT_UPDATED", `Fiche client modifiée : ${data.company}`, { clientId: id });
    revalidatePath(`/clients/${id}`);
    return { ok: true, message: "Client mis à jour" };
  });
}

export async function deleteClient(id: string) {
  return run(async () => {
    await assertAdmin();
    await db.client.delete({ where: { id } });
    revalidatePath("/clients");
    return { ok: true, message: "Client supprimé", redirect: "/clients" };
  });
}
