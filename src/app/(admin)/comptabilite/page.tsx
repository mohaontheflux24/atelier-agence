import Link from "next/link";
import { Download, TrendingUp, TrendingDown, Wallet, Receipt, Percent, Repeat, AlertTriangle, Calculator } from "lucide-react";
import { db } from "@/lib/db";
import { getSettings } from "@/lib/queries";
import { PageHeader, Panel, EmptyState } from "@/components/ui/page";
import { Badge } from "@/components/ui/badge";
import { HBars } from "@/components/charts/bar-chart";
import { EXPENSE_CATEGORIES } from "@/lib/constants";
import { euros } from "@/lib/money";

export const metadata = { title: "Comptabilité" };

const MONTHS = ["Jan", "Fév", "Mar", "Avr", "Mai", "Juin", "Juil", "Août", "Sep", "Oct", "Nov", "Déc"];
const catLabel = (k: string) => EXPENSE_CATEGORIES.find((c) => c.key === k)?.label ?? k;

export default async function AccountingPage({ searchParams }: { searchParams: Promise<{ year?: string }> }) {
  const { year: yearParam } = await searchParams;
  const s = await getSettings();
  const now = new Date();
  const year = Number(yearParam) || now.getFullYear();
  const start = new Date(year, 0, 1);
  const end = new Date(year + 1, 0, 1);

  const [payments, invoices, expenses, subs] = await Promise.all([
    db.payment.findMany({ where: { status: "RECEIVED", date: { gte: start, lt: end } }, include: { client: true } }),
    db.invoice.findMany({ include: { client: true, payments: { where: { status: "RECEIVED" } } }, orderBy: { issuedAt: "desc" } }),
    db.expense.findMany({ where: { date: { gte: start, lt: end } } }),
    db.subscription.findMany({ where: { status: "ACTIVE" } }),
  ]);

  const invYear = invoices.filter((i) => i.issuedAt >= start && i.issuedAt < end && i.status !== "CANCELLED");

  // TVA : taux en centièmes de % (2100 = 21 %). 0 = franchise (pas de TVA).
  const vatFrac = s.vatRate / 10000;
  const hasVat = vatFrac > 0;
  const vatOf = (ttc: number) => (hasVat ? Math.round(ttc - ttc / (1 + vatFrac)) : 0);

  const encaisse = payments.reduce((a, p) => a + p.amount, 0);
  const facture = invYear.reduce((a, i) => a + i.total, 0);
  const depenses = expenses.reduce((a, e) => a + e.amount, 0);
  const benefice = encaisse - depenses;
  const mrr = subs.reduce((a, x) => a + (x.interval === "YEARLY" ? Math.round(x.price / 12) : x.price), 0);

  const tvaCollectee = invYear.reduce((a, i) => a + vatOf(i.total), 0);
  const tvaDeductible = expenses.reduce((a, e) => a + vatOf(e.amount), 0);
  const tvaDue = tvaCollectee - tvaDeductible;

  // TVA et résultat par trimestre / mois
  const q = (d: Date) => Math.floor(d.getMonth() / 3); // 0..3
  const quarters = [0, 1, 2, 3].map((qi) => {
    const col = invYear.filter((i) => q(i.issuedAt) === qi).reduce((a, i) => a + vatOf(i.total), 0);
    const ded = expenses.filter((e) => q(e.date) === qi).reduce((a, e) => a + vatOf(e.amount), 0);
    return { label: `T${qi + 1}`, col, ded, due: col - ded };
  });
  const monthly = Array.from({ length: 12 }, (_, m) => {
    const enc = payments.filter((p) => p.date.getMonth() === m).reduce((a, p) => a + p.amount, 0);
    const dep = expenses.filter((e) => e.date.getMonth() === m).reduce((a, e) => a + e.amount, 0);
    return { label: MONTHS[m], enc, dep, net: enc - dep };
  });

  // Dépenses par catégorie
  const byCat = new Map<string, number>();
  for (const e of expenses) byCat.set(e.category, (byCat.get(e.category) ?? 0) + e.amount);

  // Impayés en retard (toutes dates) : factures émises/partielles dont l'échéance est passée
  const overdue = invoices
    .filter((i) => ["ISSUED", "PARTIAL"].includes(i.status) && i.dueAt && i.dueAt < now)
    .map((i) => {
      const paid = i.payments.reduce((a, p) => a + p.amount, 0);
      return { ...i, reste: Math.max(0, i.total - paid), days: Math.floor((now.getTime() - (i.dueAt as Date).getTime()) / 86400000) };
    })
    .filter((i) => i.reste > 0)
    .sort((a, b) => b.days - a.days);
  const overdueTotal = overdue.reduce((a, i) => a + i.reste, 0);

  const years: number[] = [];
  for (let y = now.getFullYear(); y >= now.getFullYear() - 4; y--) years.push(y);

  const kpis = [
    { l: "Encaissé", v: euros(encaisse, { round: true }), s: "Paiements reçus", icon: Wallet, tone: "text-emerald-600" },
    { l: "Facturé", v: euros(facture, { round: true }), s: `${invYear.length} factures`, icon: Receipt, tone: "text-ink" },
    { l: "Dépenses", v: euros(depenses, { round: true }), s: "Charges de l'année", icon: TrendingDown, tone: "text-rose-600" },
    { l: "Bénéfice", v: euros(benefice, { round: true }), s: "Encaissé − dépenses", icon: TrendingUp, tone: benefice >= 0 ? "text-emerald-600" : "text-rose-600" },
    { l: hasVat ? "TVA à reverser" : "TVA", v: hasVat ? euros(tvaDue, { round: true }) : "Franchise", s: hasVat ? "Collectée − déductible" : "Pas de TVA", icon: Percent, tone: "text-ink" },
    { l: "Revenus récurrents", v: euros(mrr, { round: true }) + "/mois", s: `${subs.length} abonnements`, icon: Repeat, tone: "text-ink" },
  ];

  return (
    <>
      <PageHeader
        title="Comptabilité"
        description="Synthèse automatique : chiffre d'affaires, TVA, résultat et impayés. Prêt pour votre expert-comptable."
        actions={
          <div className="flex items-center gap-2">
            {years.map((y) => (
              <Link key={y} href={`/comptabilite?year=${y}`} className={`rounded-lg px-3 py-1.5 text-[13px] ${y === year ? "bg-ink text-white" : "text-mute hover:text-ink"}`}>{y}</Link>
            ))}
          </div>
        }
      />

      {/* KPIs */}
      <div className="grid grid-cols-2 gap-px overflow-hidden rounded-xl bg-line lg:grid-cols-6">
        {kpis.map((k) => (
          <div key={k.l} className="bg-white p-5">
            <div className="mb-2 flex items-center gap-2 text-mute"><k.icon className="h-4 w-4" /><span className="text-[12px] uppercase tracking-wide">{k.l}</span></div>
            <div className={`text-[22px] font-semibold ${k.tone}`}>{k.v}</div>
            <div className="mt-0.5 text-[12px] text-mute">{k.s}</div>
          </div>
        ))}
      </div>

      {/* Impayés en retard */}
      {overdue.length > 0 && (
        <Panel className="mt-6 border-rose-200" title={<span className="flex items-center gap-2 text-rose-700"><AlertTriangle className="h-4 w-4" />Impayés en retard</span>} description={`${overdue.length} facture(s) · ${euros(overdueTotal)} à recouvrer`}>
          <div className="divide-y divide-line">
            {overdue.slice(0, 8).map((i) => (
              <div key={i.id} className="flex items-center justify-between gap-3 py-2.5 text-[13px]">
                <div className="min-w-0"><span className="font-medium text-ink">{i.number}</span> · <span className="text-mute">{i.client.company}</span></div>
                <div className="flex items-center gap-3 shrink-0">
                  <Badge tone="danger">{i.days} j de retard</Badge>
                  <span className="font-semibold text-ink">{euros(i.reste)}</span>
                  <Link href={`/facturation`} className="text-[12px] text-accent hover:underline">Voir</Link>
                </div>
              </div>
            ))}
          </div>
        </Panel>
      )}

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        {/* TVA par trimestre */}
        <Panel title="TVA par trimestre" description={hasVat ? `Taux ${(vatFrac * 100).toFixed(0)} % · déclaration trimestrielle` : s.vatMention || "Franchise de TVA"}>
          {hasVat ? (
            <table className="w-full text-[13px]">
              <thead><tr className="text-left text-mute"><th className="pb-2 font-medium">Trimestre</th><th className="pb-2 text-right font-medium">Collectée</th><th className="pb-2 text-right font-medium">Déductible</th><th className="pb-2 text-right font-medium">À payer</th></tr></thead>
              <tbody className="divide-y divide-line">
                {quarters.map((qq) => (
                  <tr key={qq.label}><td className="py-2">{qq.label}</td><td className="py-2 text-right">{euros(qq.col)}</td><td className="py-2 text-right text-mute">− {euros(qq.ded)}</td><td className="py-2 text-right font-semibold">{euros(qq.due)}</td></tr>
                ))}
                <tr className="font-semibold"><td className="pt-2">Année</td><td className="pt-2 text-right">{euros(tvaCollectee)}</td><td className="pt-2 text-right text-mute">− {euros(tvaDeductible)}</td><td className="pt-2 text-right">{euros(tvaDue)}</td></tr>
              </tbody>
            </table>
          ) : (
            <p className="text-[13px] text-mute">Vous êtes en franchise de TVA : rien à déclarer. Pour activer le calcul de TVA, renseignez un taux dans <Link href="/parametres" className="text-accent hover:underline">Paramètres</Link>.</p>
          )}
          {hasVat && <p className="mt-3 text-[12px] text-mute">La TVA déductible est une estimation au taux standard. Votre comptable valide le détail.</p>}
        </Panel>

        {/* Dépenses par catégorie */}
        <Panel title="Dépenses par catégorie">
          {byCat.size ? <HBars unit="eur" data={[...byCat].map(([k, v]) => ({ label: catLabel(k), value: v })).sort((a, b) => b.value - a.value)} /> : <p className="text-[13px] text-mute">Aucune dépense sur {year}.</p>}
        </Panel>
      </div>

      {/* Résultat mensuel */}
      <Panel className="mt-6" title="Résultat mensuel" description="Encaissements et dépenses, mois par mois">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] text-[13px]">
            <thead><tr className="text-left text-mute"><th className="pb-2 font-medium">Mois</th><th className="pb-2 text-right font-medium">Encaissé</th><th className="pb-2 text-right font-medium">Dépenses</th><th className="pb-2 text-right font-medium">Résultat</th></tr></thead>
            <tbody className="divide-y divide-line">
              {monthly.map((m) => (
                <tr key={m.label}><td className="py-2">{m.label}</td><td className="py-2 text-right">{euros(m.enc)}</td><td className="py-2 text-right text-mute">{euros(m.dep)}</td><td className={`py-2 text-right font-medium ${m.net >= 0 ? "text-emerald-600" : "text-rose-600"}`}>{euros(m.net)}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>

      {/* Export comptable */}
      <Panel className="mt-6" title="Export pour l'expert-comptable" description="Fichiers CSV compatibles Excel (séparateur ;).">
        <div className="flex flex-wrap gap-2">
          {[["invoices", "Factures (ventes)"], ["payments", "Paiements"], ["expenses", "Dépenses (achats)"]].map(([t, l]) => (
            <a key={t} href={`/api/export/csv?type=${t}`} className="inline-flex items-center gap-2 rounded-lg border border-line bg-white px-3 py-2 text-[13px] font-medium text-ink hover:bg-canvas"><Download className="h-4 w-4" />{l}</a>
          ))}
        </div>
        <p className="mt-3 flex items-center gap-1.5 text-[12px] text-mute"><Calculator className="h-3.5 w-3.5" />Transmettez ces 3 fichiers à votre comptable : il a tout pour la déclaration.</p>
      </Panel>

      {invYear.length === 0 && payments.length === 0 && expenses.length === 0 && (
        <div className="mt-6"><EmptyState icon={<Wallet className="h-5 w-5" />} title={`Aucune écriture sur ${year}`} description="Les factures, paiements et dépenses saisis dans Facturation apparaîtront ici automatiquement." /></div>
      )}
    </>
  );
}
