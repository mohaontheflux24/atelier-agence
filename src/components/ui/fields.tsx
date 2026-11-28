import { cn } from "@/lib/utils";
import type { ComponentProps, ReactNode } from "react";

export function Field({ label, hint, children, className }: { label?: ReactNode; hint?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <label className={cn("block min-w-0", className)}>
      {label && <span className="label">{label}</span>}
      {children}
      {hint && <span className="hint block">{hint}</span>}
    </label>
  );
}

export function Input({ className, ...p }: ComponentProps<"input">) {
  return <input className={cn("field", className)} {...p} />;
}
export function Textarea({ className, ...p }: ComponentProps<"textarea">) {
  return <textarea className={cn("field", className)} {...p} />;
}
export function Select({ className, children, ...p }: ComponentProps<"select">) {
  return (
    <select className={cn("field", className)} {...p}>
      {children}
    </select>
  );
}

export function Toggle({ name, defaultChecked, label, hint }: { name: string; defaultChecked?: boolean; label: ReactNode; hint?: ReactNode }) {
  return (
    <label className="flex cursor-pointer items-start gap-3 py-1">
      <input type="checkbox" name={name} defaultChecked={defaultChecked} className="peer sr-only" />
      <span className="relative mt-0.5 h-[18px] w-8 shrink-0 rounded-full bg-[#dcdbd6] transition-colors after:absolute after:left-[2px] after:top-[2px] after:h-[14px] after:w-[14px] after:rounded-full after:bg-white after:shadow after:transition-transform peer-checked:bg-accent peer-checked:after:translate-x-[14px] peer-focus-visible:ring-2 peer-focus-visible:ring-accent/30" />
      <span className="text-[13.5px]">
        <span className="font-medium">{label}</span>
        {hint && <span className="block text-[12px] text-mute">{hint}</span>}
      </span>
    </label>
  );
}

export function MoneyInput({ name, defaultValue, ...p }: Omit<ComponentProps<"input">, "defaultValue"> & { name: string; defaultValue?: number }) {
  return (
    <div className="relative">
      <input name={name} inputMode="decimal" defaultValue={defaultValue !== undefined ? (defaultValue / 100).toFixed(2).replace(".", ",").replace(/,00$/, "") : undefined} className="field pr-8 tnum" {...p} />
      <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[13px] text-mute">€</span>
    </div>
  );
}
