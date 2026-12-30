"use server";
import { cookies } from "next/headers";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { db } from "@/lib/db";
import { run, type ActionResult } from "@/lib/action";
import { requireShop, shopByToken } from "@/lib/stock/auth";
import { SHOP_COOKIE, SHOP_COOKIE_MAX_AGE, signShopSession } from "@/lib/stock/session";
import { normCode, parseTable, rowsFromTable } from "@/lib/stock/core";

/* ───────── Types renvoyés à l'écran du magasin ───────── */

export type StockItemDTO = {
  id: string; barcode: string; reference: string; name: string; brand: string; category: string; location: string;
  quantity: number; minQuantity: number; price: number; supplier: string; notes: string; updatedAt: string;
};
export type StockMovementDTO = { id: string; itemId: string; itemName: string; itemRef: string; kind: string; delta: number; balance: number; note: string; createdAt: string };
export type StockOrderDTO = { id: string; itemId: string | null; reference: string; name: string; quantity: number; customer: string; phone: string; status: string; notes: string; createdAt: string };

type ItemRow = { id: string; barcode: string; reference: string; name: string; brand: string; category: string; location: string; quantity: number; minQuantity: number; price: number; supplier: string; notes: string; updatedAt: Date };
const itemDTO = (i: ItemRow): StockItemDTO => ({ ...i, updatedAt: i.updatedAt.toISOString() });

async function movementDTOs(shopId: string, take = 150): Promise<StockMovementDTO[]> {
  const ms = await db.stockMovement.findMany({ where: { shopId }, orderBy: { createdAt: "desc" }, take, include: { item: { select: { name: true, reference: true } } } });
  return ms.map((m) => ({ id: m.id, itemId: m.itemId, itemName: m.item.name, itemRef: m.item.reference, kind: m.kind, delta: m.delta, balance: m.balance, note: m.note, createdAt: m.createdAt.toISOString() }));
}

export async function loadShopData(token: string): Promise<{ items: StockItemDTO[]; orders: StockOrderDTO[]; movements: StockMovementDTO[] }> {
  const shop = await requireShop(token);
  const [items, orders, movements] = await Promise.all([
    db.stockItem.findMany({ where: { shopId: shop.id }, orderBy: { name: "asc" } }),
    db.stockOrder.findMany({ where: { shopId: shop.id, status: { in: ["TODO", "ORDERED", "RECEIVED"] } }, orderBy: { createdAt: "desc" } }),
    movementDTOs(shop.id),
  ]);
  return {
    items: items.map(itemDTO),
    orders: orders.map((o) => ({ id: o.id, itemId: o.itemId, reference: o.reference, name: o.name, quantity: o.quantity, customer: o.customer, phone: o.phone, status: o.status, notes: o.notes, createdAt: o.createdAt.toISOString() })),
    movements,
  };
}

/* ───────── Connexion ───────── */

const MAX_TRIES = 5;
const LOCK_MINUTES = 10;

