"use server";
import bcrypt from "bcryptjs";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { assertAdmin } from "@/lib/auth";
import { fd, run } from "@/lib/action";
import { parseEuros } from "@/lib/money";
import { saveUpload } from "@/lib/storage";
import { writeTextWithAI } from "@/lib/ai/claude";
import { testImageProvider } from "@/lib/images/provider";
import { testVercelToken } from "@/lib/deploy/vercel";

const lines = (t: string) => t.split("\n").map((x) => x.trim()).filter(Boolean);

export async function saveAgency(form: FormData) {
  return run(async () => {
    await assertAdmin();
    const f = fd(form);
    const logo = f.file("logo");
    const vat = parseFloat(f.s("vatRate").replace(",", ".") || "0");
    await db.settings.update({
      where: { id: "default" },
      data: {
        agencyName: f.s("agencyName") || "Mon Agence Web", legalName: f.s("legalName"), ownerName: f.s("ownerName"), email: f.s("email"), phone: f.s("phone"), address: f.s("address"),
        country: f.s("country") === "FR" ? "FR" : "BE", siret: f.s("siret"), vatNumber: f.s("vatNumber"), vatRate: Math.max(0, Math.round((isNaN(vat) ? 0 : vat) * 100)), vatMention: f.s("vatMention"), website: f.s("website"), iban: f.s("iban"),
        ...(logo ? { logoPath: (await saveUpload(logo, "uploads/logos")).path } : {}),
      },
    });
    revalidatePath("/", "layout");
    return { ok: true, message: "Identité de l'agence enregistrée" };
  });
}

export async function saveCommercial(form: FormData) {
  return run(async () => {
    await assertAdmin();
    const f = fd(form);
    const extra = parseEuros(f.s("extraRevisionPrice"));
    if (extra === null || extra < 0) return { ok: false, message: "Prix de modification invalide" };
    await db.settings.update({
      where: { id: "default" },
      data: {
        quotePrefix: f.s("quotePrefix") || "DEV", invoicePrefix: f.s("invoicePrefix") || "FAC", quoteValidityDays: Math.max(1, f.n("quoteValidityDays", 30)),
        depositPercent: Math.min(100, Math.max(0, f.n("depositPercent", 30))), defaultDeliveryDays: Math.max(1, f.n("defaultDeliveryDays", 14)),
        quoteConditions: f.raw("quoteConditions"), extraRevisionPrice: extra,
        revisionRules: { included: lines(f.raw("rulesIncluded")), excluded: lines(f.raw("rulesExcluded")), grouping: f.raw("rulesGrouping").trim(), notCounted: lines(f.raw("rulesNotCounted")) },
      },
    });
    revalidatePath("/parametres");
    return { ok: true, message: "Paramètres commerciaux enregistrés" };
  });
}

export async function changePassword(form: FormData) {
  return run(async () => {
    const s = await assertAdmin();
    const f = fd(form);
    const u = await db.user.findUniqueOrThrow({ where: { id: s.sub } });
    if (!(await bcrypt.compare(f.raw("current"), u.passwordHash))) return { ok: false, message: "Mot de passe actuel incorrect" };
    const next = f.raw("next");
    if (next.length < 10) return { ok: false, message: "10 caractères minimum" };
    if (next !== f.raw("confirm")) return { ok: false, message: "Les mots de passe ne correspondent pas" };
    await db.user.update({ where: { id: u.id }, data: { passwordHash: await bcrypt.hash(next, 12) } });
    return { ok: true, message: "Mot de passe modifié" };
  });
}

export async function testAI() {
  return run(async () => {
    await assertAdmin();
    const t = await writeTextWithAI("Réponds uniquement par le mot : OK");
    return { ok: true, message: `Connexion à l'IA (Claude) réussie — réponse : « ${t.slice(0, 40)} ».` };
  });
}

export async function testImages() {
  return run(async () => {
    await assertAdmin();
    return { ok: true, message: await testImageProvider() };
  });
}

export async function testVercel() {
  return run(async () => {
    await assertAdmin();
    return { ok: true, message: await testVercelToken() };
  });
}
