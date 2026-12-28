import Link from "next/link";
import { notFound } from "next/navigation";
import { Box, Wand2, FileText, Trash2, ExternalLink, Plus, Check, X, Link2, Eye, ImagePlus, Search, Globe, Nfc, Download, Copy } from "lucide-react";
import { db } from "@/lib/db";
import { PROJECT_STATUSES, projectStatus, quoteStatus, revisionKind, revisionStatus, REVISION_KINDS, siteType, SITE_TYPES, SECTORS, billingShort } from "@/lib/constants";
import { PageHeader, Panel, KV, Notice, EmptyState } from "@/components/ui/page";
import { Badge } from "@/components/ui/badge";
import { Button, LinkButton } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { ActionForm, ActionButton, SubmitButton } from "@/components/ui/action-form";
import { Field, Input, Select, Textarea, Toggle } from "@/components/ui/fields";
import { CopyField } from "@/components/ui/copy";
import { euros, centsToInput } from "@/lib/money";
import { appUrl, asRecord, cn, fmtDate, relTime } from "@/lib/utils";
import { extraRevisionPrice, getSettings, projectQuota, projectTotals, revisionRules } from "@/lib/queries";
import { optionDTO, packDTO } from "@/lib/dto";
import { FEATURE_CHOICES, hoursToText, parseBrief, servicesToText } from "@/lib/brief";
import { fileUrl } from "@/lib/storage";
import { setProjectStatusForm, updateBrief, updateProjectMeta, addTask, toggleTask, deleteTask, deleteProject, duplicateProject, uploadAssets, deleteAsset, setProjectBilingual } from "@/app/actions/projects";
import { createQuote } from "@/app/actions/quotes";
import { createRevision, acceptRevision, refuseRevision, setRevisionStatus, setRevisionPrice, markRevisionNotified, deleteRevision } from "@/app/actions/revisions";
import { createIntakeForm, deleteIntakeForm, reopenIntakeForm } from "@/app/actions/intake";
import { createPreviewLink, revokePreviewLink } from "@/app/actions/preview";
import { generateSite } from "@/app/actions/site";
import { saveNotifyEmail, connectProjectTelegram, disconnectProjectTelegram, sendTestNotification } from "@/app/actions/notifications";
import { emailConfigured, telegramBotReady } from "@/lib/notify";
import { Bell, Film, UtensilsCrossed, Hammer } from "lucide-react";
import { PricingEditor } from "./pricing-editor";
import type { IntakeQuestion } from "@/lib/intake/questions";

export const maxDuration = 300;

const TABS = [
  { key: "apercu", label: "Aperçu" },
  { key: "infos", label: "Informations" },
  { key: "tarifs", label: "Tarifs & devis" },
  { key: "modifications", label: "Modifications" },
  { key: "collecte", label: "Collecte client" },
  { key: "presentation", label: "Présentation" },
];

