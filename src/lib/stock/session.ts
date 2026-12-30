// Session « magasin » : donne accès à UN stock (lien /s/<token> + code PIN), jamais à l'outil de l'agence.
// Clé dérivée différente de celle des sessions admin : un jeton magasin ne peut pas servir de session admin.
import { SignJWT, jwtVerify } from "jose";

export const SHOP_COOKIE = "stock_session";
/** Le magasin reste connecté 10 ans (jusqu'à un changement de code ou une désactivation). */
export const SHOP_SESSION_TTL = 60 * 60 * 24 * 365 * 10;
/** Durée du cookie : les navigateurs la plafonnent (~400 jours sur Chrome), on la renouvelle donc à chaque visite. */
export const SHOP_COOKIE_MAX_AGE = 60 * 60 * 24 * 400;

function key() {
  const s = process.env.AUTH_SECRET;
  if (!s || s.length < 32) throw new Error("AUTH_SECRET manquant ou trop court (32 caractères minimum).");
  return new TextEncoder().encode(`${s}::stock-shop`);
}

export async function signShopSession(shopId: string, version: number): Promise<string> {
  return new SignJWT({ scope: "stock", v: version })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(shopId)
    .setAudience("stock-shop")
    .setIssuedAt()
    .setExpirationTime(`${SHOP_SESSION_TTL}s`)
    .sign(key());
}

export async function verifyShopSession(value: string | undefined): Promise<{ shopId: string; version: number } | null> {
  if (!value) return null;
  try {
    const { payload } = await jwtVerify(value, key(), { algorithms: ["HS256"], audience: "stock-shop" });
    if (!payload.sub) return null;
    return { shopId: payload.sub, version: typeof payload.v === "number" ? payload.v : 0 };
  } catch {
    return null;
  }
}
