import { cn } from "@/lib/utils";
import type { Tone } from "@/lib/constants";
import type { ReactNode } from "react";

const tones: Record<Tone, string> = {
  neutral: "bg-[#f0efec] text-ink-2",
  info: "bg-info-soft text-info",
  warn: "bg-warn-soft text-warn",
  success: "bg-success-soft text-success",
  danger: "bg-danger-soft text-danger",
  accent: "bg-accent-soft text-accent",
};
const dots: Record<Tone, string> = { neutral: "bg-faint", info: "bg-info", warn: "bg-[#d4a017]", success: "bg-success", danger: "bg-danger", accent: "bg-accent" };

export function Badge({ tone = "neutral", children, dot = true, className }: { tone?: Tone | string; children: ReactNode; dot?: boolean; className?: string }) {
  const t = (tone in tones ? tone : "neutral") as Tone;
  return (
    <span className={cn("inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[11.5px] font-medium whitespace-nowrap", tones[t], className)}>
      {dot && <span className={cn("h-1.5 w-1.5 rounded-full", dots[t])} />}
      {children}
    </span>
  );
}
