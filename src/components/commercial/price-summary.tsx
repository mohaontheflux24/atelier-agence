"use client";
import { X } from "lucide-react";
import { euros } from "@/lib/money";
import { billingShort } from "@/lib/constants";
import type { PriceLine, Totals } from "@/lib/pricing";

export function PriceSummary({ lines, totals, vatRate, onRemove }: { lines: (PriceLine & { key?: string })[]; totals: Totals; vatRate: number; onRemove?: (key: string) => void }) {
  return (
    <div className="text-[13.5px]">
      <ul className="divide-y divide-line-2">
        {lines.length === 0 && <li className="py-3 text-mute">Sélectionnez un pack.</li>}
        {lines.map((l, i) => (
          <li key={i} className="group flex items-start gap-2 py-2.5">
            <div className="min-w-0 flex-1">
              <div className={l.kind === "PACK" ? "font-semibold" : ""}>{l.label}{l.quantity > 1 && <span className="text-mute"> × {l.quantity}</span>}</div>
            </div>
            <div className="shrink-0 text-right tnum">{euros(totals.lineTotals[i])}<span className="text-mute">{billingShort(l.billing)}</span></div>
            {onRemove && l.key && l.kind !== "PACK" && (
              <button type="button" onClick={() => onRemove(l.key!)} className="mt-0.5 rounded p-0.5 text-faint opacity-0 hover:text-danger group-hover:opacity-100" aria-label={`Retirer ${l.label}`}><X className="h-3.5 w-3.5" /></button>
            )}
          </li>
        ))}
      </ul>
      <div className="mt-2 space-y-1.5 border-t border-line pt-3">
        {totals.discount > 0 && <Row k="Sous-total" v={euros(totals.oneTimeSubtotal)} />}
        {totals.discount > 0 && <Row k="Remise" v={`− ${euros(totals.discount)}`} />}
        {vatRate > 0 && <Row k={`TVA ${(vatRate / 100).toLocaleString("fr-FR")} %`} v={euros(totals.vat)} />}
        <div className="flex items-baseline justify-between pt-1">
          <span className="font-semibold">Total {vatRate > 0 ? "TTC" : ""}</span>
          <span className="text-[24px] font-semibold tracking-[-0.03em] tnum" data-testid="total">{euros(totals.oneTimeTotalTTC)}</span>
        </div>
        {(totals.monthly > 0 || totals.yearly > 0) && (
          <div className="rounded-lg bg-canvas px-3 py-2 text-[12.5px] text-ink-2">
            Récurrent : {totals.monthly > 0 && <b className="tnum">{euros(totals.monthly)}/mois</b>}{totals.monthly > 0 && totals.yearly > 0 && " + "}{totals.yearly > 0 && <b className="tnum">{euros(totals.yearly)}/an</b>}
          </div>
        )}
      </div>
    </div>
  );
}
function Row({ k, v }: { k: string; v: string }) {
  return <div className="flex justify-between text-ink-2"><span>{k}</span><span className="tnum">{v}</span></div>;
}
