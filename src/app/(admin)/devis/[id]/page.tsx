import Link from "next/link";
import { notFound } from "next/navigation";
import { Download, Trash2 } from "lucide-react";
import { db } from "@/lib/db";
import { QUOTE_STATUSES, quoteStatus, billingShort } from "@/lib/constants";
import { PageHeader, Panel, KV } from "@/components/ui/page";
import { Badge } from "@/components/ui/badge";
import { ActionButton } from "@/components/ui/action-form";
import { deleteQuote, setQuoteStatus } from "@/app/actions/quotes";
import { euros } from "@/lib/money";
import { asRecord, fmtDate } from "@/lib/utils";
import type { PriceLine, Totals } from "@/lib/pricing";

export default async function QuotePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const q = await db.quote.findUnique({ where: { id }, include: { project: { include: { client: true } } } });
  if (!q) notFound();
  const lines = q.lines as unknown as PriceLine[];
  const t = q.totals as unknown as Totals;
  const c = asRecord(q.clientSnapshot) as Record<string, string>;
  const st = quoteStatus(q.status);
  return (
    <>
      <PageHeader eyebrow={<><Link href="/devis" className="hover:text-ink">Devis</Link> · <Link href={`/projets/${q.projectId}?tab=tarifs`} className="hover:text-ink">{q.project.name}</Link></>} title={`Devis ${q.number}`} description={`${c.company} · émis le ${fmtDate(q.issuedAt)} · valable jusqu'au ${fmtDate(q.validUntil)}`}
        actions={<><Badge tone={st.tone}>{st.label}</Badge><a href={`/api/quotes/${q.id}/pdf`} target="_blank" className="inline-flex h-9 items-center gap-1.5 rounded-[9px] bg-ink px-3.5 text-[13.5px] font-medium text-white hover:bg-black"><Download className="h-4 w-4" />Télécharger le PDF</a></>} />
      <div className="grid gap-5 lg:grid-cols-[1fr_320px]">
        <Panel title="Détail" padded={false}>
          <table className="tbl">
            <thead><tr><th>Désignation</th><th className="num">Qté</th><th className="num">Prix unitaire</th><th className="num">Total</th></tr></thead>
            <tbody>{lines.map((l, i) => <tr key={i}><td className={l.kind === "PACK" ? "font-medium" : ""}>{l.label}</td><td className="num">{l.quantity}</td><td className="num">{euros(l.unitPrice)}{billingShort(l.billing)}</td><td className="num font-medium">{euros(t.lineTotals[i])}{billingShort(l.billing)}</td></tr>)}</tbody>
          </table>
          <dl className="border-t border-line px-5 py-3">
            {t.discount > 0 && <KV k="Remise" v={`− ${euros(t.discount)}`} />}
            {t.vat > 0 && <KV k="TVA" v={euros(t.vat)} />}
            <KV k="Total" v={<span className="text-[18px] tnum">{euros(t.oneTimeTotalTTC)}</span>} />
            {t.monthly > 0 && <KV k="Récurrent mensuel" v={`${euros(t.monthly)}/mois`} />}
            {t.yearly > 0 && <KV k="Récurrent annuel" v={`${euros(t.yearly)}/an`} />}
          </dl>
        </Panel>
        <div className="space-y-5">
          <Panel title="Statut">
            <div className="flex flex-wrap gap-1.5">
              {QUOTE_STATUSES.filter((s) => s.key !== q.status).map((s) => <ActionButton key={s.key} action={setQuoteStatus.bind(null, q.id, s.key)}>{s.label}</ActionButton>)}
            </div>
            <p className="mt-3 text-[12px] text-mute">« Envoyé » et « Accepté » font avancer le projet automatiquement (devis envoyé → en attente du paiement).</p>
          </Panel>
          <Panel title="Client">
            <div className="space-y-0.5 text-[13.5px]"><div className="font-medium">{c.company}</div>{[c.contact, c.address, c.email, c.phone].filter(Boolean).map((x) => <div key={x} className="text-ink-2">{x}</div>)}</div>
          </Panel>
          <Panel title="Conditions"><p className="whitespace-pre-wrap text-[12.5px] text-ink-2">{q.conditions || "—"}</p></Panel>
          <ActionButton variant="danger" action={deleteQuote.bind(null, q.id)} confirm={{ title: "Supprimer ce devis ?", danger: true, confirmLabel: "Supprimer" }}><Trash2 className="h-3.5 w-3.5" />Supprimer</ActionButton>
        </div>
      </div>
    </>
  );
}
