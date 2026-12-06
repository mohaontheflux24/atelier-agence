import Link from "next/link";
import { FolderKanban, Plus, Search, LayoutList, Columns3 } from "lucide-react";
import { db } from "@/lib/db";
import { PROJECT_STATUSES, projectStatus } from "@/lib/constants";
import { PageHeader, EmptyState } from "@/components/ui/page";
import { Badge } from "@/components/ui/badge";
import { Button, LinkButton } from "@/components/ui/button";
import { Kanban } from "@/components/kanban";
import { euros } from "@/lib/money";
import { cn, fmtDate } from "@/lib/utils";
import { getSettings, projectQuota, projectTotals } from "@/lib/queries";

export const metadata = { title: "Projets" };

export default async function ProjectsPage({ searchParams }: { searchParams: Promise<{ q?: string; status?: string; view?: string; pack?: string }> }) {
  const { q = "", status = "", view = "table", pack = "" } = await searchParams;
  const settings = await getSettings();
  const packs = await db.pack.findMany({ orderBy: { sortOrder: "asc" } });
  const projects = await db.project.findMany({
    where: {
      AND: [
        q ? { OR: [{ name: { contains: q } }, { client: { company: { contains: q } } }, { sector: { contains: q } }] } : {},
        status ? { status } : view === "kanban" ? {} : {},
        pack ? { packId: pack } : {},
      ],
    },
    include: { client: true, pack: true, options: true, revisions: true, tasks: true },
    orderBy: [{ priority: "desc" }, { createdAt: "desc" }],
  });
  const now = Date.now();
  const rows = projects.map((p) => {
    const t = projectTotals(p, settings);
    const qt = projectQuota(p);
    const late = !!p.dueDate && p.dueDate.getTime() < now && !["PUBLISHED", "DONE", "CANCELLED"].includes(p.status);
    return { p, total: t.oneTimeTotal, monthly: t.monthly, qt, late };
  });
  const qs = (o: Record<string, string>) => "?" + new URLSearchParams({ q, status, pack, view, ...o }).toString();

  return (
    <>
      <PageHeader
        title="Projets"
        description={`${projects.length} projet${projects.length > 1 ? "s" : ""}`}
        actions={
          <>
            <div className="flex rounded-[9px] border border-line bg-white p-0.5">
              <Link href={qs({ view: "table" })} className={cn("flex h-8 items-center gap-1.5 rounded-[7px] px-2.5 text-[13px]", view !== "kanban" ? "bg-ink text-white" : "text-ink-2 hover:bg-hover")}><LayoutList className="h-3.5 w-3.5" />Tableau</Link>
              <Link href={qs({ view: "kanban" })} className={cn("flex h-8 items-center gap-1.5 rounded-[7px] px-2.5 text-[13px]", view === "kanban" ? "bg-ink text-white" : "text-ink-2 hover:bg-hover")}><Columns3 className="h-3.5 w-3.5" />Kanban</Link>
            </div>
            <LinkButton href="/projets/nouveau" variant="primary"><Plus className="h-4 w-4" />Nouveau projet</LinkButton>
          </>
        }
      />
      <form className="mb-4 flex flex-col gap-2 sm:flex-row">
        <input type="hidden" name="view" value={view} />
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-faint" />
          <input name="q" defaultValue={q} placeholder="Rechercher un projet, un client, un secteur…" className="field pl-9" />
        </div>
        {view !== "kanban" && <select name="status" defaultValue={status} className="field sm:w-56"><option value="">Tous les statuts</option>{PROJECT_STATUSES.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}</select>}
        <select name="pack" defaultValue={pack} className="field sm:w-40"><option value="">Tous les packs</option>{packs.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select>
        <Button type="submit">Filtrer</Button>
      </form>

      {projects.length === 0 ? (
        <div className="rounded-xl border border-line bg-panel"><EmptyState icon={<FolderKanban className="h-5 w-5" />} title="Aucun projet" description="Créez votre premier projet : client, pack, options, puis génération du site." action={<LinkButton href="/projets/nouveau" variant="primary" size="sm"><Plus className="h-3.5 w-3.5" />Nouveau projet</LinkButton>} /></div>
      ) : view === "kanban" ? (
        <Kanban projects={rows.map(({ p, total, qt, late }) => ({ id: p.id, name: p.name, client: p.client.company, pack: p.pack?.name ?? "—", amount: euros(total), status: p.status, due: p.dueDate ? `Livraison ${fmtDate(p.dueDate)}` : "Sans échéance", late, revisions: `${qt.used}/${qt.included} modif.`, priority: p.priority }))} />
      ) : (
        <>
          {/* Mobile : cartes entièrement cliquables → ouvre la fiche projet */}
          <div className="space-y-2.5 sm:hidden">
            {rows.map(({ p, total, monthly, qt, late }) => {
              const st = projectStatus(p.status);
              const done = p.tasks.filter((t) => t.done).length;
              return (
                <Link key={p.id} href={`/projets/${p.id}`} className="block rounded-xl border border-line bg-panel p-4 active:bg-hover">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="truncate font-medium">{p.name}{p.priority && <span className="ml-2 text-[10px] font-semibold uppercase text-gold">Prioritaire</span>}</div>
                      <div className="truncate text-[13px] text-mute">{p.client.company}</div>
                    </div>
                    <Badge tone={st.tone}>{st.label}</Badge>
                  </div>
                  <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12.5px] text-mute">
                    <span className="font-medium text-ink">{euros(total)}{monthly > 0 && <span className="font-normal text-mute"> + {euros(monthly)}/mois</span>}</span>
                    <span>{p.pack?.name ?? "Sans pack"}</span>
                    <span className={cn("tnum", qt.remaining === 0 && qt.included > 0 && "text-warn")}>{qt.used}/{qt.included} modif.</span>
                    {p.tasks.length > 0 && <span className="tnum">{done}/{p.tasks.length} tâches</span>}
                    {p.dueDate && <span className={cn(late && "font-medium text-danger")}>Livraison {fmtDate(p.dueDate)}</span>}
                  </div>
                </Link>
              );
            })}
          </div>
          {/* Desktop : tableau détaillé */}
          <div className="hidden overflow-hidden rounded-xl border border-line bg-panel sm:block">
            <div className="overflow-x-auto">
              <table className="tbl">
              <thead><tr><th>Projet</th><th>Client</th><th>Pack</th><th className="num">Montant</th><th>Options</th><th>Statut</th><th>Modifs</th><th>Tâches</th><th>Créé</th><th>Livraison</th></tr></thead>
              <tbody>
                {rows.map(({ p, total, monthly, qt, late }) => {
                  const st = projectStatus(p.status);
                  const done = p.tasks.filter((t) => t.done).length;
                  return (
                    <tr key={p.id}>
                      <td className="max-w-[240px]"><Link href={`/projets/${p.id}`} className="font-medium hover:underline">{p.name}</Link>{p.priority && <span className="ml-2 text-[10.5px] font-semibold uppercase text-gold">Prioritaire</span>}</td>
                      <td><Link href={`/clients/${p.clientId}`} className="text-ink-2 hover:underline">{p.client.company}</Link></td>
                      <td>{p.pack?.name ?? "—"}</td>
                      <td className="num font-medium">{euros(total)}{monthly > 0 && <div className="text-[11.5px] font-normal text-mute">+ {euros(monthly)}/mois</div>}</td>
                      <td className="text-ink-2">{p.options.length || "—"}</td>
                      <td><Badge tone={st.tone}>{st.label}</Badge></td>
                      <td className={cn("tnum", qt.remaining === 0 && qt.included > 0 && "text-warn")}>{qt.used}/{qt.included}</td>
                      <td className="tnum text-ink-2">{p.tasks.length ? `${done}/${p.tasks.length}` : "—"}</td>
                      <td className="text-mute">{fmtDate(p.createdAt)}</td>
                      <td className={cn(late ? "font-medium text-danger" : "text-mute")}>{fmtDate(p.dueDate)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            </div>
          </div>
        </>
      )}
    </>
  );
}
