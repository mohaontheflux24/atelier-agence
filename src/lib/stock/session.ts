// Session « magasin » : donne accès à UN stock (lien /s/<token> + code PIN), jamais à l'outil de l'agence.
// Clé dérivée différente de celle des sessions admin : un jeton magasin ne peut pas servir de session admin.
import { SignJWT, jwtVerify } from "jose";

export const SHOP_COOKIE = "stock_session";
export const SHOP_MAX_AGE = 60 * 60 * 24 * 30; // 30 jours : l'ordinateur du magasin reste connecté

function key() {
  const s = process.env.AUTH_SECRET;
  if (!s || s.length < 32) throw new Error("AUTH_SECRET manquant ou trop court (32 caractères minimum).");
  return new TextEncoder().encode(`${s}::stock-shop`);
}

export async function signShopSession(shopId: string): Promise<string> {
  return new SignJWT({ scope: "stock" })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(shopId)
    .setAudience("stock-shop")
    .setIssuedAt()
    .setExpirationTime(`${SHOP_MAX_AGE}s`)
    .sign(key());
}

export async function verifyShopSession(value: string | undefined): Promise<string | null> {
  if (!value) return null;
  try {
    const { payload } = await jwtVerify(value, key(), { algorithms: ["HS256"], audience: "stock-shop" });
    return payload.sub ?? null;
  } catch {
    return null;
  }
}
