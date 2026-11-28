"use client";
import { useState } from "react";
import { euros } from "@/lib/money";

const fmt = (unit: "eur" | "count", v: number) => (unit === "eur" ? euros(v, { round: true }) : String(v));

/** Histogramme mono-série : barres fines arrondies, grille discrète, info-bulle au survol, tableau accessible. */
export function BarChart({ data, unit = "eur", height = 180, label }: { data: { label: string; value: number }[]; unit?: "eur" | "count"; height?: number; label: string }) {
  const format = (v: number) => fmt(unit, v);
  const [hover, setHover] = useState<number | null>(null);
  const max = Math.max(1, ...data.map((d) => d.value));
  const nice = niceMax(max);
  const ticks = [0, nice / 2, nice];
  const W = 100 / data.length;
  return (
    <figure className="relative" aria-label={label}>
      <div className="relative" style={{ height }}>
        {ticks.map((t) => (
          <div key={t} className="absolute inset-x-0 flex items-center" style={{ bottom: `${(t / nice) * 100}%` }}>
            <span className="w-12 shrink-0 -translate-y-1/2 pr-2 text-right text-[10.5px] text-faint tnum">{format(t)}</span>
            <span className="h-px flex-1 -translate-y-1/2 bg-line-2" />
          </div>
        ))}
        <div className="absolute inset-y-0 left-12 right-0 flex items-end">
          {data.map((d, i) => (
            <div key={d.label} className="relative flex h-full items-end justify-center" style={{ width: `${W}%` }} onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)}>
              <div className={`w-[min(22px,60%)] rounded-t-[4px] transition-colors ${hover === i ? "bg-accent-2" : "bg-accent"}`} style={{ height: `${(d.value / nice) * 100}%`, minHeight: d.value > 0 ? 2 : 0 }} />
              {hover === i && (
                <div className="pointer-events-none absolute bottom-[calc(100%+6px)] z-10 whitespace-nowrap rounded-lg border border-line bg-white px-2.5 py-1.5 text-[12px] shadow-pop" style={{ bottom: `calc(${(d.value / nice) * 100}% + 8px)` }}>
                  <div className="text-mute">{d.label}</div>
                  <div className="font-semibold tnum">{format(d.value)}</div>
                </div>
              )}
            </div>
          ))}
        </div>
      </div>
      <div className="ml-12 mt-2 flex">
        {data.map((d) => <span key={d.label} className="truncate text-center text-[10.5px] text-mute" style={{ width: `${W}%` }}>{d.label}</span>)}
      </div>
      <table className="sr-only"><caption>{label}</caption><tbody>{data.map((d) => <tr key={d.label}><th>{d.label}</th><td>{format(d.value)}</td></tr>)}</tbody></table>
    </figure>
  );
}

function niceMax(v: number) {
  const p = Math.pow(10, Math.floor(Math.log10(v)));
  const n = v / p;
  return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10) * p;
}

/** Barres horizontales mono-série avec valeur en texte (pas de couleur seule). */
export function HBars({ data, unit = "count" }: { data: { label: string; value: number; href?: string }[]; unit?: "eur" | "count" }) {
  const format = (v: number) => fmt(unit, v);
  const max = Math.max(1, ...data.map((d) => d.value));
  return (
    <ul className="space-y-2.5">
      {data.map((d) => (
        <li key={d.label} className="grid grid-cols-[minmax(0,150px)_1fr_auto] items-center gap-3 text-[12.5px]" title={`${d.label} : ${format ? format(d.value) : d.value}`}>
          <span className="truncate text-ink-2">{d.label}</span>
          <span className="h-2 rounded-full bg-line-2"><span className="block h-2 rounded-full bg-accent" style={{ width: `${(d.value / max) * 100}%`, minWidth: d.value ? 4 : 0 }} /></span>
          <span className="w-16 text-right font-medium tnum">{format ? format(d.value) : d.value}</span>
        </li>
      ))}
    </ul>
  );
}
