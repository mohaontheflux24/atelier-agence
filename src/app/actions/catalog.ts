"use server";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { assertAdmin } from "@/lib/auth";
import { fd, run } from "@/lib/action";
import { parseEuros } from "@/lib/money";
import { slugify } from "@/lib/utils";

const lines = (t: string) => t.split("\n").map((x) => x.trim()).filter(Boolean);
const money = (v: string, label: string) => { const c = parseEuros(v); if (c === null || c < 0) throw new Error(`${label} : montant invalide`); return c; };

export async function updatePack(id: string, form: FormData) {
  return run(async () => {
    await assertAdmin();
    const f = fd(form);
    const data = z.object({ name: z.string().min(1), tagline: z.string(), audience: z.string(), pagesLabel: z.string(), badge: z.string() }).parse({ name: f.s("name"), tagline: f.s("tagline"), audience: f.s("audience"), pagesLabel: f.s("pagesLabel"), badge: f.s("badge") });
    if (f.b("highlighted")) await db.pack.updateMany({ where: { id: { not: id } }, data: { highlighted: false } });
    await db.pack.update({
      where: { id },
      data: {
        ...data, price: money(f.s("price") || "0", "Prix"), maxPages: Math.max(1, f.n("maxPages", 1)), revisionsIncluded: Math.max(0, f.n("revisionsIncluded", 0)),
        deliveryDays: Math.max(1, f.n("deliveryDays", 14)), features: lines(f.raw("features")), excluded: lines(f.raw("excluded")), highlighted: f.b("highlighted"), active: f.b("active"),
      },
    });
    revalidatePath("/packs");
    return { ok: true, message: "Pack mis à jour" };
  });
}

const OptionInput = (form: FormData) => {
  const f = fd(form);
  return {
    name: z.string().min(1, "Nom requis").max(120).parse(f.s("name")),
    description: f.raw("description").trim().slice(0, 1000),
    price: money(f.s("price") || "0", "Prix"),
    category: z.enum(["VISIBILITY", "DESIGN", "FEATURE", "SERVICE"]).parse(f.s("category")),
    billing: z.enum(["ONE_TIME", "MONTHLY", "YEARLY"]).parse(f.s("billing")),
    durationMonths: f.s("durationMonths") ? Math.max(1, f.n("durationMonths", 1)) : null,
    unit: f.s("unit").slice(0, 30),
    includes: lines(f.raw("includes")),
    featured: f.b("featured"),
    requiresExternal: f.b("requiresExternal"),
    active: f.b("active"),
  };
};

export async function createOption(form: FormData) {
  return run(async () => {
    await assertAdmin();
    const data = OptionInput(form);
    let slug = slugify(data.name) || "option";
    if (await db.option.findUnique({ where: { slug } })) slug = `${slug}-${Date.now().toString(36)}`;
    const max = await db.option.aggregate({ _max: { sortOrder: true } });
    await db.option.create({ data: { ...data, slug, sortOrder: (max._max.sortOrder ?? 0) + 1 } });
    revalidatePath("/options");
    return { ok: true, message: "Option créée" };
  });
}

export async function updateOption(id: string, form: FormData) {
  return run(async () => {
    await assertAdmin();
    await db.option.update({ where: { id }, data: OptionInput(form) });
    revalidatePath("/options");
    return { ok: true, message: "Option mise à jour" };
  });
}

export async function deleteOption(id: string) {
  return run(async () => {
    await assertAdmin();
    const used = await db.projectOption.count({ where: { optionId: id } });
    if (used) {
      await db.option.update({ where: { id }, data: { active: false } });
      return { ok: true, message: `Option utilisée dans ${used} projet(s) : désactivée plutôt que supprimée` };
    }
    await db.option.delete({ where: { id } });
    revalidatePath("/options");
    return { ok: true, message: "Option supprimée" };
  });
}

export async function moveOption(id: string, dir: -1 | 1) {
  return run(async () => {
    await assertAdmin();
    const all = await db.option.findMany({ orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }] });
    const i = all.findIndex((o) => o.id === id);
    const j = i + dir;
    if (i < 0 || j < 0 || j >= all.length) return { ok: true, message: "" };
    [all[i], all[j]] = [all[j], all[i]];
    await db.$transaction(all.map((o, k) => db.option.update({ where: { id: o.id }, data: { sortOrder: k } })));
    revalidatePath("/options");
    return { ok: true, message: "" };
  });
}

export async function updateComparison(form: FormData) {
  return run(async () => {
    await assertAdmin();
    const f = fd(form);
    const slugs = f.s("slugs").split(",").filter(Boolean);
    const rows = lines(f.raw("matrix")).map((l) => {
      const parts = l.split("|").map((x) => x.trim());
      const values: Record<string, string> = {};
      slugs.forEach((s, i) => { const v = parts[i + 1] ?? ""; values[s] = /^(✓|oui|yes|x)$/i.test(v) ? "yes" : !v || /^(—|-|non|no)$/i.test(v) ? "no" : v.slice(0, 60); });
      return { label: parts[0].slice(0, 120), values };
    }).filter((r) => r.label);
    if (!rows.length) return { ok: false, message: "Le comparatif ne peut pas être vide" };
    await db.settings.update({ where: { id: "default" }, data: { comparison: rows } });
    revalidatePath("/packs");
    revalidatePath("/offres");
    return { ok: true, message: "Comparatif mis à jour" };
  });
}
