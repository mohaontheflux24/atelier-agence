"use client";
import Link from "next/link";
import { useOptimistic, useTransition } from "react";
import { useRouter } from "next/navigation";
import { PROJECT_STATUSES } from "@/lib/constants";
import { setProjectStatus } from "@/app/actions/projects";
import { useToast } from "@/components/ui/feedback";
import { cn } from "@/lib/utils";

export type KanbanProject = { id: string; name: string; client: string; pack: string; amount: string; status: string; due: string; late: boolean; revisions: string; priority: boolean };

export function Kanban({ projects }: { projects: KanbanProject[] }) {
  const [, start] = useTransition();
  const router = useRouter();
  const toast = useToast();
  const [items, move] = useOptimistic(projects, (s, a: { id: string; status: string }) => s.map((p) => (p.id === a.id ? { ...p, status: a.status } : p)));
  const drop = (id: string, status: string) =>
    start(async () => {
      move({ id, status });
      const r = await setProjectStatus(id, status);
      if (!r.ok) toast.error(r.message);
      router.refresh();
    });
  const cols = PROJECT_STATUSES.filter((s) => s.key !== "CANCELLED" || items.some((p) => p.status === "CANCELLED"));
  return (
    <div className="scroll-thin -mx-4 overflow-x-auto px-4 pb-4 sm:-mx-6 sm:px-6 lg:-mx-10 lg:px-10">
      <div className="flex gap-3">
        {cols.map((col) => {
          const list = items.filter((p) => p.status === col.key);
          return (
            <div key={col.key} className="w-[260px] shrink-0 rounded-xl bg-[#efeeea] p-2" onDragOver={(e) => e.preventDefault()} onDrop={(e) => { const id = e.dataTransfer.getData("text/plain"); if (id) drop(id, col.key); }}>
              <div className="flex items-center justify-between px-1.5 pb-2 pt-1">
                <span className="text-[12.5px] font-medium text-ink-2">{col.label}</span>
                <span className="text-[11.5px] text-mute tnum">{list.length}</span>
              </div>
              <div className="min-h-[60px] space-y-2">
                {list.map((p) => (
                  <div key={p.id} draggable onDragStart={(e) => e.dataTransfer.setData("text/plain", p.id)} className="cursor-grab rounded-lg border border-line bg-white p-3 shadow-[0_1px_2px_rgb(0_0_0/0.04)] active:cursor-grabbing">
                    <Link href={`/projets/${p.id}`} className="block text-[13px] font-medium leading-snug hover:underline">{p.name}</Link>
                    <div className="mt-0.5 text-[12px] text-mute">{p.client}</div>
                    <div className="mt-2.5 flex items-center justify-between text-[11.5px]">
                      <span className="rounded bg-canvas px-1.5 py-0.5 font-medium">{p.pack}</span>
                      <span className="font-medium tnum">{p.amount}</span>
                    </div>
                    <div className="mt-2 flex items-center justify-between text-[11.5px] text-mute">
                      <span className={cn(p.late && "font-medium text-danger")}>{p.due}</span>
                      <span title="Modifications utilisées / incluses">{p.revisions}</span>
                    </div>
                    {p.priority && <div className="mt-2 text-[10.5px] font-semibold uppercase tracking-wide text-gold">Prioritaire</div>}
                  </div>
                ))}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
