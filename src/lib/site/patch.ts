import { z } from "zod";
import { newId, safeParseSiteDoc, type SiteDoc } from "./schema";

/**
 * Opérations de modification ciblées sur un SiteDoc.
 * Chemin : segments séparés par "/". Dans un tableau, un segment désigne un élément
 * par son id (ou slug pour les pages, "home" ou "" = accueil), sinon par son index.
 * Exemples :
 *   theme/colors/primary
 *   pages/home/sections/hero_ab12/props/title
 *   pages/services/sections/1/props/items/0/price
 */
export const OpSchema = z.discriminatedUnion("op", [
  z.object({ op: z.literal("set"), path: z.string().min(1), value: z.unknown() }),
  z.object({ op: z.literal("insert"), path: z.string().min(1), index: z.number().int().optional(), value: z.unknown() }),
  z.object({ op: z.literal("remove"), path: z.string().min(1) }),
  z.object({ op: z.literal("move"), path: z.string().min(1), to: z.number().int() }),
]);
export type Op = z.infer<typeof OpSchema>;

type Container = Record<string, unknown> | unknown[];

function findIndex(arr: unknown[], seg: string): number {
  const byKey = arr.findIndex((el) => {
    if (!el || typeof el !== "object") return false;
    const o = el as Record<string, unknown>;
    if (o.id === seg) return true;
    if ("slug" in o && (o.slug === seg || (seg === "home" && o.slug === ""))) return true;
    return false;
  });
  if (byKey >= 0) return byKey;
  if (/^\d+$/.test(seg)) {
    const i = parseInt(seg, 10);
    return i < arr.length ? i : -1;
  }
  return -1;
}

function resolveParent(doc: unknown, path: string): { parent: Container; key: string | number } {
  const segs = path.split("/").filter((s, i) => s !== "" || i > 0);
  if (!segs.length) throw new Error("Chemin vide");
  let cur: unknown = doc;
  for (let i = 0; i < segs.length - 1; i++) {
    const seg = segs[i];
    if (Array.isArray(cur)) {
      const idx = findIndex(cur, seg);
      if (idx < 0) throw new Error(`Élément introuvable : ${segs.slice(0, i + 1).join("/")}`);
      cur = cur[idx];
    } else if (cur && typeof cur === "object") {
      const o = cur as Record<string, unknown>;
      if (!(seg in o) || o[seg] === null || typeof o[seg] !== "object") {
        // crée l'objet intermédiaire (ex : props/ctaSecondary)
        o[seg] = {};
      }
      cur = o[seg];
    } else throw new Error(`Chemin invalide : ${path}`);
  }
  const last = segs[segs.length - 1];
  if (Array.isArray(cur)) {
    const idx = findIndex(cur, last);
    return { parent: cur, key: idx >= 0 ? idx : last === "-" ? cur.length : -1 };
  }
  if (cur && typeof cur === "object") return { parent: cur as Record<string, unknown>, key: last };
  throw new Error(`Chemin invalide : ${path}`);
}

function getAt(doc: unknown, path: string): unknown {
  const { parent, key } = resolveParent(doc, path);
  if (Array.isArray(parent)) return typeof key === "number" && key >= 0 ? parent[key] : undefined;
  return (parent as Record<string, unknown>)[key as string];
}

function ensureIds(v: unknown, prefix: string): unknown {
  if (v && typeof v === "object" && !Array.isArray(v)) {
    const o = v as Record<string, unknown>;
    if ("type" in o && "props" in o && !o.id) o.id = newId(String(o.type).slice(0, 3));
    if ("sections" in o && "slug" in o) {
      if (!o.id) o.id = newId("p");
      if (Array.isArray(o.sections)) o.sections = o.sections.map((s) => ensureIds(s, "s"));
      if (!o.seo) o.seo = { title: "", description: "", keywords: [], ogImage: "", noindex: false };
    }
  }
  return v ?? newId(prefix);
}

