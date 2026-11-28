"use client";
import { useMemo, useState } from "react";
import { Check, Minus, Plus, ExternalLink, Search } from "lucide-react";
import { cn } from "@/lib/utils";
import { euros } from "@/lib/money";
import { billingShort, OPTION_CATEGORIES } from "@/lib/constants";
import type { OptionDTO } from "@/lib/dto";
import { NfcPlateArt } from "./nfc-art";

export type Selection = Record<string, number>; // optionId -> quantité

export function OptionPicker({ options, value, onChange }: { options: OptionDTO[]; value: Selection; onChange: (v: Selection) => void }) {
  const [cat, setCat] = useState<string>("ALL");
  const [q, setQ] = useState("");
  const featured = options.filter((o) => o.featured);
  const list = useMemo(() => options.filter((o) => !o.featured && (cat === "ALL" || o.category === cat) && (!q || (o.name + o.description).toLowerCase().includes(q.toLowerCase()))), [options, cat, q]);
  const set = (id: string, qty: number) => {
    const next = { ...value };
    if (qty <= 0) delete next[id]; else next[id] = Math.min(999, qty);
    onChange(next);
  };

  return (
    <div className="space-y-5">
      {featured.map((o) => {
        const on = !!value[o.id];
        return (
          <div key={o.id} className={cn("relative overflow-hidden rounded-2xl border bg-gradient-to-br from-[#f7f4ec] to-white transition-shadow", on ? "border-accent shadow-[0_0_0_3px_rgb(29_92_74/0.12)]" : "border-line")}>
            <div className="grid gap-5 p-5 sm:grid-cols-[1fr_200px] sm:p-6">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-full bg-ink px-2.5 py-0.5 text-[10.5px] font-semibold uppercase tracking-[0.08em] text-white">Option conseillée</span>
                  <span className="text-[12px] text-mute">Compatible avec tous les packs</span>
                </div>
                <h3 className="mt-3 text-[18px] font-semibold tracking-[-0.015em]">{o.name}</h3>
                <p className="mt-1.5 max-w-xl text-[13.5px] leading-relaxed text-ink-2">{o.description}</p>
                <ul className="mt-4 grid gap-x-6 gap-y-1.5 text-[12.5px] text-ink-2 sm:grid-cols-2">
                  {o.includes.map((i) => <li key={i} className="flex gap-2"><Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-accent" strokeWidth={2.5} />{i}</li>)}
                </ul>
                <div className="mt-5 flex flex-wrap items-center gap-4">
                  <span className="text-[26px] font-semibold tracking-[-0.03em] tnum">+{euros(o.price, { round: true })}</span>
                  <button type="button" onClick={() => set(o.id, on ? 0 : 1)} className={cn("inline-flex h-10 items-center gap-2 rounded-[10px] px-4 text-[13.5px] font-medium transition-colors", on ? "bg-accent text-white hover:bg-accent-2" : "bg-ink text-white hover:bg-black")}>
                    {on ? <><Check className="h-4 w-4" />Ajouté au projet</> : <><Plus className="h-4 w-4" />Ajouter au projet</>}
                  </button>
                </div>
                <p className="mt-3 text-[11.5px] text-mute">Configuration de la fiche réalisée avec les accès du client. Aucun nombre d&apos;avis ni positionnement Google n&apos;est garanti.</p>
              </div>
              <NfcPlateArt className="mx-auto w-full max-w-[220px] self-center" />
            </div>
          </div>
        );
      })}

      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <div className="flex flex-wrap gap-1">
          {[{ key: "ALL", label: "Toutes" }, ...OPTION_CATEGORIES.filter((c) => options.some((o) => !o.featured && o.category === c.key))].map((c) => (
            <button type="button" key={c.key} onClick={() => setCat(c.key)} className={cn("h-8 rounded-full px-3 text-[12.5px] font-medium transition-colors", cat === c.key ? "bg-ink text-white" : "text-ink-2 hover:bg-hover")}>{c.label}</button>
          ))}
        </div>
        <div className="relative sm:ml-auto sm:w-56">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-faint" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Rechercher" className="field h-8 pl-8 text-[13px]" />
        </div>
      </div>

      <div className="divide-y divide-line-2 overflow-hidden rounded-xl border border-line bg-white">
        {list.map((o) => {
          const qty = value[o.id] ?? 0;
          return (
            <div key={o.id} className={cn("flex items-center gap-4 px-4 py-3 transition-colors", qty && "bg-accent-soft/40")}>
              <button type="button" onClick={() => set(o.id, qty ? 0 : 1)} className={cn("flex h-5 w-5 shrink-0 items-center justify-center rounded-[6px] border transition-colors", qty ? "border-accent bg-accent text-white" : "border-[#cfcec9] bg-white hover:border-ink")} aria-label={qty ? `Retirer ${o.name}` : `Ajouter ${o.name}`}>
                {qty > 0 && <Check className="h-3 w-3" strokeWidth={3} />}
              </button>
              <div className="min-w-0 flex-1 cursor-pointer" onClick={() => set(o.id, qty ? 0 : 1)}>
                <div className="flex flex-wrap items-center gap-2 text-[13.5px] font-medium">{o.name}{o.requiresExternal && <span className="inline-flex items-center gap-1 rounded-full bg-warn-soft px-2 py-px text-[10.5px] font-medium text-warn"><ExternalLink className="h-2.5 w-2.5" />Service externe / sur devis</span>}</div>
                {o.description && <div className="mt-0.5 line-clamp-1 text-[12.5px] text-mute">{o.description}</div>}
              </div>
              {qty > 0 && o.unit && (
                <div className="flex items-center rounded-lg border border-line">
                  <button type="button" className="p-1.5 text-mute hover:text-ink" onClick={() => set(o.id, qty - 1)} aria-label="Moins"><Minus className="h-3 w-3" /></button>
                  <span className="w-7 text-center text-[13px] tnum">{qty}</span>
                  <button type="button" className="p-1.5 text-mute hover:text-ink" onClick={() => set(o.id, qty + 1)} aria-label="Plus"><Plus className="h-3 w-3" /></button>
                </div>
              )}
              <div className="w-28 shrink-0 text-right text-[13.5px] font-medium tnum">
                {o.price ? `${euros(o.price)}${billingShort(o.billing)}` : "Sur devis"}
                {o.unit && <div className="text-[11px] font-normal text-mute">par {o.unit}</div>}
              </div>
            </div>
          );
        })}
        {!list.length && <p className="px-4 py-6 text-center text-[13px] text-mute">Aucune option.</p>}
      </div>
    </div>
  );
}
