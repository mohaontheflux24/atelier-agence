"use client";
import { useState } from "react";
import { Monitor, Smartphone, Tablet } from "lucide-react";
import { cn } from "@/lib/utils";

export function DevicePreview({ src, pages }: { src: string; pages?: { slug: string; title: string }[] }) {
  const [d, setD] = useState<"desktop" | "tablet" | "mobile">("desktop");
  const [page, setPage] = useState("");
  const w = { desktop: "100%", tablet: "820px", mobile: "390px" }[d];
  const url = `${src}${src.includes("?") ? "&" : "?"}page=${encodeURIComponent(page)}`;
  return (
    <div className="overflow-hidden rounded-xl border border-line bg-[#e9e8e4]">
      <div className="flex flex-wrap items-center gap-2 border-b border-line bg-white px-3 py-2">
        <div className="flex rounded-lg bg-canvas p-0.5">
          {([["desktop", Monitor], ["tablet", Tablet], ["mobile", Smartphone]] as const).map(([k, I]) => (
            <button key={k} type="button" onClick={() => setD(k)} className={cn("rounded-md p-1.5", d === k ? "bg-white shadow-sm" : "text-mute hover:text-ink")} aria-label={k}><I className="h-4 w-4" /></button>
          ))}
        </div>
        {pages && pages.length > 1 && (
          <select value={page} onChange={(e) => setPage(e.target.value)} className="field h-8 w-auto py-0 text-[12.5px]">{pages.map((p) => <option key={p.slug} value={p.slug}>{p.title}</option>)}</select>
        )}
      </div>
      <div className="flex justify-center p-3 sm:p-5">
        <iframe key={url} src={url} title="Aperçu" className="h-[72vh] rounded-lg border border-line bg-white shadow-sm transition-[width] duration-300" style={{ width: w, maxWidth: "100%" }} />
      </div>
    </div>
  );
}
