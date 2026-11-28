"use client";
import { useState } from "react";
import { Monitor, Smartphone, Tablet, MessageSquarePlus, CheckCircle2, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { ActionForm, SubmitButton } from "@/components/ui/action-form";
import { submitClientRevision, approveSite } from "@/app/actions/preview";

type Req = { id: string; title: string; description: string; status: string; refusalReason: string; billable: boolean; price: string; createdAt: string; page: string };
const ST: Record<string, [string, string]> = { PENDING: ["Reçue", "bg-warn-soft text-warn"], ACCEPTED: ["Acceptée", "bg-info-soft text-info"], IN_PROGRESS: ["En cours", "bg-accent-soft text-accent"], DONE: ["Effectuée", "bg-success-soft text-success"], REFUSED: ["Non retenue", "bg-danger-soft text-danger"] };

export function ClientPreview({ token, agency, company, pages, approved, quota, requests }: {
  token: string; agency: { name: string; phone: string; email: string }; company: string; pages: { slug: string; title: string }[];
  approved: { at: string; by: string } | null; quota: { included: number; used: number; remaining: number; extra: string }; requests: Req[];
}) {
  const [device, setDevice] = useState<"desktop" | "tablet" | "mobile">("desktop");
  const [page, setPage] = useState("");
  const [panel, setPanel] = useState(false);
  const w = { desktop: "100%", tablet: "820px", mobile: "390px" }[device];
  return (
    <div className="flex h-screen flex-col bg-[#ecebe7]">
      <header className="flex h-14 shrink-0 items-center gap-3 border-b border-line bg-white px-3 sm:px-5">
        <div className="min-w-0"><div className="truncate text-[14px] font-semibold">Aperçu — {company}</div><div className="truncate text-[11.5px] text-mute">Version de travail préparée par {agency.name}</div></div>
        {pages.length > 1 && <select value={page} onChange={(e) => setPage(e.target.value)} className="field ml-2 hidden h-8 w-auto py-0 text-[12.5px] sm:block" aria-label="Page">{pages.map((p) => <option key={p.slug} value={p.slug}>{p.title}</option>)}</select>}
        <div className="ml-auto flex items-center gap-2">
          <div className="hidden rounded-lg bg-canvas p-0.5 md:flex">
            {([["desktop", Monitor, "Ordinateur"], ["tablet", Tablet, "Tablette"], ["mobile", Smartphone, "Mobile"]] as const).map(([k, I, l]) => <button key={k} onClick={() => setDevice(k)} className={cn("rounded-md p-1.5", device === k ? "bg-white shadow-sm" : "text-mute")} aria-label={l} title={l}><I className="h-4 w-4" /></button>)}
          </div>
          <button onClick={() => setPanel(true)} aria-label={approved ? "Site validé" : "Corrections et validation"} className="inline-flex h-9 items-center gap-1.5 rounded-[9px] bg-ink px-3.5 text-[13px] font-medium text-white hover:bg-black">{approved ? <CheckCircle2 className="h-4 w-4" /> : <MessageSquarePlus className="h-4 w-4" />}<span className="hidden sm:inline">{approved ? "Site validé" : "Corrections & validation"}</span></button>
        </div>
      </header>
      <div className="flex min-h-0 flex-1 justify-center p-2 sm:p-4">
        <iframe key={page} src={`/api/public/preview/${token}?page=${encodeURIComponent(page)}`} title="Aperçu du site" className="h-full rounded-lg border border-line bg-white shadow-sm transition-[width] duration-300" style={{ width: w, maxWidth: "100%" }} />
      </div>
      {panel && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/25" onMouseDown={() => setPanel(false)}>
          <aside className="h-full w-full max-w-md overflow-y-auto bg-white shadow-pop" onMouseDown={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between border-b border-line px-5 py-4"><h2 className="text-[15px] font-semibold">Vos retours</h2><button onClick={() => setPanel(false)} aria-label="Fermer"><X className="h-4 w-4" /></button></div>
            <div className="space-y-6 p-5">
              {approved ? (
                <div className="rounded-xl bg-success-soft p-4 text-[13.5px] text-[#11603b]"><b>Site validé</b> par {approved.by} le {new Date(approved.at).toLocaleDateString("fr-FR")}. Nous préparons la mise en ligne.</div>
              ) : (
                <>
                  <div className="rounded-xl bg-canvas p-4 text-[13px]">
                    <div className="font-medium">Modifications incluses : {quota.remaining} restante(s) sur {quota.included}</div>
                    <p className="mt-1 text-ink-2">Une modification = un changement simple (texte, photo, couleur, information). Plusieurs petits changements envoyés ensemble comptent pour une seule demande. Au-delà, chaque modification est facturée {quota.extra}. Nouvelles pages ou fonctionnalités : sur devis. Les erreurs de notre part sont corrigées gratuitement.</p>
                  </div>
                  <section>
                    <h3 className="mb-3 text-[14px] font-semibold">Demander une correction</h3>
                    <ActionForm action={submitClientRevision.bind(null, token)} resetOnSuccess className="space-y-3">
                      <input name="title" required placeholder="Ex : remplacer la photo d'accueil" className="field" />
                      <textarea name="description" rows={4} placeholder="Détaillez (vous pouvez regrouper plusieurs petits changements)" className="field" />
                      {pages.length > 1 && <select name="page" className="field" defaultValue=""><option value="">Page concernée (facultatif)</option>{pages.map((p) => <option key={p.slug} value={p.title}>{p.title}</option>)}</select>}
                      <SubmitButton className="w-full">Envoyer la demande</SubmitButton>
                    </ActionForm>
                  </section>
                </>
              )}
              {requests.length > 0 && (
                <section>
                  <h3 className="mb-3 text-[14px] font-semibold">Vos demandes</h3>
                  <ul className="space-y-2">
                    {requests.map((r) => { const [l, c] = ST[r.status] ?? ST.PENDING; return (
                      <li key={r.id} className="rounded-lg border border-line p-3 text-[13px]">
                        <div className="flex items-start justify-between gap-2"><span className="font-medium">{r.title}</span><span className={cn("shrink-0 rounded-full px-2 py-0.5 text-[11px] font-medium", c)}>{l}</span></div>
                        {r.description && <p className="mt-1 whitespace-pre-wrap text-ink-2">{r.description}</p>}
                        {r.refusalReason && <p className="mt-1.5 text-danger">{r.refusalReason}</p>}
                        {r.billable && r.price && <p className="mt-1.5 text-warn">Cette demande dépasse les modifications incluses : supplément de {r.price}.</p>}
                      </li>
                    ); })}
                  </ul>
                </section>
              )}
              {!approved && (
                <section className="border-t border-line pt-5">
                  <h3 className="mb-1 text-[14px] font-semibold">Tout vous convient ?</h3>
                  <p className="mb-3 text-[13px] text-ink-2">Validez le site pour lancer sa mise en ligne.</p>
                  <ActionForm action={approveSite.bind(null, token)} confirm={{ title: "Valider définitivement le site ?", body: "Les demandes ultérieures seront traitées comme de nouvelles modifications." }} className="space-y-3">
                    <input name="name" required placeholder="Votre nom" className="field" />
                    <label className="flex items-start gap-2 text-[13px]"><input type="checkbox" name="agree" required className="mt-0.5" />Je valide le contenu et le design de mon site.</label>
                    <SubmitButton variant="accent" className="w-full">Valider mon site</SubmitButton>
                  </ActionForm>
                </section>
              )}
              <p className="text-[12px] text-mute">Une question ? {agency.phone && <a className="underline" href={`tel:${agency.phone}`}>{agency.phone}</a>} {agency.email && <a className="underline" href={`mailto:${agency.email}`}>{agency.email}</a>}</p>
            </div>
          </aside>
        </div>
      )}
    </div>
  );
}