export function applyOps(doc: SiteDoc, ops: Op[]): { doc: SiteDoc; applied: number; errors: string[] } {
  const draft = structuredClone(doc) as unknown as Record<string, unknown>;
  const errors: string[] = [];
  let applied = 0;
  for (const op of ops) {
    try {
      if (op.op === "set") {
        const { parent, key } = resolveParent(draft, op.path);
        if (Array.isArray(parent)) {
          if (typeof key !== "number" || key < 0) throw new Error(`Index introuvable : ${op.path}`);
          parent[key] = ensureIds(structuredClone(op.value), "s");
        } else (parent as Record<string, unknown>)[key as string] = ensureIds(structuredClone(op.value), "s");
      } else if (op.op === "insert") {
        const target = getAt(draft, op.path);
        if (!Array.isArray(target)) throw new Error(`Pas une liste : ${op.path}`);
        const idx = op.index === undefined ? target.length : Math.max(0, Math.min(target.length, op.index));
        target.splice(idx, 0, ensureIds(structuredClone(op.value), "s"));
      } else if (op.op === "remove") {
        const { parent, key } = resolveParent(draft, op.path);
        if (Array.isArray(parent)) {
          if (typeof key !== "number" || key < 0) throw new Error(`Élément introuvable : ${op.path}`);
          parent.splice(key, 1);
        } else delete (parent as Record<string, unknown>)[key as string];
      } else if (op.op === "move") {
        const { parent, key } = resolveParent(draft, op.path);
        if (!Array.isArray(parent) || typeof key !== "number" || key < 0) throw new Error(`Déplacement impossible : ${op.path}`);
        const [el] = parent.splice(key, 1);
        parent.splice(Math.max(0, Math.min(parent.length, op.to)), 0, el);
      }
      applied++;
    } catch (e) {
      errors.push(e instanceof Error ? e.message : String(e));
    }
  }
  const parsed = safeParseSiteDoc(draft);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    return { doc, applied: 0, errors: [...errors, `Document invalide après modification (${issue.path.join(".")} : ${issue.message}). Aucune modification appliquée.`] };
  }
  return { doc: fixAnchors(parsed.data), applied, errors };
}

/** Remplace les ancres (#reservation, #devis, #contact…) pointant vers une autre page par un lien de page. */
export function fixAnchors(doc: SiteDoc): SiteDoc {
  const anchorPage = new Map<string, string>();
  const anchorOf = (t: string, props: Record<string, unknown>) =>
    (typeof props.anchor === "string" && props.anchor) || ({ contact: "contact", booking: "reservation", quote: "devis", menu: "carte" } as Record<string, string>)[t] || t;
  for (const p of doc.pages) for (const s of p.sections) { const a = anchorOf(s.type, s.props); if (!anchorPage.has(a)) anchorPage.set(a, p.slug); }
  const visit = (v: unknown, pageSlug: string): unknown => {
    if (Array.isArray(v)) return v.map((x) => visit(x, pageSlug));
    if (v && typeof v === "object") {
      const o = { ...(v as Record<string, unknown>) };
      for (const k of Object.keys(o)) {
        if (k === "href" && typeof o[k] === "string" && (o[k] as string).startsWith("#")) {
          const a = (o[k] as string).slice(1);
          const onPage = doc.pages.find((p) => p.slug === pageSlug)?.sections.some((s) => anchorOf(s.type, s.props) === a);
          if (!onPage && anchorPage.has(a)) o[k] = `page:${anchorPage.get(a)}`;
        } else o[k] = visit(o[k], pageSlug);
      }
      return o;
    }
    return v;
  };
  return {
    ...doc,
    pages: doc.pages.map((p) => ({ ...p, sections: p.sections.map((s) => visit(s, p.slug) as typeof s) })),
  };
}

/** Résumé compact du document pour le contexte IA : structure + chemins utilisables. */
export function outline(doc: SiteDoc): string {
  return doc.pages
    .map((p) => `page "${p.slug || "home"}" (${p.title}) id=${p.id}\n` + p.sections.map((s, i) => `  [${i}] ${s.type}/${s.variant ?? ""} id=${s.id}${s.hidden ? " (masquée)" : ""}`).join("\n"))
    .join("\n");
}
