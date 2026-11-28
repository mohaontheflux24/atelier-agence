import Link from "next/link";
import { FileText } from "lucide-react";
import { db } from "@/lib/db";
import { QUOTE_STATUSES, quoteStatus } from "@/lib/constants";
import { PageHeader, EmptyState } from "@/components/ui/page";
import { Badge } from "@/components/ui/badge";
import { euros } from "@/lib/money";
import { asRecord, cn, fmtDate } from "@/lib/utils";

export const metadata = { title: "Devis" };

export default async function QuotesPage({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const { status = "" } = await searchParams;
  const quotes = await db.quote.findMany({ where: status ? { status } : {}, include: { project: { include: { client: true } } }, orderBy: { createdAt: "desc" } });
  const all = await db.quote.findMany({ select: { status: true, totals: true } });
  const sum = (s: string[]) => all.filter((q) => s.includes(q.status)).reduce((a, q) => a + Number(asRecord(q.totals).oneTimeTotalTTC ?? 0), 0);
  return (
    <>
      <PageHeader title="Devis" description="Les devis se génèrent depuis l'onglet « Tarifs & devis » d'un projet." />
      <div className="mb-5 grid grid-cols-2 gap-3 md:grid-cols-4">
        {[["En attente", sum(["DRAFT", "SENT"])], ["Acceptés", sum(["ACCEPTED"])], ["Refusés", sum(["REFUSED"])], ["Total émis", sum(["DRAFT", "SENT", "ACCEPTED", "REFUSED", "EXPIRED"])]].map(([l, v]) => (
          <div key={l as string} className="rounded-xl border border-line bg-white px-4 py-3"><div className="text-[12.5px] text-mute">{l}</div><div className="mt-0.5 text-[19px] font-semibold tnum">{euros(v as number)}</div></div>
        ))}
      </div>
      <div className="mb-4 flex flex-wrap gap-1">
        {[{ key: "", label: "Tous" }, ...QUOTE_STATUSES].map((s) => <Link key={s.key} href={s.key ? `?status=${s.key}` : "?"} className={cn("h-8 rounded-full px-3 pt-[7px] text-[12.5px] font-medium", status === s.key ? "bg-ink text-white" : "text-ink-2 hover:bg-hover")}>{s.label}</Link>)}
      </div>
      <div className="overflow-hidden rounded-xl border border-line bg-panel">
        {quotes.length === 0 ? <EmptyState icon={<FileText className="h-5 w-5" />} title="Aucun devis" description="Ouvrez un projet, onglet Tarifs & devis, puis « Générer un devis »." /> : (
          <div className="overflow-x-auto"><table className="tbl">
            <thead><tr><th>Numéro</th><th>Client</th><th>Projet</th><th>Statut</th><th className="num">Total</th><th>Émis</th><th>Valide jusqu&apos;au</th></tr></thead>
            <tbody>{quotes.map((q) => { const s = quoteStatus(q.status); const expired = q.validUntil < new Date() && ["DRAFT", "SENT"].includes(q.status); return (
              <tr key={q.id}><td><Link href={`/devis/${q.id}`} className="font-medium hover:underline">{q.number}</Link></td><td>{q.project.client.company}</td><td><Link href={`/projets/${q.projectId}`} className="text-ink-2 hover:underline">{q.project.name}</Link></td><td><Badge tone={s.tone}>{s.label}</Badge>{expired && <span className="ml-2 text-[11.5px] text-warn">validité dépassée</span>}</td><td className="num font-medium">{euros(Number(asRecord(q.totals).oneTimeTotalTTC ?? 0))}</td><td className="text-mute">{fmtDate(q.issuedAt)}</td><td className="text-mute">{fmtDate(q.validUntil)}</td></tr>
            ); })}</tbody>
          </table></div>
        )}
      </div>
    </>
  );
}
