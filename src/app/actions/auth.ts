"use server";
import bcrypt from "bcryptjs";
import { cookies } from "next/headers";
import { db } from "@/lib/db";
import { signSession, SESSION_COOKIE, SESSION_MAX_AGE } from "@/lib/session";
import { fd, run } from "@/lib/action";

const attempts = new Map<string, { n: number; until: number }>();

export async function login(form: FormData) {
  return run(async () => {
    const f = fd(form);
    const email = f.s("email").toLowerCase();
    const password = f.raw("password");
    const next = f.s("next");
    const a = attempts.get(email);
    if (a && a.until > Date.now()) return { ok: false, message: "Trop de tentatives. Réessayez dans quelques minutes." };
    const user = await db.user.findUnique({ where: { email } });
    const valid = user ? await bcrypt.compare(password, user.passwordHash) : (await bcrypt.compare(password, "$2a$12$abcdefghijklmnopqrstuuOLu3A8B3TQcfq3iE7lWTzL0.H1eFZ6i"), false);
    if (!user || !valid) {
      const n = (a?.n ?? 0) + 1;
      attempts.set(email, { n, until: n >= 5 ? Date.now() + 5 * 60_000 : 0 });
      return { ok: false, message: "Email ou mot de passe incorrect." };
    }
    attempts.delete(email);
    const token = await signSession({ sub: user.id, email: user.email, name: user.name });
    (await cookies()).set(SESSION_COOKIE, token, { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: SESSION_MAX_AGE });
    return { ok: true, message: "", redirect: next.startsWith("/") && !next.startsWith("//") ? next : "/" };
  });
}

export async function logout() {
  (await cookies()).delete(SESSION_COOKIE);
  return { ok: true as const, message: "", redirect: "/login" };
}
