"use client";
import { Check, Minus, Sparkles } from "lucide-react";
import { cn } from "@/lib/utils";
import { euros } from "@/lib/money";
import type { PackDTO } from "@/lib/dto";

/** Cartes de packs. Business est mis en avant (badge + contraste), sans fausses économies. */
export function PackCards({ packs, selected, onSelect, compact = false }: { packs: PackDTO[]; selected?: string | null; onSelect?: (id: string) => void; compact?: boolean }) {
  const main = packs.filter((p) => !p.isCustom);
  const starter = main.find((p) => p.slug === "starter");
  return (
    <div className={cn("grid gap-4", main.length === 3 ? "lg:grid-cols-3" : "lg:grid-cols-2")}>
      {main.map((p) => {
        const isSel = selected === p.id;
        const diff = starter && p.id !== starter.id && p.price > starter.price ? p.price - starter.price : 0;
        const hl = p.highlighted;
        return (
          <div
            key={p.id}
            role={onSelect ? "button" : undefined}
            tabIndex={onSelect ? 0 : undefined}
            onClick={() => onSelect?.(p.id)}
            onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && onSelect?.(p.id)}
            className={cn(
              "relative flex flex-col rounded-2xl border p-5 text-left transition-all sm:p-6",
              hl ? "border-ink bg-ink text-white shadow-pop lg:-my-2 lg:py-8" : "border-line bg-white",
              onSelect && "cursor-pointer hover:-translate-y-0.5",
              isSel && (hl ? "ring-4 ring-accent/40" : "ring-2 ring-ink"),
            )}
          >
            {hl && p.badge && (
              <span className="absolute -top-3 left-1/2 inline-flex -translate-x-1/2 items-center gap-1 rounded-full bg-gold px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.06em] text-white shadow">
                <Sparkles className="h-3 w-3" />{p.badge}
              </span>
            )}
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-[17px] font-semibold tracking-[-0.01em]">{p.name}</h3>
                <p className={cn("mt-0.5 text-[13px]", hl ? "text-white/70" : "text-mute")}>{p.tagline}</p>
              </div>
              {onSelect && <span className={cn("mt-1 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border", isSel ? (hl ? "border-white bg-white text-ink" : "border-ink bg-ink text-white") : hl ? "border-white/40" : "border-line")}>{isSel && <Check className="h-3 w-3" strokeWidth={3} />}</span>}
            </div>
            <div className="mt-5 flex items-baseline gap-1.5">
              <span className="text-[38px] font-semibold leading-none tracking-[-0.035em] tnum">{euros(p.price, { round: true })}</span>
              <span className={cn("text-[12.5px]", hl ? "text-white/60" : "text-mute")}>paiement unique</span>
            </div>
            {diff > 0 && <p className={cn("mt-2 text-[12.5px]", hl ? "text-[#e8c27a]" : "text-mute")}>+{euros(diff, { round: true })} par rapport à {starter!.name}</p>}
            <dl className={cn("mt-5 grid grid-cols-2 gap-3 rounded-xl p-3 text-[12.5px]", hl ? "bg-white/8" : "bg-canvas")}>
              <div><dt className={hl ? "text-white/60" : "text-mute"}>Pages</dt><dd className="mt-0.5 font-semibold">{p.pagesLabel || `${p.maxPages} page(s)`}</dd></div>
              <div><dt className={hl ? "text-white/60" : "text-mute"}>Modifications incluses</dt><dd className="mt-0.5 font-semibold">{p.revisionsIncluded}</dd></div>
            </dl>
            {!compact && <p className={cn("mt-4 text-[13px] leading-relaxed", hl ? "text-white/80" : "text-ink-2")}>{p.audience}</p>}
            <ul className="mt-5 space-y-2 text-[13px]">
              {(compact ? p.features.slice(0, 7) : p.features).map((f) => (
                <li key={f} className="flex gap-2.5"><Check className={cn("mt-0.5 h-3.5 w-3.5 shrink-0", hl ? "text-[#e8c27a]" : "text-accent")} strokeWidth={2.5} /><span>{f}</span></li>
              ))}
              {compact && p.features.length > 7 && <li className={cn("pl-6 text-[12.5px]", hl ? "text-white/60" : "text-mute")}>+ {p.features.length - 7} autres éléments</li>}
            </ul>
            {!compact && p.excluded.length > 0 && (
              <ul className={cn("mt-4 space-y-1.5 border-t pt-4 text-[12.5px]", hl ? "border-white/15 text-white/55" : "border-line-2 text-mute")}>
                {p.excluded.map((f) => <li key={f} className="flex gap-2.5"><Minus className="mt-0.5 h-3.5 w-3.5 shrink-0" /><span>{f}</span></li>)}
              </ul>
            )}
          </div>
        );
      })}
    </div>
  );
}
