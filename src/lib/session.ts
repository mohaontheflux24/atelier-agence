// Compatible Edge (middleware) : aucune dépendance Node.
import { SignJWT, jwtVerify } from "jose";

export const SESSION_COOKIE = "agence_session";
const MAX_AGE = 60 * 60 * 24 * 14; // 14 jours

function secret() {
  const s = process.env.AUTH_SECRET;
  if (!s || s.length < 32) throw new Error("AUTH_SECRET manquant ou trop court (32 caractères minimum).");
  return new TextEncoder().encode(s);
}

export interface SessionPayload {
  sub: string;
  email: string;
  name: string;
}

export async function signSession(p: SessionPayload): Promise<string> {
  return new SignJWT({ email: p.email, name: p.name })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(p.sub)
    .setIssuedAt()
    .setExpirationTime(`${MAX_AGE}s`)
    .sign(secret());
}

export async function verifySession(tokenValue: string | undefined): Promise<SessionPayload | null> {
  if (!tokenValue) return null;
  try {
    const { payload } = await jwtVerify(tokenValue, secret(), { algorithms: ["HS256"] });
    if (!payload.sub) return null;
    return { sub: payload.sub, email: String(payload.email ?? ""), name: String(payload.name ?? "") };
  } catch {
    return null;
  }
}

export const SESSION_MAX_AGE = MAX_AGE;
