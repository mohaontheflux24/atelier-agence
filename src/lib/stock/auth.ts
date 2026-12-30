import "server-only";
import { cookies } from "next/headers";
import { db } from "@/lib/db";
import { SHOP_COOKIE, verifyShopSession } from "./session";

export class ShopAuthError extends Error {}

/** Magasin du lien, s'il est actif (sans vérifier la connexion). */
export async function shopByToken(token: string) {
  if (!/^[A-Za-z0-9_-]{20,64}$/.test(token)) return null;
  const shop = await db.stockShop.findUnique({ where: { token } });
  return shop && shop.active ? shop : null;
}

/** Le visiteur est-il connecté à CE magasin ? */
export async function shopSessionFor(shop: { id: string; sessionVersion: number }): Promise<boolean> {
  const jar = await cookies();
  const s = await verifyShopSession(jar.get(SHOP_COOKIE)?.value);
  return !!s && s.shopId === shop.id && s.version === shop.sessionVersion;
}

/** À appeler en tête de chaque action du magasin. */
export async function requireShop(token: string) {
  const shop = await shopByToken(token);
  if (!shop) throw new ShopAuthError("Lien de stock invalide ou désactivé.");
  if (!(await shopSessionFor(shop))) throw new ShopAuthError("Session expirée : entrez à nouveau le code du magasin.");
  return shop;
}
