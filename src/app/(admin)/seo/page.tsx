import Link from "next/link";
import { Search } from "lucide-react";
import { db } from "@/lib/db";
import { PageHeader, EmptyState } from "@/components/ui/page";
import { safeParseSiteDoc } from "@/lib/site/schema";
import { auditScore, auditSite } from "@/lib/seo/audit";
import type { GbpItem } from "@/lib/gbp";
import { cn } from "@/lib/utils";

export const metadata = { title: "Google & SEO" };

export default async function SeoPage() {
  const projects = await db.project.findMany({ where: { site: { isNot: null }, status: { not: "CANCELLED" } }, include: { client: true, site: true, gbp: true, options: true }, orderBy: { updatedAt: "desc" } });
  const rows = projects.map((p) => {
    const d = safeParseSiteDoc(p.site!.doc);
    const checks = d.success ? auditSite(d.data, { domain: p.domain, published: p.status === "PUBLISHED" || p.status === "DONE" }) : [];
    const items = (p.gbp?.items as unknown as GbpItem[] | undefined) ?? [];
    const sold = p.options.filter((o) => /seo|google|visibilit/i.test(o.name)).map((o) => o.name);
    return { p, score: auditScore(checks), ok: checks.filter((c) => c.status === "OK").length, warn: checks.filter((c) => c.status === "WARN").length, missing: checks.filter((c) => c.status === "MISSING").length, gbpDone: items.filter((i) => i.status === "DONE" || i.status === "NA").length, gbpTotal: items.length, gbpClient: items.filter((i) => i.status === "CLIENT").length, sold };
  });
  return (
    <>
      <PageHeader title="Google & SEO" description="Suivi du référencement de chaque site et des prestations Google Business Profile. Aucun classement n'est garanti." />
      <div className="overflow-hidden rounded-xl border border-line bg-panel">
        {rows.length === 0 ? <EmptyState icon={<Search className="h-5 w-5" />} title="Aucun site à analyser" description="Générez un site pour obtenir son audit SEO." /> : (
          <div className="overflow-x-auto"><table className="tbl">
            <thead><tr><th>Site</th><th>Score SEO</th><th>Optimisé</th><th>À améliorer</th><th>Non configuré</th><th>Fiche Google</th><th>Prestations vendues</th></tr></thead>
            <tbody>{rows.map((r) => (
              <tr key={r.p.id}>
                <td><Link href={`/seo/${r.p.id}`} className="font-medium hover:underline">{r.p.client.company}</Link><div className="text-[12px] text-mute">{r.p.name}</div></td>
                <td><div className="flex items-center gap-2"><span className="h-1.5 w-20 rounded-full bg-line-2"><span className={cn("block h-1.5 rounded-full", r.score >= 75 ? "bg-success" : r.score >= 50 ? "bg-[#d4a017]" : "bg-danger")} style={{ width: `${r.score}%` }} /></span><span className="font-medium tnum">{r.score}</span></div></td>
                <td className="tnum text-success">{r.ok}</td><td className="tnum text-warn">{r.warn}</td><td className="tnum text-danger">{r.missing}</td>
                <td>{r.gbpTotal ? <span className="tnum">{r.gbpDone}/{r.gbpTotal}{r.gbpClient ? <span className="ml-1.5 text-[12px] text-warn">{r.gbpClient} en attente client</span> : null}</span> : <span className="text-mute">Non démarrée</span>}</td>
                <td className="text-[12.5px] text-ink-2">{r.sold.join(", ") || "—"}</td>
              </tr>
            ))}</tbody>
          </table></div>
        )}
      </div>
    </>
  );
}
