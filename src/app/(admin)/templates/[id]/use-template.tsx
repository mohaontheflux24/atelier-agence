"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useConfirm, useToast } from "@/components/ui/feedback";
import { generateSite } from "@/app/actions/site";

export function UseTemplateForm({ templateId, projects, defaultProject, ai }: { templateId: string; projects: { id: string; label: string }[]; defaultProject?: string; ai: boolean }) {
  const [pid, setPid] = useState(defaultProject ?? projects[0]?.id ?? "");
  const [pending, start] = useTransition();
  const router = useRouter();
  const toast = useToast();
  const confirm = useConfirm();
  if (!projects.length) return <p className="text-[13px] text-mute">Aucun projet en cours.</p>;
  return (
    <div className="space-y-3">
      <select className="field" value={pid} onChange={(e) => setPid(e.target.value)}>{projects.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}</select>
      <Button variant="primary" className="w-full" disabled={pending || !pid} onClick={async () => {
        const label = projects.find((p) => p.id === pid)?.label ?? "";
        if (label.includes("remplace") && !(await confirm({ title: "Remplacer le site actuel ?", body: "L'ancienne version reste disponible dans l'historique des versions." }))) return;
        start(async () => {
          const r = await generateSite(pid, "template", templateId);
          if (r.ok) { toast.success(r.message ?? "Site créé"); router.push(`/createur/${pid}`); } else toast.error(r.message);
        });
      }}>{pending && <Loader2 className="h-4 w-4 animate-spin" />}{pending ? (ai ? "Génération IA…" : "Création…") : "Utiliser pour ce projet"}</Button>
      <p className="text-[12px] text-mute">{ai ? "L'IA réécrit les contenus pour le client en conservant ce design." : "Sans IA : design du template + contenus du dossier client (générateur structuré)."}</p>
    </div>
  );
}
