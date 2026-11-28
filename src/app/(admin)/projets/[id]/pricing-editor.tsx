"use client";
import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import type { OptionDTO, PackDTO } from "@/lib/dto";
import { buildProjectLines, computeTotals } from "@/lib/pricing";
import { centsToInput, parseEuros } from "@/lib/money";
import { PackCards } from "@/components/commercial/pack-cards";
import { OptionPicker, type Selection } from "@/components/commercial/option-picker";
import { PriceSummary } from "@/components/commercial/price-summary";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/feedback";
import { updatePricing } from "@/app/actions/projects";

export function PricingEditor({ projectId, packs, options, initial, vatRate, billableRevisions, defaultExtraPrice, customLines = [] }: {
  projectId: string; packs: PackDTO[]; options: OptionDTO[]; vatRate: number; defaultExtraPrice: number;
  billableRevisions: { title: string; price: number }[];
  customLines?: { name: string; unitPrice: number; quantity: number; billing: string }[];
  initial: { packId: string | null; customPackPrice: number | null; sel: Selection; prices: Record<string, number>; discountType: "NONE" | "PERCENT" | "AMOUNT"; discountValue: number; revisionsIncludedOverride: number | null; extraRevisionPrice: number | null };
}) {
  const router = useRouter();
  const toast = useToast();
  const [pending, start] = useTransition();
  const [packId, setPackId] = useState(initial.packId);
  const [custom, setCustom] = useState(initial.customPackPrice !== null ? centsToInput(initial.customPackPrice) : "");
  const [sel, setSel] = useState<Selection>(initial.sel);
  const [prices, setPrices] = useState<Record<string, string>>(Object.fromEntries(Object.entries(initial.prices).map(([k, v]) => [k, centsToInput(v)])));
  const [dt, setDt] = useState(initial.discountType);
  const [dv, setDv] = useState(initial.discountType === "PERCENT" ? String(initial.discountValue / 100).replace(".", ",") : initial.discountType === "AMOUNT" ? centsToInput(initial.discountValue) : "");
  const [revOverride, setRevOverride] = useState(initial.revisionsIncludedOverride?.toString() ?? "");
  const [extra, setExtra] = useState(initial.extraRevisionPrice !== null ? centsToInput(initial.extraRevisionPrice) : "");
  const pack = packs.find((p) => p.id === packId) ?? null;
  const discountValue = dt === "PERCENT" ? Math.round(parseFloat(dv.replace(",", ".") || "0") * 100) : dt === "AMOUNT" ? parseEuros(dv) ?? 0 : 0;
  const unit = (id: string) => { const o = options.find((x) => x.id === id)!; const p = prices[id]; return p !== undefined && p !== "" ? parseEuros(p) ?? o.price : o.price; };

  const lines = useMemo(() => {
    const keys = [pack ? null : undefined, ...Object.keys(sel)].filter((k) => k !== undefined);
    const ls = buildProjectLines({
      pack: pack ? { name: pack.name, price: pack.price, isCustom: pack.isCustom } : null,
      customPackPrice: parseEuros(custom) ?? 0,
      options: [...Object.entries(sel).flatMap(([id, q]) => { const o = options.find((x) => x.id === id); return o ? [{ name: o.name, unitPrice: unit(id), quantity: q, billing: o.billing }] : []; }), ...customLines],
      billableRevisions,
    });
    return ls.map((l, i) => ({ ...l, key: (keys[i] as string | null) ?? undefined }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pack, sel, custom, prices, billableRevisions]);
  const totals = computeTotals(lines, { type: dt, value: discountValue }, vatRate);

  function save() {
    start(async () => {
      const payload = {
        packId, customPackPrice: pack?.isCustom ? parseEuros(custom) ?? 0 : null,
        options: Object.entries(sel).map(([optionId, quantity]) => ({ optionId, quantity, unitPrice: unit(optionId) })),
        discountType: dt, discountValue,
        revisionsIncludedOverride: revOverride === "" ? null : Math.max(0, parseInt(revOverride, 10) || 0),
        extraRevisionPrice: extra === "" ? null : parseEuros(extra),
      };
      const f = new FormData();
      f.set("payload", JSON.stringify(payload));
      const r = await updatePricing(projectId, f);
      if (r.ok) { toast.success(r.message ?? "Enregistré"); router.refresh(); } else toast.error(r.message);
    });
  }

  return (
    <div className="grid gap-6 xl:grid-cols-[1fr_330px]">
      <div className="min-w-0 space-y-8">
        <section>
          <h3 className="mb-4 text-[14px] font-semibold">Pack</h3>
          <div className="pt-3"><PackCards packs={packs} selected={packId} onSelect={setPackId} compact /></div>
          {packs.filter((p) => p.isCustom).map((p) => (
            <div key={p.id} className="mt-4 flex flex-wrap items-center gap-3 rounded-xl border border-line p-3.5">
              <label className="flex items-center gap-2 text-[13.5px] font-medium"><input type="radio" checked={packId === p.id} onChange={() => setPackId(p.id)} />{p.name}</label>
              {packId === p.id && <input className="field w-40" inputMode="decimal" value={custom} onChange={(e) => setCustom(e.target.value)} placeholder="Prix HT (€)" />}
            </div>
          ))}
        </section>
        <section>
          <h3 className="mb-4 text-[14px] font-semibold">Options</h3>
          <OptionPicker options={options} value={sel} onChange={setSel} />
          {Object.keys(sel).length > 0 && (
            <div className="mt-4 rounded-xl border border-line p-4">
              <div className="mb-2 text-[12.5px] font-medium text-ink-2">Prix personnalisés pour ce projet</div>
              <div className="grid gap-2 sm:grid-cols-2">
                {Object.keys(sel).map((id) => { const o = options.find((x) => x.id === id); return o ? (
                  <label key={id} className="flex items-center gap-2 text-[13px]"><span className="min-w-0 flex-1 truncate">{o.name}</span><input className="field h-8 w-28 text-right tnum" inputMode="decimal" value={prices[id] ?? centsToInput(o.price)} onChange={(e) => setPrices((p) => ({ ...p, [id]: e.target.value }))} /></label>
                ) : null; })}
              </div>
            </div>
          )}
        </section>
        <section className="grid gap-4 sm:grid-cols-3">
          <label><span className="label">Remise</span><div className="flex gap-2"><select className="field" value={dt} onChange={(e) => setDt(e.target.value as typeof dt)}><option value="NONE">Aucune</option><option value="PERCENT">%</option><option value="AMOUNT">€</option></select>{dt !== "NONE" && <input className="field w-24" inputMode="decimal" value={dv} onChange={(e) => setDv(e.target.value)} />}</div></label>
          <label><span className="label">Modifications incluses</span><input className="field" inputMode="numeric" value={revOverride} onChange={(e) => setRevOverride(e.target.value)} placeholder={`Pack : ${pack?.revisionsIncluded ?? 0}`} /></label>
          <label><span className="label">Prix d&apos;une modification supp.</span><input className="field" inputMode="decimal" value={extra} onChange={(e) => setExtra(e.target.value)} placeholder={`Défaut : ${centsToInput(defaultExtraPrice)} €`} /></label>
        </section>
      </div>
      <aside className="h-fit rounded-2xl border border-line bg-white p-5 xl:sticky xl:top-6">
        <h3 className="mb-3 text-[14px] font-semibold">Total du projet</h3>
        <PriceSummary lines={lines} totals={totals} vatRate={vatRate} onRemove={(k) => setSel((s) => { const n = { ...s }; delete n[k]; return n; })} />
        <Button variant="primary" className="mt-4 w-full" disabled={pending} onClick={save}>{pending && <Loader2 className="h-4 w-4 animate-spin" />}Enregistrer la tarification</Button>
      </aside>
    </div>
  );
}
