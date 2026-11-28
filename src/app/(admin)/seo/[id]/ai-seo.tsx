"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/feedback";
import { seoAnalyze, applySiteOps } from "@/app/actions/site";
import { cn } from "@/lib/utils";

type Result = { summary: string; suggestions: { title: string; detail: string; priority: string }[]; ops: unknown[] };

export function AiSeo({ projectId, configured, defaultKeywords }: { projectId: string; configured: boolean; defaultKeywords: string }) {
  const [kw, setKw] = useState(defaultKeywords);
  const [res, setRes] = useState<Result | null>(null);
  const [pending, start] = useTransition();
  const toast = useToast();
  const router = useRouter();
  if (!configured) return <p className="text-[13px] text-mute">L&apos;analyse IA nécessite ANTHROPIC_API_KEY. L&apos;audit automatique ci-contre fonctionne sans IA.</p>;
  return (
    <div className="space-y-3">
      <input className="field" value={kw} onChange={(e) => setKw(e.target.value)} placeholder="Mots-clés et zone visés : barbier Marseille, coupe homme Vieux-Port…" />
      <Button variant="primary" disabled={pending} onClick={() => start(async () => { const r = await seoAnalyze(projectId, kw); if (r.ok) setRes(r.data as Result); else toast.error(r.message); })}>{pending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}Analyser avec l&apos;IA</Button>
      {res && (
        <div className="space-y-3 pt-2">
          <p className="text-[13.5px]">{res.summary}</p>
          <ul className="space-y-2">{res.suggestions.map((s, i) => <li key={i} className="rounded-lg border border-line p-3 text-[13px]"><div className="flex items-center gap-2 font-medium"><span className={cn("rounded-full px-2 py-0.5 text-[10.5px] font-semibold uppercase", s.priority === "haute" ? "bg-danger-soft text-danger" : s.priority === "moyenne" ? "bg-warn-soft text-warn" : "bg-[#f0efec] text-ink-2")}>{s.priority}</span>{s.title}</div><p className="mt-1 text-ink-2">{s.detail}</p></li>)}</ul>
          {res.ops.length > 0 && <Button variant="accent" disabled={pending} onClick={() => start(async () => { const r = await applySiteOps(projectId, JSON.stringify(res.ops), "Corrections SEO (IA)"); if (r.ok) { toast.success(r.message ?? "Appliqué"); setRes(null); router.refresh(); } else toast.error(r.message); })}>Appliquer les {res.ops.length} corrections sûres</Button>}
        </div>
      )}
    </div>
  );
}
