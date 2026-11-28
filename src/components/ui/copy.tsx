"use client";
import { useState } from "react";
import { Check, Copy } from "lucide-react";
import { buttonClass } from "./button";

export function CopyField({ value, label = "Copier" }: { value: string; label?: string }) {
  const [ok, setOk] = useState(false);
  return (
    <div className="flex min-w-0 items-center gap-2">
      <input readOnly value={value} className="field h-8 min-w-0 flex-1 font-mono text-[12px]" onFocus={(e) => e.target.select()} />
      <button type="button" className={buttonClass("secondary", "sm")} onClick={async () => { await navigator.clipboard.writeText(value); setOk(true); setTimeout(() => setOk(false), 1500); }}>
        {ok ? <Check className="h-3.5 w-3.5 text-success" /> : <Copy className="h-3.5 w-3.5" />}{ok ? "Copié" : label}
      </button>
    </div>
  );
}
