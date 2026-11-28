import { ZodError } from "zod";
import { isRedirectError } from "next/dist/client/components/redirect-error";

export type ActionResult<T = unknown> =
  | { ok: true; message?: string; redirect?: string; data?: T }
  | { ok: false; message: string };

/** Exécute une server action en convertissant les erreurs en message lisible. */
export async function run<T>(fn: () => Promise<ActionResult<T> | void>): Promise<ActionResult<T>> {
  try {
    const r = await fn();
    return r ?? { ok: true };
  } catch (e) {
    if (isRedirectError(e)) throw e;
    if (e instanceof ZodError) {
      const i = e.issues[0];
      return { ok: false, message: `${i.path.join(".") ? i.path.join(".") + " : " : ""}${i.message}` };
    }
    console.error("[action]", e);
    return { ok: false, message: e instanceof Error ? e.message : "Une erreur est survenue" };
  }
}

/** Récupère proprement les champs d'un FormData. */
export function fd(form: FormData) {
  return {
    s: (k: string, d = "") => { const v = form.get(k); return typeof v === "string" ? v.trim() : d; },
    raw: (k: string) => { const v = form.get(k); return typeof v === "string" ? v : ""; },
    b: (k: string) => { const v = form.get(k); return v === "on" || v === "true" || v === "1"; },
    n: (k: string, d = 0) => { const v = form.get(k); const n = typeof v === "string" ? parseInt(v, 10) : NaN; return Number.isFinite(n) ? n : d; },
    all: (k: string) => form.getAll(k).filter((v): v is string => typeof v === "string"),
    file: (k: string) => { const v = form.get(k); return v instanceof File && v.size > 0 ? v : null; },
    files: (k: string) => form.getAll(k).filter((v): v is File => v instanceof File && v.size > 0),
  };
}
