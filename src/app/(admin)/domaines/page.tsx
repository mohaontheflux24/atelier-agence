import Link from "next/link";
import { Globe } from "lucide-react";
import { db } from "@/lib/db";
import { DEPLOY_STATUSES, projectStatus } from "@/lib/constants";
import { PageHeader, EmptyState, Notice } from "@/components/ui/page";
import { Badge } from "@/components/ui/badge";
import { deployStatus } from "@/lib/deploy/vercel";
import { fmtDate } from "@/lib/utils";

export const metadata = { title: "Domaines & hébergement" };

export default async function DomainsPage() {
  const projects = await db.project.findMany({ where: { site: { isNot: null } }, include: { client: true, deployments: { orderBy: { createdAt: "desc" }, take: 1 }, _count: { select: { submissions: { where: { read: false } } } } }, orderBy: { updatedAt: "desc" } });
  const ds = deployStatus();
  return (
    <>
      <PageHeader title="Domaines & hébergement" description="Publication, domaines personnalisés, SSL et messages reçus par les sites." />
      {!ds.configured && <div className="mb-5"><Notice tone="warn" title="Publication Vercel non configurée">Ajoutez VERCEL_TOKEN pour publier directement. En attendant, chaque site peut être exporté en ZIP et hébergé où vous voulez.</Notice></div>}
      <div className="overflow-hidden rounded-xl border border-line bg-panel">
        {projects.length === 0 ? <EmptyState icon={<Globe className="h-5 w-5" />} title="Aucun site" description="Les sites générés apparaissent ici." /> : (
          <div className="overflow-x-auto"><table className="tbl">
            <thead><tr><th>Site</th><th>Statut projet</th><th>Domaine</th><th>SSL</th><th>Hébergeur</th><th>Dernier déploiement</th><th>Publié le</th><th>Messages</th></tr></thead>
            <tbody>{projects.map((p) => { const d = p.deployments[0]; const ds = d ? DEPLOY_STATUSES.find((x) => x.key === d.status) : null; const st = projectStatus(p.status); return (
              <tr key={p.id}>
                <td><Link href={`/domaines/${p.id}`} className="font-medium hover:underline">{p.siteName || p.client.company}</Link>{p.publishedUrl && <div className="text-[12px]"><a href={p.publishedUrl} target="_blank" rel="noreferrer" className="text-accent hover:underline">{p.publishedUrl.replace(/^https?:\/\//, "")}</a></div>}</td>
                <td><Badge tone={st.tone}>{st.label}</Badge></td>
                <td>{p.domain || <span className="text-mute">—</span>}</td>
                <td>{p.sslStatus === "ACTIVE" ? <Badge tone="success">Actif</Badge> : p.sslStatus === "PENDING" ? <Badge tone="warn">En attente</Badge> : <span className="text-mute">—</span>}</td>
                <td className="text-ink-2">{p.hostingProvider || "—"}</td>
                <td>{ds ? <Badge tone={ds.tone}>{ds.label}</Badge> : <span className="text-mute">Jamais</span>}</td>
                <td className="text-mute">{fmtDate(p.publishedAt)}</td>
                <td>{p._count.submissions ? <Badge tone="info">{p._count.submissions} non lu(s)</Badge> : <span className="text-mute">—</span>}</td>
              </tr>
            ); })}</tbody>
          </table></div>
        )}
      </div>
    </>
  );
}