export default async function ProjectPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ tab?: string }> }) {
  const { id } = await params;
  const { tab = "apercu" } = await searchParams;
  const p = await db.project.findUnique({
    where: { id },
    include: {
      client: true, pack: true, options: true, revisions: { orderBy: { createdAt: "desc" } }, tasks: { orderBy: { createdAt: "asc" } },
      quotes: { orderBy: { createdAt: "desc" } }, intakeForms: { orderBy: { createdAt: "desc" } }, assets: { orderBy: { createdAt: "desc" } },
      site: { select: { id: true, updatedAt: true } }, previewLinks: { orderBy: { createdAt: "desc" } }, activities: { orderBy: { createdAt: "desc" }, take: 25 },
      deployments: { orderBy: { createdAt: "desc" }, take: 1 }, payments: true,
      visits: { orderBy: { day: "desc" }, take: 90 },
    },
  });
  if (!p) notFound();
  const settings = await getSettings();
  const totals = projectTotals(p, settings);
  const quota = projectQuota(p);
  const st = projectStatus(p.status);
  const brief = parseBrief(p.brief);
  const today = new Date().toISOString().slice(0, 10);
  const from30 = new Date(Date.now() - 29 * 86400000).toISOString().slice(0, 10);
  const vSum = p.visits.filter((v) => v.day >= from30).reduce((a, v) => ({ views: a.views + v.views, calls: a.calls + v.calls, whatsapp: a.whatsapp + v.whatsapp, leads: a.leads + v.leads }), { views: 0, calls: 0, whatsapp: 0, leads: 0 });
  const vToday = p.visits.find((v) => v.day === today);
  const last14 = Array.from({ length: 14 }, (_, i) => { const d = new Date(Date.now() - (13 - i) * 86400000).toISOString().slice(0, 10); return { day: d, views: p.visits.find((v) => v.day === d)?.views ?? 0 }; });
  const maxV = Math.max(1, ...last14.map((d) => d.views));
  const paid = p.payments.filter((x) => x.status === "RECEIVED").reduce((a, x) => a + x.amount, 0);

  return (
    <>
      <PageHeader
        eyebrow={<><Link href="/projets" className="hover:text-ink">Projets</Link> · <Link href={`/clients/${p.clientId}`} className="hover:text-ink">{p.client.company}</Link></>}
        title={p.name}
        description={[p.pack ? `Pack ${p.pack.name}` : "Sans pack", siteType(p.siteType).label, p.sector].filter(Boolean).join(" · ")}
        actions={
          <>
            <ActionForm action={setProjectStatusForm.bind(null, p.id)} className="flex items-center gap-2">
              <Select name="status" defaultValue={p.status} className="h-9 w-52" aria-label="Statut du projet">{PROJECT_STATUSES.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}</Select>
              <SubmitButton variant="secondary">Changer</SubmitButton>
            </ActionForm>
            {p.site ? <LinkButton href={`/createur/${p.id}`} variant="primary"><Wand2 className="h-4 w-4" />Ouvrir l&apos;éditeur</LinkButton> : null}
          </>
        }
      >
        <div className="mt-3"><Badge tone={st.tone}>{st.label}</Badge></div>
      </PageHeader>

      <nav className="scroll-thin -mx-1 mb-6 flex gap-1 overflow-x-auto border-b border-line px-1">
        {TABS.map((t) => (
          <Link key={t.key} href={`?tab=${t.key}`} className={cn("relative whitespace-nowrap px-3 pb-2.5 pt-1 text-[13.5px] transition-colors", tab === t.key ? "font-medium text-ink after:absolute after:inset-x-2 after:-bottom-px after:h-[2px] after:rounded-full after:bg-ink" : "text-mute hover:text-ink")}>
            {t.label}
            {t.key === "modifications" && p.revisions.some((r) => r.status === "PENDING") && <span className="ml-1.5 inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-warn px-1 text-[10px] font-semibold text-white">{p.revisions.filter((r) => r.status === "PENDING").length}</span>}
          </Link>
        ))}
      </nav>

      {tab === "apercu" && (
        <div className="grid gap-5 lg:grid-cols-[1fr_340px]">
          <div className="space-y-5">
            {!p.site ? (
              <Panel title="Site web" description="Aucun site généré pour l'instant.">
                <div className="flex flex-wrap gap-2">
                  <ActionButton size="md" variant="accent" action={generateSite.bind(null, p.id, "ai")} successMessage="Site généré"><Wand2 className="h-4 w-4" />Générer avec l&apos;IA</ActionButton>
                  <ActionButton size="md" action={generateSite.bind(null, p.id, "local")}>Générateur structuré (sans IA)</ActionButton>
                  <ActionButton size="md" action={generateSite.bind(null, p.id, "local", undefined, "3d-light", undefined)} successMessage="Site généré (3D interactif)"><Box className="h-4 w-4" />3D interactif</ActionButton>
                  <ActionButton size="md" action={generateSite.bind(null, p.id, "local", undefined, "restaurant", undefined)} successMessage="Site généré (restaurant immersif)"><UtensilsCrossed className="h-4 w-4" />Restaurant immersif</ActionButton>
                  <ActionButton size="md" action={generateSite.bind(null, p.id, "local", undefined, "renovation", undefined)} successMessage="Site généré (rénovation immersive)"><Hammer className="h-4 w-4" />Rénovation immersive</ActionButton>
                  <LinkButton href={`/templates?project=${p.id}`}>Choisir un template</LinkButton>
                </div>
              </Panel>
            ) : (
              <Panel title="Site web" description={`Dernière modification ${relTime(p.site.updatedAt)}`} actions={<LinkButton size="sm" href={`/createur/${p.id}`}><Wand2 className="h-3.5 w-3.5" />Éditeur</LinkButton>}>
                <div className="flex flex-wrap gap-2 text-[13px]">
                  <LinkButton size="sm" href={`?tab=presentation`}><Eye className="h-3.5 w-3.5" />Présenter au client</LinkButton>
                  <LinkButton size="sm" href={`/seo/${p.id}`}><Search className="h-3.5 w-3.5" />SEO</LinkButton>
                  <LinkButton size="sm" href={`/domaines/${p.id}`}><Globe className="h-3.5 w-3.5" />Publication</LinkButton>
                  {p.publishedUrl && <a className="inline-flex items-center gap-1 text-accent hover:underline" href={p.publishedUrl} target="_blank" rel="noreferrer"><ExternalLink className="h-3.5 w-3.5" />{p.publishedUrl.replace(/^https?:\/\//, "")}</a>}
                </div>
                <div className="mt-3 border-t border-line-2 pt-3">
                  <div className="mb-1.5 text-[12px] font-medium text-ink-2">Langues du site publié</div>
                  <div className="flex flex-wrap items-center gap-2 text-[13px]">
                    <span className={cn("rounded-full px-2 py-0.5 text-[12px] font-medium", brief.bilingualNL ? "bg-accent-soft text-accent" : "bg-canvas text-mute")}>{brief.bilingualNL ? "FR + NL" : "FR uniquement"}</span>
                    <ActionButton size="sm" action={setProjectBilingual.bind(null, p.id, !brief.bilingualNL)} successMessage={brief.bilingualNL ? "NL désactivé" : "NL activé"}>{brief.bilingualNL ? "Retirer le néerlandais" : "Ajouter le néerlandais (NL)"}</ActionButton>
                  </div>
                  <div className="mt-1 text-[11px] text-mute">La version néerlandaise est générée automatiquement (traduction IA) lors de la publication.</div>
                </div>
                <div className="mt-3 border-t border-line-2 pt-3">
                  <div className="mb-1.5 text-[12px] font-medium text-ink-2">Refaire le site</div>
                  <div className="flex flex-wrap gap-2 text-[13px]">
                    <ActionButton size="sm" variant="accent" action={generateSite.bind(null, p.id, "ai")} confirm={{ title: "Régénérer le site avec l'IA ?", body: "Le site actuel sera remplacé. L'ancienne version reste récupérable dans l'historique de l'éditeur.", confirmLabel: "Régénérer (IA)" }} successMessage="Site régénéré"><Wand2 className="h-3.5 w-3.5" />Régénérer (IA)</ActionButton>
                    <ActionButton size="sm" action={generateSite.bind(null, p.id, "local")} confirm={{ title: "Régénérer avec le générateur structuré ?", body: "Reconstruit un site propre et coloré à partir des infos du projet. Le site actuel sera remplacé ; l'ancienne version reste dans l'historique de l'éditeur.", confirmLabel: "Régénérer" }} successMessage="Site régénéré">Générateur structuré</ActionButton>
                    <ActionButton size="sm" action={generateSite.bind(null, p.id, "local", undefined, "immersive")} confirm={{ title: "Régénérer en style immersif ?", body: "Reconstruit le site avec des sections immersives (effet de zoom au défilement). Ajoutez de belles photos au projet pour un meilleur rendu. L'ancienne version reste dans l'historique.", confirmLabel: "Régénérer en immersif" }} successMessage="Site régénéré (immersif)"><Wand2 className="h-3.5 w-3.5" />Immersif</ActionButton>
                    <ActionButton size="sm" action={generateSite.bind(null, p.id, "local", undefined, "cinematic")} confirm={{ title: "Régénérer en cinématique sombre ?", body: "Rendu sombre haut de gamme : hero plein écran, très grands titres, zoom au défilement. L'effet « site qui se vend cher ». Idéal avec de belles photos. L'ancienne version reste dans l'historique.", confirmLabel: "Régénérer (sombre)" }} successMessage="Site régénéré (cinématique sombre)"><Film className="h-3.5 w-3.5" />Cinématique sombre</ActionButton>
                    <ActionButton size="sm" action={generateSite.bind(null, p.id, "local", undefined, "cinematic-light")} confirm={{ title: "Régénérer en cinématique clair ?", body: "Même rendu premium (hero plein écran, grands titres, zoom au défilement) mais en ambiance claire : fond crème lumineux, épuré et élégant. L'ancienne version reste dans l'historique.", confirmLabel: "Régénérer (clair)" }} successMessage="Site régénéré (cinématique clair)"><Film className="h-3.5 w-3.5" />Cinématique clair</ActionButton>
                    <ActionButton size="sm" action={generateSite.bind(null, p.id, "local", undefined, "3d-light", undefined)} confirm={{ title: "Régénérer en 3D interactif ?", body: "L'accueil s'ouvre sur un produit en 3D à personnaliser, avec points à toucher et demande de devis. Le modèle (canapé, montre ou flacon) suit le métier et se change dans l'éditeur. L'ancienne version reste dans l'historique.", confirmLabel: "Régénérer (3D)" }} successMessage="Site régénéré (3D interactif)"><Box className="h-3.5 w-3.5" />3D interactif</ActionButton>
                    <ActionButton size="sm" action={generateSite.bind(null, p.id, "local", undefined, "restaurant", undefined)} confirm={{ title: "Régénérer en restaurant immersif ?", body: "L'accueil présente un plat central qui tourne et change à chaque élément de la carte au défilement, avec bouton « Ajouter à la commande ». Thème sombre. Ajoutez de belles photos de plats pour un meilleur rendu. L'ancienne version reste dans l'historique.", confirmLabel: "Régénérer (restaurant)" }} successMessage="Site régénéré (restaurant immersif)"><UtensilsCrossed className="h-3.5 w-3.5" />Restaurant immersif</ActionButton>
                    <ActionButton size="sm" action={generateSite.bind(null, p.id, "local", undefined, "renovation", undefined)} confirm={{ title: "Régénérer en rénovation immersive ?", body: "L'accueil présente un grand visuel qui se transforme au défilement (maison délabrée → chantier → rénovée), avec les étapes à droite. Les emplacements photo sont à remplir avec la génération d'images IA. Remplace la section produit 3D. L'ancienne version reste dans l'historique.", confirmLabel: "Régénérer (rénovation)" }} successMessage="Site régénéré (rénovation immersive)"><Hammer className="h-3.5 w-3.5" />Rénovation immersive</ActionButton>
                  </div>
                </div>
              </Panel>
            )}
            {p.site && (p.publishedUrl || vSum.views > 0) && (
              <Panel title="Visites du site" description={p.publishedUrl ? "30 derniers jours" : "Les statistiques démarreront une fois le site publié."}>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  {([["Visites", vSum.views], ["Appels", vSum.calls], ["WhatsApp", vSum.whatsapp], ["Demandes", vSum.leads]] as const).map(([l, n]) => (
                    <div key={l} className="rounded-lg border border-line bg-canvas p-3">
                      <div className="tnum text-[22px] font-semibold">{n}</div>
                      <div className="text-[12px] text-mute">{l}</div>
                    </div>
                  ))}
                </div>
                <div className="mt-4 flex h-16 items-end gap-1">
                  {last14.map((d) => (
                    <div key={d.day} className="flex-1 rounded-t bg-accent/70" style={{ height: `${Math.round((d.views / maxV) * 100)}%`, minHeight: d.views ? 4 : 1 }} title={`${d.day} : ${d.views} visite(s)`} />
                  ))}
                </div>
                <div className="mt-1 text-[11px] text-mute">Visites par jour (14 derniers jours){vToday ? ` — aujourd'hui : ${vToday.views}` : ""}</div>
              </Panel>
            )}
            <Panel title="Tâches" padded={false}>
              <ul className="divide-y divide-line-2">
                {p.tasks.map((t) => (
                  <li key={t.id} className="group flex items-center gap-3 px-5 py-2.5">
                    <ActionButton variant="ghost" size="icon" className={cn("!h-5 !w-5 !rounded-[6px] border", t.done ? "border-accent bg-accent text-white hover:bg-accent" : "border-[#cfcec9]")} action={toggleTask.bind(null, t.id)} title={t.done ? "Marquer à faire" : "Marquer comme fait"}>{t.done && <Check className="h-3 w-3" strokeWidth={3} />}</ActionButton>
                    <span className={cn("flex-1 text-[13.5px]", t.done && "text-mute line-through")}>{t.title}</span>
                    <ActionButton variant="ghost" size="icon" className="opacity-0 group-hover:opacity-100" action={deleteTask.bind(null, t.id)} title="Supprimer"><X className="h-3.5 w-3.5" /></ActionButton>
                  </li>
                ))}
              </ul>
              <ActionForm action={addTask.bind(null, p.id)} resetOnSuccess className="flex gap-2 border-t border-line-2 px-5 py-3">
                <Input name="title" placeholder="Nouvelle tâche…" className="h-8" />
                <SubmitButton size="sm" variant="secondary"><Plus className="h-3.5 w-3.5" />Ajouter</SubmitButton>
              </ActionForm>
            </Panel>
            <Panel title="Activité">
              {p.activities.length ? (
                <ol className="space-y-2.5">{p.activities.map((a) => <li key={a.id} className="flex justify-between gap-4 text-[13px]"><span>{a.message}</span><span className="shrink-0 text-[12px] text-mute">{relTime(a.createdAt)}</span></li>)}</ol>
              ) : <p className="text-[13px] text-mute">Aucune activité.</p>}
            </Panel>
          </div>
          <div className="space-y-5">
            <Panel title="Montant">
              <div className="text-[28px] font-semibold tracking-[-0.03em] tnum">{euros(totals.oneTimeTotalTTC)}</div>
              {(totals.monthly > 0 || totals.yearly > 0) && <div className="text-[12.5px] text-mute">+ {totals.monthly > 0 ? `${euros(totals.monthly)}/mois` : ""}{totals.monthly > 0 && totals.yearly > 0 ? " · " : ""}{totals.yearly > 0 ? `${euros(totals.yearly)}/an` : ""}</div>}
              <dl className="mt-4">
                <KV k="Pack" v={p.pack ? `${p.pack.name}` : "—"} />
                <KV k="Options" v={p.options.length || "—"} />
                <KV k="Encaissé" v={euros(paid)} />
                <KV k="Reste à encaisser" v={euros(Math.max(0, totals.oneTimeTotalTTC - paid))} />
              </dl>
              <LinkButton href="?tab=tarifs" size="sm" className="mt-3 w-full">Modifier la tarification</LinkButton>
            </Panel>
            <Panel title="Modifications incluses">
              <QuotaBar used={quota.used} included={quota.included} over={quota.overQuotaIds.length} />
              <LinkButton href="?tab=modifications" size="sm" className="mt-3 w-full">Gérer les demandes</LinkButton>
            </Panel>
            <Panel title="Planning">
              <ActionForm action={updateProjectMeta.bind(null, p.id)} className="space-y-3">
                <Field label="Livraison prévue"><Input type="date" name="dueDate" defaultValue={p.dueDate ? p.dueDate.toISOString().slice(0, 10) : ""} /></Field>
                <Toggle name="priority" defaultChecked={p.priority} label="Prioritaire" />
                <Field label="Notes"><Textarea name="notes" rows={4} defaultValue={p.notes} /></Field>
                <SubmitButton size="sm" variant="secondary">Enregistrer</SubmitButton>
              </ActionForm>
            </Panel>
            <Panel title="Raccourcis">
              <div className="grid gap-2 text-[13px]">
                <Link href={`/seo/${p.id}`} className="flex items-center gap-2 hover:underline"><Search className="h-3.5 w-3.5 text-mute" />Google & SEO</Link>
                <Link href={`/nfc?client=${p.clientId}&project=${p.id}`} className="flex items-center gap-2 hover:underline"><Nfc className="h-3.5 w-3.5 text-mute" />Commande NFC</Link>
                <Link href={`/facturation?project=${p.id}`} className="flex items-center gap-2 hover:underline"><FileText className="h-3.5 w-3.5 text-mute" />Paiements & factures</Link>
              </div>
              <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-line-2 pt-4">
                <ActionButton variant="secondary" action={duplicateProject.bind(null, p.id)} confirm={{ title: "Dupliquer ce projet ?", body: "Crée une copie complète (site, images, options) comme point de départ pour un nouveau client. Vous pourrez ensuite changer le client et les textes.", confirmLabel: "Dupliquer" }} successMessage="Projet dupliqué"><Copy className="h-3.5 w-3.5" />Dupliquer</ActionButton>
                <ActionButton variant="danger" action={deleteProject.bind(null, p.id)} confirm={{ title: "Supprimer ce projet ?", body: "Site, versions, devis, demandes et fichiers seront supprimés définitivement.", confirmLabel: "Supprimer", danger: true }}><Trash2 className="h-3.5 w-3.5" />Supprimer le projet</ActionButton>
              </div>
            </Panel>
            <Panel title={<span className="flex items-center gap-2"><Bell className="h-4 w-4 text-mute" />Alertes de réservation</span>} description="Soyez prévenu(e) à chaque formulaire reçu (contact, devis, réservation d'appel) sur le site publié.">
              <div className="space-y-4 text-[13px]">
                <div>
                  <div className="mb-1 flex items-center gap-2 font-medium">Email {emailConfigured() ? <Badge tone="success" dot={false}>actif</Badge> : <Badge tone="neutral" dot={false}>non configuré</Badge>}</div>
                  <ActionForm action={saveNotifyEmail.bind(null, p.id)} className="flex gap-2">
                    <Input name="notifyEmail" type="email" defaultValue={brief.notifyEmail} placeholder={brief.email || "email de réception"} className="h-8" />
                    <SubmitButton size="sm" variant="secondary">Enregistrer</SubmitButton>
                  </ActionForm>
                  <p className="mt-1 text-[11px] text-mute">Vide = l&apos;email du site ({brief.email || "non renseigné"}) est utilisé.{!emailConfigured() && " L'envoi d'emails s'active avec une clé Resend (voir Paramètres)."}</p>
                </div>
                <div className="border-t border-line-2 pt-3">
                  <div className="mb-1 flex items-center gap-2 font-medium">Telegram (gratuit) {brief.telegramChatId ? <Badge tone="success" dot={false}>connecté</Badge> : <Badge tone="neutral" dot={false}>non connecté</Badge>}</div>
                  {!telegramBotReady() ? (
                    <p className="text-[11px] text-mute">Le robot Telegram n&apos;est pas encore configuré. Créez-le via @BotFather, ajoutez la clé TELEGRAM_BOT_TOKEN, puis revenez ici.</p>
                  ) : brief.telegramChatId ? (
                    <div className="flex flex-wrap gap-2">
                      <ActionButton size="sm" action={disconnectProjectTelegram.bind(null, p.id)} confirm="Déconnecter Telegram pour ce projet ?">Déconnecter</ActionButton>
                      <ActionButton size="sm" variant="secondary" action={sendTestNotification.bind(null, p.id)}>Envoyer un test</ActionButton>
                    </div>
                  ) : (
                    <>
                      <p className="mb-2 text-[11px] text-mute">Le destinataire ouvre le robot sur Telegram et envoie « /start », puis cliquez ci-dessous pour le relier.</p>
                      <div className="flex flex-wrap gap-2">
                        <ActionButton size="sm" variant="primary" action={connectProjectTelegram.bind(null, p.id)} successMessage="Telegram connecté">Connecter Telegram</ActionButton>
                        <ActionButton size="sm" variant="secondary" action={sendTestNotification.bind(null, p.id)}>Envoyer un test</ActionButton>
                      </div>
                    </>
                  )}
                </div>
              </div>
            </Panel>
          </div>
        </div>
      )}

      {tab === "infos" && <InfoTab p={p} brief={brief} />}

      {tab === "tarifs" && (
        <div className="space-y-6">
          <PricingEditor
            projectId={p.id}
            packs={(await db.pack.findMany({ where: { active: true }, orderBy: { sortOrder: "asc" } })).map(packDTO)}
            options={(await db.option.findMany({ where: { OR: [{ active: true }, { id: { in: p.options.map((o) => o.optionId ?? "") } }] }, orderBy: { sortOrder: "asc" } })).map(optionDTO)}
            vatRate={settings.vatRate}
            defaultExtraPrice={settings.extraRevisionPrice}
            customLines={p.options.filter((o) => !o.optionId).map((o) => ({ name: o.name, unitPrice: o.unitPrice, quantity: o.quantity, billing: o.billing }))}
            billableRevisions={p.revisions.filter((r) => r.billable && r.status !== "REFUSED" && r.price > 0).map((r) => ({ title: r.title, price: r.price }))}
            initial={{
              packId: p.packId, customPackPrice: p.customPackPrice,
              sel: Object.fromEntries(p.options.filter((o) => o.optionId).map((o) => [o.optionId!, o.quantity])),
              prices: Object.fromEntries(p.options.filter((o) => o.optionId).map((o) => [o.optionId!, o.unitPrice])),
              discountType: p.discountType as "NONE", discountValue: p.discountValue, revisionsIncludedOverride: p.revisionsIncludedOverride, extraRevisionPrice: p.extraRevisionPrice,
            }}
          />
          <Panel title="Devis" padded={false} actions={<ActionButton variant="primary" action={createQuote.bind(null, p.id)}><FileText className="h-3.5 w-3.5" />Générer un devis</ActionButton>}>
            {p.quotes.length === 0 ? <p className="px-5 py-6 text-[13px] text-mute">Aucun devis. Enregistrez la tarification puis générez le devis PDF.</p> : (
              <table className="tbl"><thead><tr><th>Numéro</th><th>Statut</th><th className="num">Total</th><th>Émis</th><th>Validité</th><th></th></tr></thead><tbody>
                {p.quotes.map((q) => { const s = quoteStatus(q.status); return (
                  <tr key={q.id}><td><Link href={`/devis/${q.id}`} className="font-medium hover:underline">{q.number}</Link></td><td><Badge tone={s.tone}>{s.label}</Badge></td><td className="num">{euros(Number(asRecord(q.totals).oneTimeTotalTTC ?? 0))}</td><td className="text-mute">{fmtDate(q.issuedAt)}</td><td className="text-mute">{fmtDate(q.validUntil)}</td><td className="text-right"><a href={`/api/quotes/${q.id}/pdf`} className="inline-flex items-center gap-1 text-[12.5px] hover:underline" target="_blank"><Download className="h-3.5 w-3.5" />PDF</a></td></tr>
                ); })}
              </tbody></table>
            )}
          </Panel>
        </div>
      )}

      {tab === "modifications" && <RevisionsTab p={p} quota={quota} unitPrice={extraRevisionPrice(p, settings)} rules={revisionRules(settings)} />}
      {tab === "collecte" && <IntakeTab p={p} />}
      {tab === "presentation" && <PresentationTab p={p} />}
    </>
  );
}

function QuotaBar({ used, included, over }: { used: number; included: number; over: number }) {
  const cells = Array.from({ length: Math.max(included, 1) });
  return (
    <div>
      <div className="flex items-baseline justify-between">
        <span className="text-[26px] font-semibold tracking-[-0.03em] tnum">{Math.max(0, included - used)}<span className="text-[14px] font-normal text-mute"> / {included} restante(s)</span></span>
      </div>
      <div className="mt-3 flex gap-1">{cells.map((_, i) => <span key={i} className={cn("h-2 flex-1 rounded-full", i < used ? "bg-ink" : "bg-line")} />)}</div>
      <p className="mt-2 text-[12.5px] text-mute">{used} utilisée(s){over > 0 && <span className="font-medium text-warn"> · {over} hors quota (facturée{over > 1 ? "s" : ""})</span>}</p>
    </div>
  );
}

type FullProject = NonNullable<Awaited<ReturnType<typeof loadType>>>;
// eslint-disable-next-line @typescript-eslint/no-unused-vars -- utilisé uniquement pour inférer le type
async function loadType(id: string) {
  return db.project.findUnique({ where: { id }, include: { client: true, pack: true, options: true, revisions: true, tasks: true, quotes: true, intakeForms: true, assets: true, site: { select: { id: true, updatedAt: true } }, previewLinks: true, activities: true, deployments: true, payments: true } });
}

function InfoTab({ p, brief }: { p: FullProject; brief: ReturnType<typeof parseBrief> }) {
  const photos = p.assets.filter((a) => a.kind !== "DOCUMENT");
  return (
    <div className="grid gap-5 lg:grid-cols-[1fr_360px]">
      <Panel title="Informations du projet" description="Utilisées pour la génération du site. Les réponses du formulaire client sont importées ici automatiquement.">
        <ActionForm action={updateBrief.bind(null, p.id)} className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Nom du projet"><Input name="projectName" defaultValue={p.name} /></Field>
            <Field label="Nom affiché de l'entreprise"><Input name="businessName" defaultValue={brief.businessName || p.client.company} /></Field>
            <Field label="Secteur / métier"><Input name="sector" list="sectors" defaultValue={p.sector} /><datalist id="sectors">{SECTORS.map((s) => <option key={s.key} value={s.label} />)}</datalist></Field>
            <Field label="Type de site"><Select name="siteType" defaultValue={p.siteType}>{SITE_TYPES.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}</Select></Field>
          </div>
          <Field label="Description de l'activité"><Textarea name="description" rows={4} defaultValue={brief.description} /></Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Clientèle visée"><Textarea name="targetAudience" rows={2} defaultValue={brief.targetAudience} /></Field>
            <Field label="Points forts (un par ligne)"><Textarea name="strengths" rows={2} defaultValue={brief.strengths} /></Field>
          </div>
          <Field label="Services" hint="nom | description | prix — une ligne par service"><Textarea name="services" rows={5} className="font-mono text-[12.5px]" defaultValue={servicesToText(brief.services)} /></Field>
          <Field label="Menu" hint="# Catégorie puis plat | description | prix"><Textarea name="menuText" rows={4} className="font-mono text-[12.5px]" defaultValue={brief.menuText} /></Field>
          <Field label="Remarque tarifs"><Input name="pricesText" defaultValue={brief.pricesText} /></Field>
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Téléphone"><Input name="phone" defaultValue={brief.phone} /></Field>
            <Field label="WhatsApp"><Input name="whatsapp" defaultValue={brief.whatsapp} /></Field>
            <Field label="Email"><Input name="email" defaultValue={brief.email} /></Field>
            <Field label="Adresse" className="sm:col-span-3"><Input name="address" defaultValue={brief.address} /></Field>
            <Field label="Code postal"><Input name="postalCode" defaultValue={brief.postalCode} /></Field>
            <Field label="Ville"><Input name="city" defaultValue={brief.city} /></Field>
            <Field label="Lien de réservation"><Input name="bookingUrl" defaultValue={brief.bookingUrl} /></Field>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Horaires" hint="Lundi : 9h – 19h"><Textarea name="hours" rows={4} defaultValue={hoursToText(brief.hours)} /></Field>
            <Field label="Zone d'intervention"><Textarea name="zone" rows={4} defaultValue={brief.zone} /></Field>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            {["instagram", "facebook", "tiktok", "linkedin", "google"].map((k) => <Input key={k} name={`social_${k}`} defaultValue={brief.socials[k] ?? ""} placeholder={`${k} — https://`} />)}
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Style souhaité"><Input name="style" defaultValue={brief.style} /></Field>
            <Field label="Couleurs"><Input name="colors" defaultValue={brief.colors} /></Field>
          </div>
          <Field label="Inspirations"><Textarea name="inspirations" rows={2} defaultValue={brief.inspirations} /></Field>
          <div>
            <span className="label">Fonctionnalités</span>
            <div className="flex flex-wrap gap-x-5 gap-y-2">{Array.from(new Set([...FEATURE_CHOICES, ...brief.features])).map((f) => <label key={f} className="flex items-center gap-2 text-[13px]"><input type="checkbox" name="features" value={f} defaultChecked={brief.features.includes(f)} />{f}</label>)}</div>
          </div>
          <Field label="Équipe"><Textarea name="team" rows={2} defaultValue={brief.team} /></Field>
          <Field label="Informations supplémentaires"><Textarea name="extra" rows={4} defaultValue={brief.extra} /></Field>
          <Field label="Instructions pour la génération IA"><Textarea name="instructions" rows={3} defaultValue={brief.instructions} /></Field>
          <div className="flex justify-end"><SubmitButton>Enregistrer les informations</SubmitButton></div>
        </ActionForm>
      </Panel>
      <div className="space-y-5">
        <Panel title="Logo & photos" description={`${photos.length} fichier(s)`}>
          <ActionForm action={uploadAssets.bind(null, p.id)} resetOnSuccess className="space-y-2">
            <div className="flex gap-2">
              <Select name="kind" className="h-9 w-32"><option value="PHOTO">Photos</option><option value="LOGO">Logo</option></Select>
              <Input name="files" type="file" accept="image/*" multiple className="py-1.5" />
            </div>
            <SubmitButton size="sm" variant="secondary"><ImagePlus className="h-3.5 w-3.5" />Envoyer</SubmitButton>
          </ActionForm>
          <div className="mt-4 grid grid-cols-3 gap-2">
            {photos.map((a) => (
              <div key={a.id} className="group relative aspect-square overflow-hidden rounded-lg border border-line bg-canvas">
                <img src={fileUrl(a.path)} alt={a.alt} className={cn("h-full w-full", a.kind === "LOGO" ? "object-contain p-2" : "object-cover")} />
                <span className="absolute left-1 top-1 rounded bg-black/55 px-1 text-[9.5px] font-medium text-white">{a.kind === "LOGO" ? "Logo" : a.source === "AI" ? "IA" : a.source === "CLIENT" ? "Client" : "Photo"}</span>
                <ActionButton variant="secondary" size="icon" className="absolute right-1 top-1 h-6 w-6 opacity-0 group-hover:opacity-100" action={deleteAsset.bind(null, a.id)} confirm="Supprimer ce fichier ?" title="Supprimer"><X className="h-3 w-3" /></ActionButton>
              </div>
            ))}
          </div>
        </Panel>
      </div>
    </div>
  );
}

function RevisionsTab({ p, quota, unitPrice, rules }: { p: FullProject; quota: ReturnType<typeof projectQuota>; unitPrice: number; rules: ReturnType<typeof revisionRules> }) {
  const over = new Set(quota.overQuotaIds);
  return (
    <div className="grid gap-5 lg:grid-cols-[1fr_340px]">
      <div className="space-y-5">
        <Panel title="Demandes de modification" padded={false} actions={
          <Modal title="Nouvelle demande" trigger={<Button size="sm" variant="primary"><Plus className="h-3.5 w-3.5" />Enregistrer une demande</Button>}>
            <ActionForm action={createRevision.bind(null, p.id)} className="space-y-4">
              <Field label="Intitulé"><Input name="title" required placeholder="Ex : changer la photo de l'accueil" /></Field>
              <Field label="Détail"><Textarea name="description" rows={3} /></Field>
              <Field label="Classement"><Select name="kind">{REVISION_KINDS.map((k) => <option key={k.key} value={k.key}>{k.label} — {k.hint}</option>)}</Select></Field>
              <Field label="Prix personnalisé (facultatif)" hint={`Sinon : ${euros(unitPrice)} au-delà du quota, ou à définir pour un travail important`}><Input name="price" inputMode="decimal" /></Field>
              <Toggle name="accept" defaultChecked label="Accepter directement" hint="Calcule automatiquement quota et supplément" />
              <div className="flex justify-end"><SubmitButton>Enregistrer</SubmitButton></div>
            </ActionForm>
          </Modal>
        }>
          {p.revisions.length === 0 ? <EmptyState title="Aucune demande" description="Les demandes envoyées par le client depuis l'aperçu privé apparaissent ici." /> : (
            <ul className="divide-y divide-line-2">
              {p.revisions.map((r) => {
                const s = revisionStatus(r.status);
                const k = revisionKind(r.kind);
                return (
                  <li key={r.id} className="px-5 py-4">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2"><span className="text-[14px] font-medium">{r.title}</span><Badge tone={s.tone}>{s.label}</Badge>{r.source === "CLIENT" && <Badge tone="info" dot={false}>Client</Badge>}</div>
                        {r.description && <p className="mt-1 whitespace-pre-wrap text-[13px] text-ink-2">{r.description}</p>}
                        <div className="mt-1.5 flex flex-wrap gap-x-3 text-[12px] text-mute">
                          <span>{k.label}</span>{r.pagePath && <span>Page : {r.pagePath}</span>}<span>{fmtDate(r.createdAt, true)}</span>
                          {r.status !== "PENDING" && r.status !== "REFUSED" && (r.billable ? <span className="font-medium text-warn">Facturée {euros(r.price)}{over.has(r.id) ? " (hors quota)" : ""}{r.clientNotified ? " · client informé" : ""}</span> : <span className="text-success">{r.countsAgainstQuota ? "Incluse dans le quota" : "Gratuite, hors quota"}</span>)}
                        </div>
                        {r.refusalReason && <p className="mt-1.5 text-[12.5px] text-danger">Motif du refus : {r.refusalReason}</p>}
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        {r.status === "PENDING" && (
                          <>
                            <Modal title="Accepter la demande" trigger={<Button size="sm" variant="primary"><Check className="h-3.5 w-3.5" />Accepter</Button>}>
                              <ActionForm action={acceptRevision.bind(null, r.id)} className="space-y-4">
                                <Field label="Classement"><Select name="kind" defaultValue={r.kind}>{REVISION_KINDS.map((x) => <option key={x.key} value={x.key}>{x.label} — {x.hint}</option>)}</Select></Field>
                                <Field label="Prix personnalisé (facultatif)" hint={`Quota restant : ${quota.remaining}/${quota.included}. Au-delà : ${euros(unitPrice)}.`}><Input name="price" inputMode="decimal" /></Field>
                                <div className="flex justify-end"><SubmitButton>Accepter</SubmitButton></div>
                              </ActionForm>
                            </Modal>
                            <Modal title="Refuser la demande" trigger={<Button size="sm">Refuser</Button>}>
                              <ActionForm action={refuseRevision.bind(null, r.id)} className="space-y-4">
                                <Field label="Explication pour le client" hint="Visible par le client sur son aperçu"><Textarea name="reason" rows={3} required placeholder="Ex : il s'agit d'une nouvelle page, non comprise dans les modifications gratuites. Nous pouvons vous faire un devis." /></Field>
                                <div className="flex justify-end"><SubmitButton variant="danger">Refuser</SubmitButton></div>
                              </ActionForm>
                            </Modal>
                          </>
                        )}
                        {r.status === "ACCEPTED" && <ActionButton action={setRevisionStatus.bind(null, r.id, "IN_PROGRESS")}>Commencer</ActionButton>}
                        {["ACCEPTED", "IN_PROGRESS"].includes(r.status) && <ActionButton variant="primary" action={setRevisionStatus.bind(null, r.id, "DONE")}><Check className="h-3.5 w-3.5" />Terminée</ActionButton>}
                        {r.billable && !r.clientNotified && r.status !== "REFUSED" && <ActionButton action={markRevisionNotified.bind(null, r.id)}>Client informé</ActionButton>}
                        {r.status !== "PENDING" && r.status !== "REFUSED" && (
                          <Modal size="sm" title="Prix de la modification" trigger={<Button size="sm" variant="ghost">Prix</Button>}>
                            <ActionForm action={setRevisionPrice.bind(null, r.id)} className="space-y-4">
                              <Field label="Montant (0 = offerte)"><Input name="price" inputMode="decimal" defaultValue={centsToInput(r.price)} /></Field>
                              <div className="flex justify-end"><SubmitButton>Enregistrer</SubmitButton></div>
                            </ActionForm>
                          </Modal>
                        )}
                        <ActionButton variant="ghost" size="icon" action={deleteRevision.bind(null, r.id)} confirm="Supprimer cette demande ?" title="Supprimer"><Trash2 className="h-3.5 w-3.5" /></ActionButton>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </Panel>
      </div>
      <div className="space-y-5">
        <Panel title="Quota">
          <QuotaBar used={quota.used} included={quota.included} over={quota.overQuotaIds.length} />
          <p className="mt-3 text-[12.5px] text-mute">Modification supplémentaire : <b className="text-ink">{euros(unitPrice)}</b>. Les suppléments acceptés sont ajoutés automatiquement à la tarification du projet.</p>
        </Panel>
        <Panel title="Règles appliquées" description="Modifiables dans Paramètres">
          <div className="space-y-3 text-[12.5px]">
            <div><div className="font-medium">Compte comme une modification</div><ul className="mt-1 list-disc pl-4 text-ink-2">{rules.included.map((x) => <li key={x}>{x}</li>)}</ul></div>
            <p className="text-ink-2">{rules.grouping}</p>
            <div><div className="font-medium">Supplément ou devis</div><ul className="mt-1 list-disc pl-4 text-ink-2">{rules.excluded.map((x) => <li key={x}>{x}</li>)}</ul></div>
            <div><div className="font-medium">Ne consomme pas le quota</div><ul className="mt-1 list-disc pl-4 text-ink-2">{rules.notCounted.map((x) => <li key={x}>{x}</li>)}</ul></div>
          </div>
        </Panel>
      </div>
    </div>
  );
}

function IntakeTab({ p }: { p: FullProject }) {
  return (
    <div className="grid gap-5 lg:grid-cols-[1fr_340px]">
      <div className="space-y-5">
        {p.intakeForms.length === 0 && <Panel><EmptyState icon={<Link2 className="h-5 w-5" />} title="Aucun formulaire envoyé" description="Créez un lien de collecte : le client remplit ses informations, envoie son logo et ses photos depuis son téléphone. Les réponses sont importées automatiquement dans la fiche projet." /></Panel>}
        {p.intakeForms.map((f) => {
          const questions = f.questions as unknown as IntakeQuestion[];
          const answers = asRecord(f.answers);
          const url = appUrl(`/f/${f.token}`);
          return (
            <Panel key={f.id} title={f.title} description={f.submittedAt ? `Reçu le ${fmtDate(f.submittedAt, true)} — importé dans la fiche` : `Créé le ${fmtDate(f.createdAt)}${f.expiresAt ? ` · expire le ${fmtDate(f.expiresAt)}` : ""}`}
              actions={<><Badge tone={f.status === "IMPORTED" ? "success" : f.status === "SENT" ? "warn" : "info"}>{f.status === "IMPORTED" ? "Reçu" : "En attente"}</Badge>{f.status === "IMPORTED" && <ActionButton action={reopenIntakeForm.bind(null, f.id)}>Rouvrir</ActionButton>}<ActionButton variant="ghost" size="icon" action={deleteIntakeForm.bind(null, f.id)} confirm="Supprimer ce formulaire ?" title="Supprimer"><Trash2 className="h-3.5 w-3.5" /></ActionButton></>}>
              <CopyField value={url} label="Copier le lien" />
              <div className="mt-2 flex gap-3 text-[12.5px]"><a href={`/f/${f.token}`} target="_blank" className="inline-flex items-center gap-1 text-accent hover:underline"><ExternalLink className="h-3 w-3" />Ouvrir</a><a href={`mailto:${p.client.email}?subject=${encodeURIComponent("Votre futur site — informations à compléter")}&body=${encodeURIComponent(`Bonjour,\n\nPour créer votre site, merci de compléter ce formulaire (5 à 10 minutes, depuis votre téléphone si vous le souhaitez) :\n${url}\n\nVous pouvez y joindre votre logo et vos photos.\n\nMerci !`)}`} className="text-accent hover:underline">Envoyer par email</a></div>
              {f.submittedAt && (
                <dl className="mt-4 divide-y divide-line-2 rounded-lg border border-line">
                  {questions.filter((q) => answers[q.id] && (Array.isArray(answers[q.id]) ? (answers[q.id] as unknown[]).length : true)).map((q) => (
                    <div key={q.id} className="grid gap-1 px-3.5 py-2.5 text-[13px] sm:grid-cols-[200px_1fr]"><dt className="text-mute">{q.label}</dt><dd className="whitespace-pre-wrap">{Array.isArray(answers[q.id]) ? (answers[q.id] as string[]).join(", ") : String(answers[q.id])}</dd></div>
                  ))}
                </dl>
              )}
            </Panel>
          );
        })}
      </div>
      <Panel title="Nouveau lien de collecte" description="Questions adaptées automatiquement au secteur.">
        <ActionForm action={createIntakeForm.bind(null, p.id)} className="space-y-4">
          <Field label="Secteur du questionnaire"><Input name="sector" defaultValue={p.sector} list="sectors2" /><datalist id="sectors2">{SECTORS.map((s) => <option key={s.key} value={s.label} />)}</datalist></Field>
          <Field label="Validité (jours, 0 = illimitée)"><Input name="days" type="number" min={0} defaultValue={30} /></Field>
          <SubmitButton className="w-full"><Link2 className="h-3.5 w-3.5" />Créer le lien</SubmitButton>
        </ActionForm>
      </Panel>
    </div>
  );
}

function PresentationTab({ p }: { p: FullProject }) {
  const approved = p.previewLinks.find((l) => l.approvedAt);
  return (
    <div className="grid gap-5 lg:grid-cols-[1fr_340px]">
      <div className="space-y-5">
        {approved && <Notice tone="success" title="Site validé par le client">{approved.approvedBy} — le {fmtDate(approved.approvedAt, true)}</Notice>}
        {!p.site && <Notice tone="warn">Générez le site avant de le présenter.</Notice>}
        <Panel title="Liens d'aperçu privés" description="Le client consulte son site (ordinateur / mobile), envoie ses demandes de correction et valide. Aucun accès à l'outil interne." padded={false}>
          {p.previewLinks.length === 0 ? <p className="px-5 py-6 text-[13px] text-mute">Aucun lien créé.</p> : (
            <ul className="divide-y divide-line-2">
              {p.previewLinks.map((l) => {
                const expired = !!l.expiresAt && l.expiresAt < new Date();
                return (
                  <li key={l.id} className="space-y-2 px-5 py-4">
                    <div className="flex flex-wrap items-center gap-2 text-[12.5px]">
                      <Badge tone={!l.active ? "neutral" : expired ? "warn" : "success"}>{!l.active ? "Désactivé" : expired ? "Expiré" : "Actif"}</Badge>
                      <span className="text-mute">Créé {fmtDate(l.createdAt)}{l.expiresAt ? ` · expire ${fmtDate(l.expiresAt)}` : ""}{l.lastViewedAt ? ` · vu ${relTime(l.lastViewedAt)}` : " · jamais consulté"}</span>
                      {l.active && <ActionButton className="ml-auto" action={revokePreviewLink.bind(null, l.id)} confirm="Désactiver ce lien ? Le client ne pourra plus y accéder.">Désactiver</ActionButton>}
                    </div>
                    {l.active && <CopyField value={appUrl(`/p/${l.token}`)} />}
                    {l.active && <a href={`/p/${l.token}`} target="_blank" className="inline-flex items-center gap-1 text-[12.5px] text-accent hover:underline"><ExternalLink className="h-3 w-3" />Ouvrir comme le client</a>}
                  </li>
                );
              })}
            </ul>
          )}
        </Panel>
      </div>
      <Panel title="Créer un lien d'aperçu">
        <ActionForm action={createPreviewLink.bind(null, p.id)} className="space-y-4">
          <Field label="Validité (jours, 0 = illimitée)"><Input name="days" type="number" min={0} defaultValue={30} /></Field>
          <SubmitButton className="w-full"><Eye className="h-3.5 w-3.5" />Créer le lien</SubmitButton>
        </ActionForm>
        <p className="mt-3 text-[12px] text-mute">Le projet passe en « En attente de validation ». Les demandes du client arrivent dans l&apos;onglet Modifications.</p>
        <div className="mt-4 border-t border-line-2 pt-3 text-[12px] text-mute">Options vendues : {p.options.map((o) => `${o.name}${billingShort(o.billing)}`).join(", ") || "aucune"}</div>
      </Panel>
    </div>
  );
}
