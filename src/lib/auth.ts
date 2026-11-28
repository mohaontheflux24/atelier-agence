import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { SESSION_COOKIE, verifySession, type SessionPayload } from "./session";

export async function getSession(): Promise<SessionPayload | null> {
  const jar = await cookies();
  return verifySession(jar.get(SESSION_COOKIE)?.value);
}

/** À appeler en tête de chaque server action / route admin (défense en profondeur en plus du middleware). */
export async function requireAdmin(): Promise<SessionPayload> {
  const s = await getSession();
  if (!s) redirect("/login");
  return s;
}

export class AuthError extends Error {}

export async function assertAdmin(): Promise<SessionPayload> {
  const s = await getSession();
  if (!s) throw new AuthError("Non authentifié");
  return s;
}
