"use server";
import { randomBytes } from "crypto";
import bcrypt from "bcryptjs";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { assertAdmin } from "@/lib/auth";
import { fd, run, type ActionResult } from "@/lib/action";
import { logActivity } from "@/lib/activity";

const PIN_RE = /^\d{4,8}$/;

/** Crée l'espace stock d'un magasin client : lien privé + code PIN (4 à 8 chiffres). */
export async function createStockShop(form: FormData): Promise<ActionResult> {
  return run(async () => {
    await assertAdmin();
    const f = fd(form);
    const name = f.s("name");
    const pin = f.s("pin");
    const clientId = f.s("clientId") || null;
    if (!name) return { ok: false, message: "Nom du magasin requis" };
    if (!PIN_RE.test(pin)) return { ok: false, message: "Le code doit faire 4 à 8 chiffres" };
    if (clientId && !(await db.client.findUnique({ where: { id: clientId } }))) return { ok: false, message: "Client introuvable" };
    const shop = await db.stockShop.create({ data: { name, clientId, token: randomBytes(18).toString("base64url"), pinHash: await bcrypt.hash(pin, 10) } });
    await logActivity("STOCK_SHOP_CREATED", `Outil de stock créé : ${name}`, clientId ? { clientId } : {});
    revalidatePath("/stock");
    return { ok: true, message: `Espace stock créé pour ${shop.name}` };
  });
}

export async function resetStockPin(form: FormData): Promise<ActionResult> {
  return run(async () => {
    await assertAdmin();
    const f = fd(form);
    const pin = f.s("pin");
    if (!PIN_RE.test(pin)) return { ok: false, message: "Le code doit faire 4 à 8 chiffres" };
    await db.stockShop.update({ where: { id: f.s("id") }, data: { pinHash: await bcrypt.hash(pin, 10), failedLogins: 0, lockedUntil: null, sessionVersion: { increment: 1 } } });
    revalidatePath("/stock");
    return { ok: true, message: "Nouveau code enregistré : tous les appareils devront le saisir" };
  });
}

export async function toggleStockShop(form: FormData): Promise<ActionResult> {
  return run(async () => {
    await assertAdmin();
    const id = fd(form).s("id");
    const s = await db.stockShop.findUnique({ where: { id } });
    if (!s) return { ok: false, message: "Introuvable" };
    await db.stockShop.update({ where: { id }, data: { active: !s.active } });
    revalidatePath("/stock");
    return { ok: true, message: s.active ? "Accès désactivé" : "Accès réactivé" };
  });
}

/** Nouveau lien : l'ancien cesse de fonctionner (à faire si le lien a circulé). */
export async function regenerateStockLink(form: FormData): Promise<ActionResult> {
  return run(async () => {
    await assertAdmin();
    await db.stockShop.update({ where: { id: fd(form).s("id") }, data: { token: randomBytes(18).toString("base64url") } });
    revalidatePath("/stock");
    return { ok: true, message: "Nouveau lien créé : l'ancien ne fonctionne plus" };
  });
}

export async function deleteStockShop(form: FormData): Promise<ActionResult> {
  return run(async () => {
    await assertAdmin();
    await db.stockShop.delete({ where: { id: fd(form).s("id") } });
    revalidatePath("/stock");
    return { ok: true, message: "Espace stock supprimé" };
  });
}
