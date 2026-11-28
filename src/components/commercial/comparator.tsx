import { Check, Minus } from "lucide-react";
import type { OptionDTO, PackDTO } from "@/lib/dto";
import { euros } from "@/lib/money";
import { billingShort, OPTION_CATEGORIES, type ComparisonRow } from "@/lib/constants";
import { PackCards } from "./pack-cards";
import { cn } from "@/lib/utils";

export function Comparator({ packs, options, matrix, showOptions = true }: { packs: PackDTO[]; options: OptionDTO[]; matrix: ComparisonRow[]; showOptions?: boolean }) {
  const main = packs.filter((p) => !p.isCustom);
  const custom = packs.find((p) => p.isCustom);
  const cell = (v: string | undefined, hl: boolean) =>
    !v || v === "no" ? <Minus className="mx-auto h-4 w-4 text-faint" aria-label="Non inclus" /> : v === "yes" ? <Check className={cn("mx-auto h-4 w-4", hl ? "text-[#e8c27a]" : "text-accent")} strokeWidth={2.5} aria-label="Inclus" /> : <span className="text-[12.5px] font-medium">{v}</span>;
  return (
    <div className="space-y-12">
      <div className="pt-3"><PackCards packs={main} /></div>

      <section>
        <h2 className="mb-1 text-[18px] font-semibold tracking-[-0.02em]">Comparatif détaillé</h2>
        <p className="mb-5 text-[13.5px] text-mute">Ce qui est inclus dans chaque pack, ligne par ligne.</p>
        <div className="overflow-x-auto rounded-2xl border border-line bg-white">
          <table className="w-full min-w-[640px] border-collapse text-[13.5px]">
            <thead>
              <tr>
                <th className="sticky left-0 z-10 w-[38%] bg-white p-4 text-left font-medium text-mute" />
                {main.map((p) => <th key={p.id} className={cn("p-4 text-center", p.highlighted && "bg-ink text-white")}><div className="text-[14.5px] font-semibold">{p.name}</div><div className={cn("text-[20px] font-semibold tnum", p.highlighted ? "text-white" : "")}>{euros(p.price, { round: true })}</div>{p.highlighted && p.badge && <div className="mt-1 text-[10.5px] font-semibold uppercase tracking-[0.08em] text-[#e8c27a]">{p.badge}</div>}</th>)}
              </tr>
            </thead>
            <tbody>
              <Row label="Pour qui" cells={main.map((p) => <span key={p.id} className="text-[12.5px] leading-snug">{p.audience}</span>)} hl={main.map((p) => p.highlighted)} />
              <Row label="Nombre de pages" cells={main.map((p) => <b key={p.id}>{p.pagesLabel || p.maxPages}</b>)} hl={main.map((p) => p.highlighted)} />
              <Row label="Modifications gratuites après présentation" cells={main.map((p) => <b key={p.id} className="text-[16px] tnum">{p.revisionsIncluded}</b>)} hl={main.map((p) => p.highlighted)} />
              <Row label="Délai indicatif" cells={main.map((p) => <span key={p.id}>{p.deliveryDays} jours</span>)} hl={main.map((p) => p.highlighted)} />
              {matrix.map((r) => (
                <Row key={r.label} label={r.label} hl={main.map((p) => p.highlighted)} cells={main.map((p) => <span key={p.id}>{cell(r.values[p.slug], p.highlighted)}</span>)} />
              ))}
              <Row label="Non inclus" hl={main.map((p) => p.highlighted)} cells={main.map((p) => <ul key={p.id} className="space-y-1 text-left text-[12px] opacity-80">{p.excluded.map((x) => <li key={x}>– {x}</li>)}</ul>)} />
            </tbody>
          </table>
        </div>
        <p className="mt-3 text-[12px] text-mute">Une modification gratuite = un changement simple (texte, photo, couleur, information, petit ajustement). Une demande groupée cohérente compte pour une seule modification. Les nouvelles pages, fonctionnalités et refontes font l&apos;objet d&apos;un supplément ou d&apos;un devis. Aucun classement Google n&apos;est garanti.</p>
      </section>

      {custom && (
        <section className="flex flex-col gap-4 rounded-2xl border border-line bg-white p-6 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h3 className="text-[16px] font-semibold">{custom.name} — {custom.tagline}</h3>
            <p className="mt-1 max-w-2xl text-[13.5px] text-ink-2">{custom.audience}</p>
            <p className="mt-2 text-[12.5px] text-mute">{custom.features.join(" · ")}</p>
          </div>
          <div className="text-[15px] font-semibold">Sur devis</div>
        </section>
      )}

      {showOptions && (
        <section>
          <h2 className="mb-1 text-[18px] font-semibold tracking-[-0.02em]">Options supplémentaires</h2>
          <p className="mb-5 text-[13.5px] text-mute">À ajouter à n&apos;importe quel pack.</p>
          <div className="grid gap-5 md:grid-cols-2">
            {OPTION_CATEGORIES.map((c) => {
              const list = options.filter((o) => o.category === c.key);
              if (!list.length) return null;
              return (
                <div key={c.key} className="rounded-2xl border border-line bg-white">
                  <h3 className="border-b border-line-2 px-5 py-3 text-[13.5px] font-semibold">{c.label}</h3>
                  <ul className="divide-y divide-line-2">
                    {list.map((o) => (
                      <li key={o.id} className="flex items-start justify-between gap-4 px-5 py-2.5 text-[13px]">
                        <span><span className="font-medium">{o.name}</span>{o.description && <span className="block text-[12px] text-mute">{o.description}</span>}</span>
                        <span className="shrink-0 font-medium tnum">{o.price ? `${o.featured ? "+" : ""}${euros(o.price)}${billingShort(o.billing)}` : "Sur devis"}{o.unit && <span className="block text-right text-[11px] font-normal text-mute">/ {o.unit}</span>}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}

function Row({ label, cells, hl }: { label: string; cells: React.ReactNode[]; hl: boolean[] }) {
  return (
    <tr className="border-t border-line-2">
      <th scope="row" className="sticky left-0 z-10 bg-white p-3.5 text-left text-[13px] font-normal text-ink-2">{label}</th>
      {cells.map((c, i) => <td key={i} className={cn("p-3.5 text-center align-middle", hl[i] && "bg-[#1d1d20] text-white")}>{c}</td>)}
    </tr>
  );
}