export async function loginShop(token: string, pin: string): Promise<ActionResult> {
  return run(async () => {
    const shop = await shopByToken(token);
    if (!shop) return { ok: false, message: "Lien de stock invalide ou désactivé." };
    if (shop.lockedUntil && shop.lockedUntil > new Date()) {
      const min = Math.ceil((shop.lockedUntil.getTime() - Date.now()) / 60000);
      return { ok: false, message: `Trop d'essais. Réessayez dans ${min} min.` };
    }
    const ok = await bcrypt.compare(pin.trim(), shop.pinHash);
    if (!ok) {
      const failed = shop.failedLogins + 1;
      const lock = failed >= MAX_TRIES;
      await db.stockShop.update({ where: { id: shop.id }, data: { failedLogins: lock ? 0 : failed, lockedUntil: lock ? new Date(Date.now() + LOCK_MINUTES * 60000) : null } });
      return { ok: false, message: lock ? `Code incorrect. Accès bloqué ${LOCK_MINUTES} minutes.` : `Code incorrect (${MAX_TRIES - failed} essai${MAX_TRIES - failed > 1 ? "s" : ""} restant${MAX_TRIES - failed > 1 ? "s" : ""}).` };
    }
    await db.stockShop.update({ where: { id: shop.id }, data: { failedLogins: 0, lockedUntil: null } });
    const jar = await cookies();
    jar.set(SHOP_COOKIE, await signShopSession(shop.id, shop.sessionVersion), { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/s", maxAge: SHOP_COOKIE_MAX_AGE });
    return { ok: true, message: "" };
  });
}

export async function logoutShop(): Promise<ActionResult> {
  const jar = await cookies();
  jar.set(SHOP_COOKIE, "", { path: "/s", maxAge: 0 });
  return { ok: true, message: "" };
}

/* ───────── Scan : entrée / sortie ───────── */

async function findByCode(shopId: string, raw: string) {
  const code = normCode(raw);
  if (!code) return null;
  const byBarcode = await db.stockItem.findFirst({ where: { shopId, barcode: code } });
  if (byBarcode) return byBarcode;
  // Référence : on compare sans espaces/tirets et sans casse (les références se tapent de plusieurs façons).
  const compact = code.replace(/[.\-/]/g, "");
  const candidates = await db.stockItem.findMany({ where: { shopId, reference: { not: "" } }, select: { id: true, reference: true } });
  const hit = candidates.find((c) => normCode(c.reference).replace(/[.\-/]/g, "") === compact);
  return hit ? db.stockItem.findUnique({ where: { id: hit.id } }) : null;
}

/** Ajoute (entrée) ou retire (sortie) une quantité d'une pièce, en une seule opération sûre. */
async function applyMove(shopId: string, itemId: string, kind: "IN" | "OUT" | "ADJUST", delta: number, note: string) {
  return db.$transaction(async (tx) => {
    const cur = await tx.stockItem.findUniqueOrThrow({ where: { id: itemId } });
    if (cur.shopId !== shopId) throw new Error("Pièce introuvable");
    if (cur.quantity + delta < 0) throw new Error(`Stock insuffisant : il reste ${cur.quantity} pièce${cur.quantity > 1 ? "s" : ""}. Corrigez le stock si le chiffre est faux.`);
    const item = await tx.stockItem.update({ where: { id: itemId }, data: { quantity: { increment: delta } } });
    const mv = await tx.stockMovement.create({ data: { shopId, itemId, kind, delta, balance: item.quantity, note: note.slice(0, 200) } });
    return { item, mv };
  });
}

export type ScanResult = { found: boolean; item?: StockItemDTO; movementId?: string; code: string };
export async function scanCode(token: string, code: string, mode: "IN" | "OUT" | "FIND", qty: number, note = ""): Promise<ActionResult<ScanResult>> {
  return run<ScanResult>(async () => {
    const shop = await requireShop(token);
    const c = normCode(code);
    if (!c) return { ok: false, message: "Code vide" };
    const item = await findByCode(shop.id, c);
    if (!item) return { ok: true, message: "", data: { found: false, code: c } };
    if (mode === "FIND") return { ok: true, message: "", data: { found: true, item: itemDTO(item), code: c } };
    const n = Math.max(1, Math.min(9999, Math.floor(qty) || 1));
    const { item: after, mv } = await applyMove(shop.id, item.id, mode, mode === "IN" ? n : -n, note);
    return { ok: true, message: "", data: { found: true, item: itemDTO(after), movementId: mv.id, code: c } };
  });
}

/** Entrée / sortie / correction depuis la fiche d'une pièce (sans scanner). */
export async function moveItem(token: string, itemId: string, kind: "IN" | "OUT" | "SET", qty: number, note = ""): Promise<ActionResult<{ item: StockItemDTO; movementId: string }>> {
  return run(async () => {
    const shop = await requireShop(token);
    const n = Math.max(0, Math.min(99999, Math.floor(qty) || 0));
    let delta = kind === "IN" ? n : -n;
    if (kind === "SET") {
      const cur = await db.stockItem.findFirst({ where: { id: itemId, shopId: shop.id } });
      if (!cur) return { ok: false, message: "Pièce introuvable" };
      delta = n - cur.quantity;
      if (delta === 0) return { ok: true, message: "Quantité inchangée", data: { item: itemDTO(cur), movementId: "" } };
    } else if (n === 0) return { ok: false, message: "Indiquez une quantité" };
    const { item, mv } = await applyMove(shop.id, itemId, kind === "SET" ? "ADJUST" : kind, delta, note || (kind === "SET" ? "Correction d'inventaire" : ""));
    return { ok: true, message: "", data: { item: itemDTO(item), movementId: mv.id } };
  });
}

/** Annule un mouvement (erreur de scan) : la quantité revient à l'état d'avant. */
export async function undoMovement(token: string, movementId: string): Promise<ActionResult<{ item: StockItemDTO }>> {
  return run(async () => {
    const shop = await requireShop(token);
    const item = await db.$transaction(async (tx) => {
      const mv = await tx.stockMovement.findFirst({ where: { id: movementId, shopId: shop.id } });
      if (!mv) throw new Error("Mouvement introuvable (déjà annulé ?)");
      const cur = await tx.stockItem.findUniqueOrThrow({ where: { id: mv.itemId } });
      if (cur.quantity - mv.delta < 0) throw new Error("Annulation impossible : le stock deviendrait négatif.");
      await tx.stockMovement.delete({ where: { id: mv.id } });
      return tx.stockItem.update({ where: { id: mv.itemId }, data: { quantity: { increment: -mv.delta } } });
    });
    return { ok: true, message: "Mouvement annulé", data: { item: itemDTO(item) } };
  });
}

/* ───────── Fiches pièces ───────── */

const ItemInput = z.object({
  id: z.string().optional(),
  barcode: z.string().max(64).default(""),
  reference: z.string().max(80).default(""),
  name: z.string().trim().min(1, "Désignation requise").max(200),
  brand: z.string().max(80).default(""),
  category: z.string().max(80).default(""),
  location: z.string().max(80).default(""),
  quantity: z.number().int().min(0).max(999999).default(0),
  minQuantity: z.number().int().min(0).max(999999).default(0),
  price: z.number().int().min(0).max(100000000).default(0),
  supplier: z.string().max(120).default(""),
  notes: z.string().max(1000).default(""),
});

export async function saveItem(token: string, input: z.input<typeof ItemInput>): Promise<ActionResult<{ item: StockItemDTO }>> {
  return run(async () => {
    const shop = await requireShop(token);
    const v = ItemInput.parse(input);
    const barcode = normCode(v.barcode);
    if (barcode) {
      const dup = await db.stockItem.findFirst({ where: { shopId: shop.id, barcode, ...(v.id ? { NOT: { id: v.id } } : {}) } });
      if (dup) return { ok: false, message: `Ce code-barres est déjà utilisé par « ${dup.name} ».` };
    }
    const data = { barcode, reference: v.reference.trim(), name: v.name, brand: v.brand.trim(), category: v.category.trim(), location: v.location.trim(), minQuantity: v.minQuantity, price: v.price, supplier: v.supplier.trim(), notes: v.notes };
    if (v.id) {
      const cur = await db.stockItem.findFirst({ where: { id: v.id, shopId: shop.id } });
      if (!cur) return { ok: false, message: "Pièce introuvable" };
      await db.stockItem.update({ where: { id: cur.id }, data });
      // Une quantité modifiée dans la fiche est enregistrée comme correction, pour garder l'historique juste.
      if (v.quantity !== cur.quantity) await applyMove(shop.id, cur.id, "ADJUST", v.quantity - cur.quantity, "Correction depuis la fiche");
      const item = await db.stockItem.findUniqueOrThrow({ where: { id: cur.id } });
      return { ok: true, message: "Pièce enregistrée", data: { item: itemDTO(item) } };
    }
    const created = await db.stockItem.create({ data: { ...data, shopId: shop.id, quantity: 0 } });
    if (v.quantity > 0) await applyMove(shop.id, created.id, "IN", v.quantity, "Création de la fiche");
    const item = await db.stockItem.findUniqueOrThrow({ where: { id: created.id } });
    return { ok: true, message: "Pièce ajoutée au stock", data: { item: itemDTO(item) } };
  });
}

export async function deleteItem(token: string, itemId: string): Promise<ActionResult> {
  return run(async () => {
    const shop = await requireShop(token);
    const r = await db.stockItem.deleteMany({ where: { id: itemId, shopId: shop.id } });
    return r.count ? { ok: true, message: "Pièce supprimée" } : { ok: false, message: "Pièce introuvable" };
  });
}

/** Import d'un fichier CSV ou d'un collage Excel : met à jour les pièces connues (code-barres ou référence), crée les autres. */
export async function importItems(token: string, text: string, mode: "replace" | "add"): Promise<ActionResult<{ created: number; updated: number; skipped: number }>> {
  return run(async () => {
    const shop = await requireShop(token);
    if (text.length > 5_000_000) return { ok: false, message: "Fichier trop gros (5 Mo maximum)." };
    const { rows, skipped, mapped } = rowsFromTable(parseTable(text));
    if (!rows.length) return { ok: false, message: "Aucune ligne reconnue. La première ligne doit contenir les titres des colonnes (Référence, Désignation, Quantité…)." };
    if (!mapped.includes("name") && !mapped.includes("reference") && !mapped.includes("barcode")) return { ok: false, message: "Colonnes non reconnues : il faut au moins « Désignation », « Référence » ou « Code-barres »." };
    const existing = await db.stockItem.findMany({ where: { shopId: shop.id }, select: { id: true, barcode: true, reference: true, quantity: true } });
    const byBarcode = new Map(existing.filter((e) => e.barcode).map((e) => [e.barcode, e]));
    const byRef = new Map(existing.filter((e) => e.reference).map((e) => [normCode(e.reference), e]));
    let created = 0, updated = 0;
    const hasQty = mapped.includes("quantity");
    for (const r of rows.slice(0, 20000)) {
      const hit = (r.barcode && byBarcode.get(r.barcode)) || (r.reference && byRef.get(normCode(r.reference))) || null;
      const fields = {
        ...(r.barcode ? { barcode: r.barcode } : {}), ...(r.reference ? { reference: r.reference } : {}), name: r.name,
        ...(r.brand ? { brand: r.brand } : {}), ...(r.category ? { category: r.category } : {}), ...(r.location ? { location: r.location } : {}),
        ...(mapped.includes("minQuantity") ? { minQuantity: r.minQuantity } : {}), ...(mapped.includes("price") ? { price: r.price } : {}), ...(r.supplier ? { supplier: r.supplier } : {}),
      };
      if (hit) {
        await db.stockItem.update({ where: { id: hit.id }, data: fields });
        if (hasQty) {
          const delta = mode === "replace" ? r.quantity - hit.quantity : r.quantity;
          if (delta) { await applyMove(shop.id, hit.id, mode === "replace" ? "ADJUST" : "IN", delta, "Import"); hit.quantity += delta; }
        }
        updated++;
      } else {
        const it = await db.stockItem.create({ data: { ...fields, shopId: shop.id, quantity: 0 } });
        if (r.quantity > 0) await applyMove(shop.id, it.id, "IN", r.quantity, "Import");
        if (it.barcode) byBarcode.set(it.barcode, { ...it, quantity: r.quantity });
        if (it.reference) byRef.set(normCode(it.reference), { ...it, quantity: r.quantity });
        created++;
      }
    }
    return { ok: true, message: `Import terminé : ${created} pièce${created > 1 ? "s" : ""} ajoutée${created > 1 ? "s" : ""}, ${updated} mise${updated > 1 ? "s" : ""} à jour${skipped ? `, ${skipped} ligne${skipped > 1 ? "s" : ""} ignorée${skipped > 1 ? "s" : ""}` : ""}.`, data: { created, updated, skipped } };
  });
}

/* ───────── Pièces à commander (demandes clients) ───────── */

const OrderInput = z.object({
  itemId: z.string().nullable().default(null),
  reference: z.string().max(80).default(""),
  name: z.string().trim().min(1, "Indiquez la pièce").max(200),
  quantity: z.number().int().min(1).max(9999).default(1),
  customer: z.string().max(120).default(""),
  phone: z.string().max(40).default(""),
  notes: z.string().max(500).default(""),
});

export async function createOrder(token: string, input: z.input<typeof OrderInput>): Promise<ActionResult<{ order: StockOrderDTO }>> {
  return run(async () => {
    const shop = await requireShop(token);
    const v = OrderInput.parse(input);
    if (v.itemId && !(await db.stockItem.findFirst({ where: { id: v.itemId, shopId: shop.id } }))) v.itemId = null;
    const o = await db.stockOrder.create({ data: { ...v, shopId: shop.id } });
    return { ok: true, message: "Ajoutée à la liste « À commander »", data: { order: { id: o.id, itemId: o.itemId, reference: o.reference, name: o.name, quantity: o.quantity, customer: o.customer, phone: o.phone, status: o.status, notes: o.notes, createdAt: o.createdAt.toISOString() } } };
  });
}

/** Change le statut d'une commande. « Reçue » ajoute la quantité au stock si la pièce a une fiche. */
export async function setOrderStatus(token: string, orderId: string, status: "TODO" | "ORDERED" | "RECEIVED" | "DONE" | "CANCELED"): Promise<ActionResult<{ item?: StockItemDTO }>> {
  return run(async () => {
    const shop = await requireShop(token);
    const o = await db.stockOrder.findFirst({ where: { id: orderId, shopId: shop.id } });
    if (!o) return { ok: false, message: "Commande introuvable" };
    await db.stockOrder.update({ where: { id: o.id }, data: { status } });
    if (status === "RECEIVED" && o.status !== "RECEIVED" && o.itemId) {
      const { item } = await applyMove(shop.id, o.itemId, "IN", o.quantity, `Commande reçue${o.customer ? ` — ${o.customer}` : ""}`);
      return { ok: true, message: `Reçue : +${o.quantity} en stock`, data: { item: itemDTO(item) } };
    }
    return { ok: true, message: "" };
  });
}
