"use client";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState, useTransition } from "react";
import {
  ArrowLeft, Monitor, Tablet, Smartphone, Undo2, Redo2, History, Sparkles, Loader2, Plus, Copy, Trash2, Eye, EyeOff, ArrowUp, ArrowDown,
  Layers, FileText, Palette, Info, ImageIcon, Save, ExternalLink, X, Check, Upload, Wand2, LayoutTemplate, CornerDownLeft, ClipboardCheck, MessageSquare, Search, Download,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { renderPage } from "@/lib/site/render";
import { defaultSection, newId, SECTION_LABELS, SECTION_TYPES, SECTION_VARIANTS, STYLES, type Section, type SiteDoc, type Page } from "@/lib/site/schema";
import { FONT_CHOICES } from "@/lib/site/presets";
import { fixAnchors } from "@/lib/site/patch";
import { enforceReadableColors } from "@/lib/site/colors";
import { auditSite, type AuditIssue } from "@/lib/site/audit";
import { slugify } from "@/lib/utils";
import { useConfirm, useToast } from "@/components/ui/feedback";
import { PropsEditor } from "./props-editor";
import { aiEditSite, saveSiteDoc, listVersions, restoreVersion, saveAsTemplate, generateImages, aiReviewSite, aiApplyOps } from "@/app/actions/site";

type ReviewIssue = { title: string; detail: string; severity: "haute" | "moyenne" | "basse" };

/** Réduit une photo (max 1920 px, JPEG ~0.82) côté navigateur avant l'envoi. Garde l'original si la compression échoue ou n'aide pas. */
async function compressImage(file: File): Promise<File> {
  if (!/^image\/(jpeg|png|webp)$/.test(file.type)) return file;
  try {
    const bmp = await createImageBitmap(file);
    const MAXDIM = 1920;
    let w = bmp.width, h = bmp.height;
    if (Math.max(w, h) > MAXDIM) { const r = MAXDIM / Math.max(w, h); w = Math.round(w * r); h = Math.round(h * r); }
    const canvas = document.createElement("canvas");
    canvas.width = w; canvas.height = h;
    const ctx = canvas.getContext("2d");
    if (!ctx) return file;
    ctx.drawImage(bmp, 0, 0, w, h);
    bmp.close?.();
    const blob = await new Promise<Blob | null>((res) => canvas.toBlob(res, "image/jpeg", 0.82));
    if (!blob || blob.size >= file.size) return file;
    return new File([blob], file.name.replace(/\.\w+$/, "") + ".jpg", { type: "image/jpeg" });
  } catch {
    return file;
  }
}
import { aiEditTemplate, saveTemplateDoc } from "@/app/actions/templates";
import { uploadAssets, deleteAsset, trimLogoFile } from "@/app/actions/projects";
import { stockSearch, importStockPhoto } from "@/app/actions/stock";
import type { StockPhoto } from "@/lib/images/pexels";

type Asset = { id: string; url: string; alt: string; kind: string };
type Device = "desktop" | "tablet" | "mobile";
type Panel = "sections" | "pages" | "theme" | "infos" | "images";

const SUGGESTIONS = [
  "Rends le site plus premium", "Plus de couleur (palette du logo)", "Ajoute une page", "Ajoute une galerie de réalisations",
  "Ajoute une FAQ", "Ajoute un bouton de réservation", "Rends ce texte plus percutant", "Améliore le SEO de cette page",
];

export function SiteEditor({ kind, id, title, initialDoc, assets: initialAssets, aiConfigured, imagesConfigured, backHref }: {
  kind: "site" | "template"; id: string; title: string; initialDoc: SiteDoc; assets: Asset[]; aiConfigured: boolean; imagesConfigured: boolean; backHref: string;
}) {
  const toast = useToast();
  const confirm = useConfirm();
  const [doc, setDocState] = useState<SiteDoc>(initialDoc);
  const past = useRef<SiteDoc[]>([]);
  const future = useRef<SiteDoc[]>([]);
  const [, force] = useState(0);
  const [pageId, setPageId] = useState(initialDoc.pages.find((p) => p.slug === "")?.id ?? initialDoc.pages[0].id);
  const [selected, setSelected] = useState<string | null>(null);
  const [device, setDevice] = useState<Device>("desktop");
  const [panel, setPanel] = useState<Panel>("sections");
  const [status, setStatus] = useState<"saved" | "dirty" | "saving" | "error">("saved");
  const [assets, setAssets] = useState(initialAssets);
  const [picker, setPicker] = useState<null | ((url: string) => void)>(null);
  const [showVersions, setShowVersions] = useState(false);
  const [mobilePanel, setMobilePanel] = useState<null | "left" | "right">(null);
  const iframe = useRef<HTMLIFrameElement>(null);
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const hasPendingRef = useRef(false);
  const docRef = useRef(doc);
  docRef.current = doc;

  const page = doc.pages.find((p) => p.id === pageId) ?? doc.pages[0];
  const section = page.sections.find((s) => s.id === selected) ?? null;

  /* ---------- sauvegarde ---------- */
  const persist = useCallback(async (label?: string) => {
    setStatus("saving");
    const json = JSON.stringify(docRef.current);
    const r = kind === "site" ? await saveSiteDoc(id, json, label) : await saveTemplateDoc(id, json, label);
    if (r.ok) { hasPendingRef.current = false; setStatus("saved"); if (label) toast.success(r.message || "Version enregistrée"); }
    else { setStatus("error"); toast.error(r.message); }
  }, [id, kind, toast]);

  // Sauvegarde immédiate (sans attendre le délai), déclenchée quand on quitte l'éditeur.
  const flushSave = useCallback(() => {
    if (!hasPendingRef.current) return;
    hasPendingRef.current = false;
    if (saveTimer.current) { clearTimeout(saveTimer.current); saveTimer.current = null; }
    const json = JSON.stringify(docRef.current);
    if (kind === "site") void saveSiteDoc(id, json); else void saveTemplateDoc(id, json);
  }, [id, kind]);

  const scheduleSave = useCallback(() => {
    hasPendingRef.current = true;
    setStatus("dirty");
    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(() => persist(), 1000);
  }, [persist]);

  const commit = useCallback((next: SiteDoc, opts: { save?: boolean } = {}) => {
    past.current = [...past.current.slice(-99), docRef.current];
    future.current = [];
    setDocState(next);
    docRef.current = next;
    if (opts.save !== false) scheduleSave(); else setStatus("saved");
    force((x) => x + 1);
  }, [scheduleSave]);

  const undo = useCallback(() => {
    const prev = past.current.pop();
    if (!prev) return;
    future.current.push(docRef.current);
    setDocState(prev); docRef.current = prev; scheduleSave(); force((x) => x + 1);
  }, [scheduleSave]);
  const redo = useCallback(() => {
    const nxt = future.current.pop();
    if (!nxt) return;
    past.current.push(docRef.current);
    setDocState(nxt); docRef.current = nxt; scheduleSave(); force((x) => x + 1);
  }, [scheduleSave]);

  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      const mod = e.metaKey || e.ctrlKey;
      const typing = /INPUT|TEXTAREA|SELECT/.test((e.target as HTMLElement).tagName);
      if (mod && e.key.toLowerCase() === "s") { e.preventDefault(); persist(); }
      else if (mod && e.key.toLowerCase() === "z" && !typing) { e.preventDefault(); if (e.shiftKey) redo(); else undo(); }
    };
    const beforeUnload = (e: BeforeUnloadEvent) => { if (hasPendingRef.current) e.preventDefault(); };
    window.addEventListener("keydown", k);
    window.addEventListener("beforeunload", beforeUnload);
    return () => { window.removeEventListener("keydown", k); window.removeEventListener("beforeunload", beforeUnload); };
  }, [undo, redo, persist, status]);

  // Enregistre immédiatement dès qu'on quitte l'éditeur : onglet masqué, fermeture, ou navigation interne (Retour, changement de page).
  useEffect(() => {
    const onHide = () => { if (document.visibilityState === "hidden") flushSave(); };
    document.addEventListener("visibilitychange", onHide);
    window.addEventListener("pagehide", flushSave);
    return () => {
      document.removeEventListener("visibilitychange", onHide);
      window.removeEventListener("pagehide", flushSave);
      flushSave(); // navigation interne (démontage du composant)
    };
  }, [flushSave]);

  /* ---------- helpers de mutation ---------- */
  const updatePage = (pid: string, fn: (p: Page) => Page) => commit({ ...doc, pages: doc.pages.map((p) => (p.id === pid ? fn(p) : p)) });
  const updateSection = (sid: string, fn: (s: Section) => Section) => updatePage(page.id, (p) => ({ ...p, sections: p.sections.map((s) => (s.id === sid ? fn(s) : s)) }));
  const moveSection = (sid: string, d: number) => updatePage(page.id, (p) => { const a = [...p.sections]; const i = a.findIndex((s) => s.id === sid); const j = i + d; if (i < 0 || j < 0 || j >= a.length) return p; [a[i], a[j]] = [a[j], a[i]]; return { ...p, sections: a }; });

  /* ---------- aperçu ---------- */
  const html = useMemo(() => renderPage(doc, page.id, { mode: "editor", pageHref: (slug) => `#page-${slug || "accueil"}` }), [doc, page.id]);
  useEffect(() => {
    const onMsg = (e: MessageEvent) => {
      if (e.source !== iframe.current?.contentWindow) return;
      const m = e.data as { type?: string; sectionId?: string; field?: string | null; slug?: string };
      if (m.type === "select" && m.sectionId) {
        setSelected(m.sectionId);
        setPanel("sections");
        if (window.innerWidth < 1280) setMobilePanel("right");
        if (m.field) setTimeout(() => { const el = document.getElementById(`f-${m.field}`); el?.scrollIntoView({ behavior: "smooth", block: "center" }); (el as HTMLInputElement | null)?.focus?.(); }, 60);
      }
      if (m.type === "page" && typeof m.slug === "string") { const p = docRef.current.pages.find((x) => x.slug === m.slug); if (p) { setPageId(p.id); setSelected(null); } }
    };
    window.addEventListener("message", onMsg);
    return () => window.removeEventListener("message", onMsg);
  }, []);
  // Conserver le défilement de l'aperçu lors des mises à jour
  const scrollY = useRef(0);
  const onIframeLoad = () => {
    const w = iframe.current?.contentWindow;
    if (!w) return;
    w.scrollTo(0, scrollY.current);
    w.addEventListener("scroll", () => { scrollY.current = w.scrollY; });
    if (selected) w.postMessage({ type: "select", sectionId: selected }, "*");
  };
  useEffect(() => { scrollY.current = 0; }, [page.id]);
  const selectSection = (sid: string) => { setSelected(sid); iframe.current?.contentWindow?.postMessage({ type: "select", sectionId: sid, scroll: true }, "*"); };

  /* ---------- IA ---------- */
  const [prompt, setPrompt] = useState("");
  const [clientMode, setClientMode] = useState(false);
  const [aiPending, startAi] = useTransition();
  const [aiResult, setAiResult] = useState<{ summary: string; errors: string[] } | null>(null);
  const runAi = (instruction: string, asClient = clientMode) => {
    if (!instruction.trim()) return;
    if (!aiConfigured) { toast.error("IA non configurée : ajoutez ANTHROPIC_API_KEY (Paramètres → Intégrations)."); return; }
    startAi(async () => {
      if (saveTimer.current) { clearTimeout(saveTimer.current); }
      const json = JSON.stringify(docRef.current);
      const r = kind === "site" ? await aiEditSite(id, json, instruction, page.id, selected, asClient) : await aiEditTemplate(id, json, instruction, page.id, selected);
      if (!r.ok) { toast.error(r.message); return; }
      const d = r.data as { doc: SiteDoc; summary: string; errors: string[] };
      commit(d.doc, { save: false });
      if (!d.doc.pages.some((p) => p.id === pageId)) setPageId(d.doc.pages[0].id);
      setAiResult({ summary: d.summary, errors: d.errors });
      setPrompt("");
    });
  };

  /* ---------- relecture / auto-correction ---------- */
  const [review, setReview] = useState<{ summary: string; issues: ReviewIssue[]; ops: string; willApply: number } | null>(null);
  const [reviewPending, startReview] = useTransition();
  const runReview = () => {
    if (!aiConfigured) { toast.error("IA non configurée : ajoutez ANTHROPIC_API_KEY (Paramètres → Intégrations)."); return; }
    if (kind !== "site") { toast.error("La relecture est disponible sur un site de projet."); return; }
    setAiResult(null);
    startReview(async () => {
      const r = await aiReviewSite(id, JSON.stringify(docRef.current));
      if (!r.ok) { toast.error(r.message); return; }
      const d = r.data as { summary: string; issues: ReviewIssue[]; ops: string; willApply: number };
      setReview(d);
      if (d.issues.length === 0 && d.willApply === 0) toast.success("Aucune erreur détectée 🎉");
    });
  };
  const applyReview = () => {
    if (!review) return;
    startReview(async () => {
      const r = await aiApplyOps(id, JSON.stringify(docRef.current), review.ops, "Corrections automatiques (IA)");
      if (!r.ok) { toast.error(r.message); return; }
      const d = r.data as { doc: SiteDoc; applied: number; errors: string[] };
      commit(d.doc, { save: false });
      if (!d.doc.pages.some((p) => p.id === pageId)) setPageId(d.doc.pages[0].id);
      setReview(null);
      setAiResult({ summary: `Corrections appliquées (${d.applied}).`, errors: d.errors });
      toast.success(r.message ?? "Corrigé");
    });
  };

  /* ---------- vérification avant publication (instantané, sans IA) ---------- */
  const [audit, setAudit] = useState<AuditIssue[] | null>(null);
  const runAudit = () => {
    setReview(null); setAiResult(null);
    const found = auditSite(docRef.current);
    setAudit(found);
    if (found.length === 0) toast.success("Site prêt à publier — aucun problème 🎉");
  };
  const goToIssue = (it: AuditIssue) => {
    if (it.pageId && it.pageId !== pageId) { setPageId(it.pageId); setSelected(it.sectionId ?? null); }
    else if (it.sectionId) selectSection(it.sectionId);
  };

  /* ---------- lisibilité (instantané, sans IA) ---------- */
  const fixReadability = () => {
    const d = docRef.current;
    const colors = enforceReadableColors(d.theme.colors);
    const changed = (Object.keys(colors) as (keyof typeof colors)[]).some((k) => colors[k] !== d.theme.colors[k]);
    if (!changed) { toast.success("Les couleurs sont déjà lisibles 👍"); return; }
    setReview(null);
    commit({ ...d, theme: { ...d.theme, colors } });
    setAiResult({ summary: "Lisibilité corrigée : contrastes du texte, des boutons et du pied de page ajustés (contenu inchangé).", errors: [] });
  };

  /* ---------- images ---------- */
  const pickImage = (apply: (url: string) => void) => setPicker(() => apply);

  const saveLabel = { saved: "Enregistré", dirty: "Modifications…", saving: "Enregistrement…", error: "Erreur d'enregistrement" }[status];
  const width = { desktop: "100%", tablet: "820px", mobile: "390px" }[device];

  return (
    <div className="fixed inset-0 z-40 flex flex-col bg-[#ecebe7]">
      {/* Barre supérieure */}
      <header className="flex h-12 shrink-0 items-center gap-2 border-b border-line bg-white px-2 sm:px-3">
        <Link href={backHref} className="rounded-md p-1.5 text-mute hover:bg-hover hover:text-ink" aria-label="Retour"><ArrowLeft className="h-4 w-4" /></Link>
        <div className="min-w-0 max-w-[220px]"><div className="truncate text-[13px] font-semibold">{title}</div><div className={cn("text-[11px]", status === "error" ? "text-danger" : "text-mute")}>{saveLabel}</div></div>
        <div className="mx-2 hidden h-5 w-px bg-line md:block" />
        <select value={page.id} onChange={(e) => { setPageId(e.target.value); setSelected(null); }} className="field h-8 w-40 py-0 text-[12.5px]" aria-label="Page">{doc.pages.map((p) => <option key={p.id} value={p.id}>{p.title}{p.slug ? ` (/${p.slug})` : ""}</option>)}</select>
        <div className="ml-auto flex items-center gap-1">
          <button onClick={() => setMobilePanel(mobilePanel === "left" ? null : "left")} className="rounded-md p-1.5 text-ink-2 hover:bg-hover lg:hidden" aria-label="Panneau de structure"><Layers className="h-4 w-4" /></button>
          <button onClick={() => setMobilePanel(mobilePanel === "right" ? null : "right")} className="rounded-md p-1.5 text-ink-2 hover:bg-hover xl:hidden" aria-label="Inspecteur"><Palette className="h-4 w-4" /></button>
          <div className="hidden rounded-lg bg-canvas p-0.5 sm:flex">
            {([["desktop", Monitor, "Ordinateur"], ["tablet", Tablet, "Tablette"], ["mobile", Smartphone, "Mobile"]] as const).map(([k, I, l]) => (
              <button key={k} onClick={() => setDevice(k)} className={cn("rounded-md p-1.5", device === k ? "bg-white shadow-sm" : "text-mute hover:text-ink")} title={l} aria-label={l}><I className="h-4 w-4" /></button>
            ))}
          </div>
          <button onClick={undo} disabled={!past.current.length} className="rounded-md p-1.5 text-ink-2 hover:bg-hover disabled:opacity-30" title="Annuler (Ctrl+Z)" aria-label="Annuler"><Undo2 className="h-4 w-4" /></button>
          <button onClick={redo} disabled={!future.current.length} className="rounded-md p-1.5 text-ink-2 hover:bg-hover disabled:opacity-30" title="Rétablir (Ctrl+Maj+Z)" aria-label="Rétablir"><Redo2 className="h-4 w-4" /></button>
          {kind === "site" && <button onClick={() => setShowVersions(true)} className="rounded-md p-1.5 text-ink-2 hover:bg-hover" title="Historique des versions" aria-label="Historique"><History className="h-4 w-4" /></button>}
          {kind === "site" && <a href={`/api/render/site/${id}?page=${page.slug}`} target="_blank" className="hidden rounded-md p-1.5 text-ink-2 hover:bg-hover sm:block" title="Aperçu dans un nouvel onglet"><ExternalLink className="h-4 w-4" /></a>}
          {kind === "site" && <SaveTemplateButton projectId={id} name={title} />}
          <button onClick={async () => { const label = window.prompt("Nom de la version :", "Point de sauvegarde"); if (label !== null) await persist(label || "Point de sauvegarde"); }} className="ml-1 inline-flex h-8 items-center gap-1.5 rounded-[8px] bg-ink px-3 text-[12.5px] font-medium text-white hover:bg-black"><Save className="h-3.5 w-3.5" /><span className="hidden sm:inline">Enregistrer une version</span></button>
        </div>
      </header>

      <div className="flex min-h-0 flex-1">
        {/* Panneau gauche */}
        <aside className={cn("flex w-[300px] shrink-0 flex-col border-r border-line bg-white", mobilePanel === "left" ? "max-lg:fixed max-lg:bottom-0 max-lg:left-0 max-lg:top-12 max-lg:z-50 max-lg:shadow-pop" : "max-lg:hidden")}>
          <nav className="flex border-b border-line">
            {([["sections", Layers, "Sections"], ["pages", FileText, "Pages"], ["theme", Palette, "Thème"], ["infos", Info, "Infos"], ["images", ImageIcon, "Images"]] as const).map(([k, I, l]) => (
              <button key={k} onClick={() => setPanel(k)} className={cn("flex flex-1 flex-col items-center gap-0.5 py-2 text-[10.5px]", panel === k ? "text-ink shadow-[inset_0_-2px_0_var(--color-ink)]" : "text-mute hover:text-ink")}><I className="h-4 w-4" />{l}</button>
            ))}
          </nav>
          <div className="scroll-thin min-h-0 flex-1 overflow-y-auto p-3">
            {panel === "sections" && (
              <SectionsPanel page={page} selected={selected} onSelect={selectSection}
                onMove={moveSection}
                onToggle={(sid) => updateSection(sid, (s) => ({ ...s, hidden: !s.hidden }))}
                onDuplicate={(sid) => updatePage(page.id, (p) => { const i = p.sections.findIndex((s) => s.id === sid); const c = { ...structuredClone(p.sections[i]), id: newId(p.sections[i].type.slice(0, 3)) }; const a = [...p.sections]; a.splice(i + 1, 0, c); return { ...p, sections: a }; })}
                onDelete={async (sid) => { if (await confirm({ title: "Supprimer cette section ?", body: "Vous pourrez l'annuler (Ctrl+Z).", danger: true, confirmLabel: "Supprimer" })) { updatePage(page.id, (p) => ({ ...p, sections: p.sections.filter((s) => s.id !== sid) })); setSelected(null); } }}
                onAdd={(type) => { const s = defaultSection(type); const idx = selected ? page.sections.findIndex((x) => x.id === selected) + 1 : page.sections.length; updatePage(page.id, (p) => { const a = [...p.sections]; a.splice(idx, 0, s); return { ...p, sections: a }; }); setTimeout(() => selectSection(s.id), 50); }}
              />
            )}
            {panel === "pages" && <PagesPanel doc={doc} pageId={page.id} onSelect={(pid) => { setPageId(pid); setSelected(null); }} commit={commit} />}
            {panel === "theme" && <ThemePanel doc={doc} commit={commit} />}
            {panel === "infos" && <InfosPanel doc={doc} commit={commit} onPickImage={pickImage} />}
            {panel === "images" && <ImagesPanel kind={kind} projectId={id} assets={assets} setAssets={setAssets} imagesConfigured={imagesConfigured} onUse={section ? (url) => { const imgKey = Object.keys(section.props).find((k) => k === "image"); if (imgKey) { updateSection(section.id, (s) => ({ ...s, props: { ...s.props, image: url } })); toast.success("Image appliquée à la section"); } else toast.info("Sélectionnez une section avec une image, ou utilisez « Choisir » dans l'inspecteur."); } : undefined} />}
          </div>
        </aside>

        {/* Aperçu */}
        <main className="relative flex min-w-0 flex-1 flex-col">
          <div className="flex min-h-0 flex-1 justify-center overflow-hidden p-2 sm:p-4">
            <iframe ref={iframe} title="Aperçu du site" srcDoc={html} onLoad={onIframeLoad} className="h-full rounded-lg border border-line bg-white shadow-[0_8px_40px_-16px_rgb(0_0_0/0.25)] transition-[width] duration-300" style={{ width, maxWidth: "100%" }} />
          </div>
          {/* Barre IA */}
          <div className="shrink-0 border-t border-line bg-white px-3 py-2.5">
            {aiResult && (
              <div className="mb-2 flex items-start gap-2 rounded-lg bg-accent-soft/70 px-3 py-2 text-[12.5px]">
                <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-accent" />
                <div className="min-w-0 flex-1">{aiResult.summary}{aiResult.errors.length > 0 && <div className="mt-0.5 text-warn">{aiResult.errors.length} opération(s) ignorée(s) : {aiResult.errors.slice(0, 2).join(" ; ")}</div>}</div>
                <button onClick={undo} className="shrink-0 text-[12px] font-medium text-accent hover:underline">Annuler</button>
                <button onClick={() => setAiResult(null)} className="shrink-0 text-mute" aria-label="Fermer"><X className="h-3.5 w-3.5" /></button>
              </div>
            )}
            {review && (
              <div className="mb-2 rounded-lg border border-line bg-canvas px-3 py-2.5 text-[12.5px]">
                <div className="mb-1.5 flex items-start gap-2">
                  <ClipboardCheck className="mt-0.5 h-4 w-4 shrink-0 text-accent" />
                  <div className="min-w-0 flex-1 font-medium">{review.summary}</div>
                  <button onClick={() => setReview(null)} className="shrink-0 text-mute" aria-label="Fermer"><X className="h-3.5 w-3.5" /></button>
                </div>
                {review.issues.length > 0 ? (
                  <ul className="scroll-thin mb-2 max-h-44 space-y-1.5 overflow-y-auto">
                    {review.issues.map((it, i) => (
                      <li key={i} className="flex items-start gap-2">
                        <span className={cn("mt-1 h-1.5 w-1.5 shrink-0 rounded-full", it.severity === "haute" ? "bg-danger" : it.severity === "moyenne" ? "bg-warn" : "bg-mute")} />
                        <div className="min-w-0"><span className="font-medium">{it.title}</span>{it.detail && <span className="text-ink-2"> — {it.detail}</span>}</div>
                      </li>
                    ))}
                  </ul>
                ) : <div className="mb-2 text-ink-2">Aucune erreur détectée. 🎉</div>}
                {review.willApply > 0 && (
                  <div className="flex items-center gap-2">
                    <button onClick={applyReview} disabled={reviewPending} className="inline-flex h-8 items-center gap-1.5 rounded-[8px] bg-accent px-3 text-[12.5px] font-medium text-white hover:bg-accent-2 disabled:opacity-50">{reviewPending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Wand2 className="h-3.5 w-3.5" />}Corriger tout ({review.willApply})</button>
                    <button onClick={() => setReview(null)} className="text-[12px] text-mute hover:text-ink">Ignorer</button>
                  </div>
                )}
              </div>
            )}
            {audit && (
              <div className="mb-2 rounded-lg border border-line bg-canvas px-3 py-2.5 text-[12.5px]">
                <div className="mb-1.5 flex items-start gap-2">
                  <ClipboardCheck className="mt-0.5 h-4 w-4 shrink-0 text-accent" />
                  <div className="min-w-0 flex-1 font-medium">{audit.length === 0 ? "Site prêt à publier — aucun problème détecté. 🎉" : `Vérification avant publication : ${audit.length} point(s) à regarder`}</div>
                  <button onClick={() => setAudit(null)} className="shrink-0 text-mute" aria-label="Fermer"><X className="h-3.5 w-3.5" /></button>
                </div>
                {audit.length > 0 && (
                  <ul className="scroll-thin max-h-48 space-y-1.5 overflow-y-auto">
                    {audit.map((it, i) => (
                      <li key={i}>
                        <button type="button" onClick={() => goToIssue(it)} className="flex w-full items-start gap-2 rounded-md px-1 py-0.5 text-left hover:bg-hover" title={it.pageId || it.sectionId ? "Aller à l'élément concerné" : undefined}>
                          <span className={cn("mt-1 h-1.5 w-1.5 shrink-0 rounded-full", it.severity === "haute" ? "bg-danger" : it.severity === "moyenne" ? "bg-warn" : "bg-mute")} />
                          <span className="min-w-0"><span className="font-medium">{it.title}</span><span className="text-ink-2"> — {it.detail}</span></span>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
            <form onSubmit={(e) => { e.preventDefault(); runAi(prompt); }} className="flex items-end gap-2">
              <div className="relative min-w-0 flex-1">
                <Sparkles className={cn("pointer-events-none absolute left-3 top-3 h-4 w-4", aiConfigured ? "text-accent" : "text-faint")} />
                <textarea value={prompt} onChange={(e) => setPrompt(e.target.value)} onKeyDown={(e) => { if ((e.metaKey || e.ctrlKey) && e.key === "Enter") { e.preventDefault(); runAi(prompt); } }} disabled={aiPending} rows={Math.min(8, Math.max(1, prompt.split("\n").length))} placeholder={!aiConfigured ? "IA non configurée — ajoutez ANTHROPIC_API_KEY pour modifier le site en langage naturel" : clientMode ? "Collez ici le message brut du client (WhatsApp…) — l'IA comprend et applique" : section ? `Instruction pour la section « ${SECTION_LABELS[section.type]} » ou pour tout le site…` : "Décrivez la modification (vous pouvez coller un long texte)…"} className="scroll-thin w-full resize-none rounded-[9px] border border-line bg-white py-2.5 pl-9 pr-24 text-[13.5px] leading-snug text-ink transition-colors placeholder:text-faint focus:border-accent focus:outline-none" />
                {section && <button type="button" onClick={() => setSelected(null)} className="absolute right-2 top-2 inline-flex items-center gap-1 rounded-md bg-canvas px-1.5 py-0.5 text-[11px] text-ink-2 hover:bg-hover">{SECTION_LABELS[section.type]}<X className="h-3 w-3" /></button>}
              </div>
              <button type="submit" disabled={aiPending || !prompt.trim()} className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-[9px] bg-accent px-4 text-[13px] font-medium text-white hover:bg-accent-2 disabled:opacity-50">{aiPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <CornerDownLeft className="h-4 w-4" />}<span className="hidden sm:inline">{aiPending ? "L'IA modifie…" : "Appliquer"}</span></button>
            </form>
            <div className="scroll-thin mt-2 flex items-center gap-1.5 overflow-x-auto">
              {kind === "site" && (
                <button type="button" onClick={() => setClientMode((v) => !v)} aria-pressed={clientMode} title="Mode demande client : collez le message brut (WhatsApp) de votre client, l'IA comprend l'intention et applique les changements." className={cn("shrink-0 inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11.5px] font-medium", clientMode ? "border-accent bg-accent text-white" : "border-accent/40 bg-accent-soft/60 text-accent hover:bg-accent-soft")}><MessageSquare className="h-3.5 w-3.5" />Demande client{clientMode ? " ✓" : ""}</button>
              )}
              {kind === "site" && (
                <button type="button" disabled={aiPending || reviewPending} onClick={runReview} title="L'IA relit le site et repère les erreurs (lisibilité, textes vides, incohérences), puis vous propose de tout corriger." className="shrink-0 inline-flex items-center gap-1.5 rounded-full border border-accent/40 bg-accent-soft/60 px-2.5 py-1 text-[11.5px] font-medium text-accent hover:bg-accent-soft disabled:opacity-50">{reviewPending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <ClipboardCheck className="h-3.5 w-3.5" />}Analyser les erreurs</button>
              )}
              <button type="button" disabled={aiPending} onClick={fixReadability} title="Corrige instantanément les contrastes (texte lisible, boutons visibles, pied de page) sans toucher au contenu. Immédiat, sans IA." className="shrink-0 inline-flex items-center gap-1.5 rounded-full border border-line px-2.5 py-1 text-[11.5px] font-medium text-ink-2 hover:text-ink disabled:opacity-50"><Palette className="h-3.5 w-3.5" />Corriger la lisibilité</button>
              {kind === "site" && (
                <button type="button" onClick={runAudit} title="Vérifie le site avant de le montrer au client : images manquantes, sections vides, liens cassés, SEO incomplet. Immédiat, sans IA." className="shrink-0 inline-flex items-center gap-1.5 rounded-full border border-line px-2.5 py-1 text-[11.5px] font-medium text-ink-2 hover:text-ink"><ClipboardCheck className="h-3.5 w-3.5" />Vérifier avant publication</button>
              )}
              {SUGGESTIONS.map((s) => <button key={s} disabled={aiPending} onClick={() => runAi(s, false)} className="shrink-0 rounded-full border border-line px-2.5 py-1 text-[11.5px] text-ink-2 hover:border-[#cfcec9] hover:text-ink disabled:opacity-50">{s}</button>)}
            </div>
          </div>
        </main>

        {/* Inspecteur */}
        <aside className={cn("scroll-thin w-[340px] max-w-[92vw] shrink-0 overflow-y-auto border-l border-line bg-white", mobilePanel === "right" ? "max-xl:fixed max-xl:bottom-0 max-xl:right-0 max-xl:top-12 max-xl:z-50 max-xl:shadow-pop" : "max-xl:hidden")}>
          {section ? (
            <div className="p-4">
              <div className="mb-4 flex items-center justify-between">
                <div><div className="text-[11px] uppercase tracking-wide text-mute">Section</div><div className="text-[14px] font-semibold">{SECTION_LABELS[section.type]}</div></div>
                <button onClick={() => setSelected(null)} className="rounded-md p-1 text-mute hover:bg-hover" aria-label="Fermer"><X className="h-4 w-4" /></button>
              </div>
              <div className="mb-5 grid grid-cols-2 gap-2">
                <label><span className="label">Variante</span><select className="field h-8 text-[12.5px]" value={section.variant ?? ""} onChange={(e) => updateSection(section.id, (s) => ({ ...s, variant: e.target.value }))}>{SECTION_VARIANTS[section.type].map((v) => <option key={v}>{v}</option>)}</select></label>
                <label><span className="label">Fond</span><select className="field h-8 text-[12.5px]" value={section.tone ?? "default"} onChange={(e) => updateSection(section.id, (s) => ({ ...s, tone: e.target.value as Section["tone"] }))}><option value="default">Par défaut</option><option value="surface">Surface</option><option value="primary">Couleur principale</option><option value="dark">Sombre</option></select></label>
              </div>
              <PropsEditor value={section.props} onPickImage={pickImage} onChange={(props) => updateSection(section.id, (s) => ({ ...s, props }))} />
            </div>
          ) : (
            <div className="p-6 text-center text-[13px] text-mute">
              <Wand2 className="mx-auto mb-3 h-5 w-5" />
              Cliquez sur un élément de l&apos;aperçu pour le modifier, ou choisissez une section dans la liste.
              <div className="mt-6 rounded-lg bg-canvas p-3 text-left text-[12px] text-ink-2">
                <b>Raccourcis</b><br />Ctrl/⌘ + S : enregistrer<br />Ctrl/⌘ + Z : annuler<br />Ctrl/⌘ + Maj + Z : rétablir
              </div>
            </div>
          )}
        </aside>
      </div>

      {picker && <ImagePicker assets={assets} onClose={() => setPicker(null)} onPick={(url) => { picker(url); setPicker(null); }} />}
      {showVersions && kind === "site" && <VersionsDrawer projectId={id} onClose={() => setShowVersions(false)} onRestore={(d) => { commit(d, { save: false }); if (!d.pages.some((p) => p.id === pageId)) setPageId(d.pages[0].id); setShowVersions(false); }} />}
    </div>
  );
}

/* =============================== Panneaux =============================== */

function SectionsPanel({ page, selected, onSelect, onMove, onToggle, onDuplicate, onDelete, onAdd }: { page: Page; selected: string | null; onSelect: (id: string) => void; onMove: (id: string, d: number) => void; onToggle: (id: string) => void; onDuplicate: (id: string) => void; onDelete: (id: string) => void; onAdd: (t: Section["type"]) => void }) {
  const [adding, setAdding] = useState(false);
  return (
    <div>
      <div className="mb-2 flex items-center justify-between"><span className="text-[12px] font-medium text-mute">{page.title} · {page.sections.length} sections</span><button onClick={() => setAdding((x) => !x)} className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[12px] font-medium text-accent hover:bg-accent-soft"><Plus className="h-3.5 w-3.5" />Ajouter</button></div>
      {adding && (
        <div className="mb-3 grid grid-cols-2 gap-1 rounded-lg border border-line p-1.5">
          {SECTION_TYPES.map((t) => <button key={t} onClick={() => { onAdd(t); setAdding(false); }} className="rounded-md px-2 py-1.5 text-left text-[12px] hover:bg-hover">{SECTION_LABELS[t]}</button>)}
        </div>
      )}
      <ul className="space-y-1">
        {page.sections.map((s, i) => (
          <li key={s.id} className={cn("group flex items-center gap-1 rounded-lg border px-2 py-1.5", selected === s.id ? "border-ink bg-white" : "border-transparent hover:bg-canvas", s.hidden && "opacity-50")}>
            <button className="min-w-0 flex-1 text-left" onClick={() => onSelect(s.id)}>
              <div className="truncate text-[12.5px] font-medium">{SECTION_LABELS[s.type]}</div>
              <div className="truncate text-[11px] text-mute">{String((s.props as Record<string, unknown>).title ?? s.variant ?? "")}</div>
            </button>
            <div className="flex opacity-0 group-hover:opacity-100">
              <Ic onClick={() => onMove(s.id, -1)} disabled={i === 0} label="Monter"><ArrowUp className="h-3 w-3" /></Ic>
              <Ic onClick={() => onMove(s.id, 1)} disabled={i === page.sections.length - 1} label="Descendre"><ArrowDown className="h-3 w-3" /></Ic>
              <Ic onClick={() => onToggle(s.id)} label={s.hidden ? "Afficher" : "Masquer"}>{s.hidden ? <Eye className="h-3 w-3" /> : <EyeOff className="h-3 w-3" />}</Ic>
              <Ic onClick={() => onDuplicate(s.id)} label="Dupliquer"><Copy className="h-3 w-3" /></Ic>
              <Ic onClick={() => onDelete(s.id)} label="Supprimer"><Trash2 className="h-3 w-3" /></Ic>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
function Ic({ children, onClick, label, disabled }: { children: React.ReactNode; onClick: () => void; label: string; disabled?: boolean }) {
  return <button onClick={onClick} disabled={disabled} title={label} aria-label={label} className="rounded p-1 text-mute hover:bg-hover hover:text-ink disabled:opacity-20">{children}</button>;
}

function PagesPanel({ doc, pageId, onSelect, commit }: { doc: SiteDoc; pageId: string; onSelect: (id: string) => void; commit: (d: SiteDoc) => void }) {
  const page = doc.pages.find((p) => p.id === pageId)!;
  const confirm = useConfirm();
  const set = (fn: (p: Page) => Page) => commit({ ...doc, pages: doc.pages.map((p) => (p.id === pageId ? fn(p) : p)) });
  const move = (d: number) => { const a = [...doc.pages]; const i = a.findIndex((p) => p.id === pageId); const j = i + d; if (j < 0 || j >= a.length) return; [a[i], a[j]] = [a[j], a[i]]; commit({ ...doc, pages: a }); };
  return (
    <div className="space-y-4">
      <ul className="space-y-1">
        {doc.pages.map((p) => (
          <li key={p.id}><button onClick={() => onSelect(p.id)} className={cn("flex w-full items-center justify-between rounded-lg border px-2.5 py-1.5 text-left text-[12.5px]", p.id === pageId ? "border-ink" : "border-transparent hover:bg-canvas")}><span className="truncate font-medium">{p.title}</span><span className="text-[11px] text-mute">/{p.slug}{!p.inNav && " · hors menu"}</span></button></li>
        ))}
      </ul>
      <button onClick={() => { const title = window.prompt("Titre de la nouvelle page :"); if (!title) return; let slug = slugify(title) || "page"; while (doc.pages.some((p) => p.slug === slug)) slug += "-2"; const np: Page = { id: newId("p"), slug, title, inNav: true, seo: { title: `${title} — ${doc.meta.businessName}`, description: "", keywords: [], ogImage: "", noindex: false }, sections: [{ ...defaultSection("hero"), variant: "minimal", props: { ...defaultSection("hero").props, title } }] }; commit({ ...doc, pages: [...doc.pages, np] }); onSelect(np.id); }} className="inline-flex w-full items-center justify-center gap-1 rounded-lg border border-dashed border-line py-2 text-[12.5px] text-ink-2 hover:bg-canvas"><Plus className="h-3.5 w-3.5" />Nouvelle page</button>
      <div className="space-y-3 border-t border-line-2 pt-4">
        <div className="text-[12px] font-semibold">Page « {page.title} »</div>
        <label className="block"><span className="label">Titre (menu)</span><input className="field h-8 text-[13px]" value={page.title} onChange={(e) => set((p) => ({ ...p, title: e.target.value }))} /></label>
        <label className="block"><span className="label">URL</span><input className="field h-8 font-mono text-[12px]" value={page.slug} disabled={page.slug === "" && doc.pages.filter((p) => p.slug === "").length === 1} onChange={(e) => set((p) => ({ ...p, slug: slugify(e.target.value) }))} /></label>
        <label className="flex items-center gap-2 text-[12.5px]"><input type="checkbox" checked={page.inNav} onChange={(e) => set((p) => ({ ...p, inNav: e.target.checked }))} />Afficher dans le menu</label>
        <div className="text-[12px] font-semibold">SEO</div>
        <label className="block"><span className="label">Titre SEO <span className="font-normal text-mute">({page.seo.title.length}/60)</span></span><input className="field h-8 text-[13px]" value={page.seo.title} onChange={(e) => set((p) => ({ ...p, seo: { ...p.seo, title: e.target.value } }))} /></label>
        <label className="block"><span className="label">Meta description <span className="font-normal text-mute">({page.seo.description.length}/155)</span></span><textarea className="field text-[13px]" rows={3} value={page.seo.description} onChange={(e) => set((p) => ({ ...p, seo: { ...p.seo, description: e.target.value } }))} /></label>
        <label className="block"><span className="label">Mots-clés (virgules)</span><input className="field h-8 text-[13px]" value={page.seo.keywords.join(", ")} onChange={(e) => set((p) => ({ ...p, seo: { ...p.seo, keywords: e.target.value.split(",").map((x) => x.trim()).filter(Boolean) } }))} /></label>
        <label className="flex items-center gap-2 text-[12.5px]"><input type="checkbox" checked={page.seo.noindex} onChange={(e) => set((p) => ({ ...p, seo: { ...p.seo, noindex: e.target.checked } }))} />Ne pas indexer (noindex)</label>
        <div className="flex gap-1.5 pt-1">
          <button onClick={() => move(-1)} className="rounded-md border border-line px-2 py-1 text-[12px] hover:bg-hover">Monter</button>
          <button onClick={() => move(1)} className="rounded-md border border-line px-2 py-1 text-[12px] hover:bg-hover">Descendre</button>
          <button disabled={doc.pages.length <= 1} onClick={async () => { if (await confirm({ title: `Supprimer la page « ${page.title} » ?`, danger: true, confirmLabel: "Supprimer" })) { const rest = doc.pages.filter((p) => p.id !== pageId); commit(fixAnchors({ ...doc, pages: rest })); onSelect(rest[0].id); } }} className="ml-auto rounded-md border border-line px-2 py-1 text-[12px] text-danger hover:bg-danger-soft disabled:opacity-30">Supprimer</button>
        </div>
      </div>
    </div>
  );
}

function ThemePanel({ doc, commit }: { doc: SiteDoc; commit: (d: SiteDoc) => void }) {
  const t = doc.theme;
  const set = (patch: Partial<SiteDoc["theme"]>) => commit({ ...doc, theme: { ...t, ...patch } });
  const COLORS: [keyof SiteDoc["theme"]["colors"], string][] = [["primary", "Principale"], ["onPrimary", "Texte sur principale"], ["accent", "Accent"], ["bg", "Fond"], ["surface", "Surface"], ["text", "Texte"], ["muted", "Texte secondaire"], ["border", "Bordures"]];
  return (
    <div className="space-y-4">
      <label className="block"><span className="label">Style</span><select className="field h-8 text-[13px]" value={t.style} onChange={(e) => set({ style: e.target.value as SiteDoc["theme"]["style"] })}>{STYLES.map((s) => <option key={s}>{s}</option>)}</select></label>
      <div>
        <span className="label">Couleurs</span>
        <div className="grid grid-cols-2 gap-2">
          {COLORS.map(([k, l]) => (
            <label key={k} className="flex items-center gap-2 rounded-lg border border-line px-2 py-1.5 text-[12px]">
              <input type="color" value={t.colors[k].length === 7 ? t.colors[k] : "#000000"} onChange={(e) => set({ colors: { ...t.colors, [k]: e.target.value } })} className="h-6 w-6 shrink-0 cursor-pointer rounded border-0 bg-transparent p-0" />
              <span className="min-w-0"><span className="block truncate">{l}</span><span className="font-mono text-[10.5px] text-mute">{t.colors[k]}</span></span>
            </label>
          ))}
        </div>
      </div>
      <label className="block"><span className="label">Police des titres</span><select className="field h-8 text-[13px]" value={t.fonts.heading} onChange={(e) => set({ fonts: { ...t.fonts, heading: e.target.value } })}>{Array.from(new Set([t.fonts.heading, ...FONT_CHOICES])).map((f) => <option key={f}>{f}</option>)}</select></label>
      <label className="block"><span className="label">Police du texte</span><select className="field h-8 text-[13px]" value={t.fonts.body} onChange={(e) => set({ fonts: { ...t.fonts, body: e.target.value } })}>{Array.from(new Set([t.fonts.body, ...FONT_CHOICES])).map((f) => <option key={f}>{f}</option>)}</select></label>
      <div className="grid grid-cols-2 gap-2">
        <label><span className="label">Arrondis</span><select className="field h-8 text-[12.5px]" value={t.radius} onChange={(e) => set({ radius: e.target.value as SiteDoc["theme"]["radius"] })}>{["none", "sm", "md", "lg", "full"].map((x) => <option key={x}>{x}</option>)}</select></label>
        <label><span className="label">Boutons</span><select className="field h-8 text-[12.5px]" value={t.buttonStyle} onChange={(e) => set({ buttonStyle: e.target.value as SiteDoc["theme"]["buttonStyle"] })}>{["solid", "outline", "pill"].map((x) => <option key={x}>{x}</option>)}</select></label>
        <label><span className="label">En-tête</span><select className="field h-8 text-[12.5px]" value={t.headerStyle} onChange={(e) => set({ headerStyle: e.target.value as SiteDoc["theme"]["headerStyle"] })}>{([["solid", "Clair"], ["transparent", "Transparent"], ["centered", "Centré"], ["dark", "Sombre (logo sur fond noir)"]] as const).map(([x, l]) => <option key={x} value={x}>{l}</option>)}</select></label>
        <label><span className="label">Espacement</span><select className="field h-8 text-[12.5px]" value={t.density} onChange={(e) => set({ density: e.target.value as SiteDoc["theme"]["density"] })}>{["compact", "normal", "airy"].map((x) => <option key={x}>{x}</option>)}</select></label>
      </div>
      <label className="flex items-center gap-2 text-[12.5px]"><input type="checkbox" checked={t.animations} onChange={(e) => set({ animations: e.target.checked })} />Animations d&apos;apparition</label>
    </div>
  );
}

function InfosPanel({ doc, commit, onPickImage }: { doc: SiteDoc; commit: (d: SiteDoc) => void; onPickImage: (apply: (url: string) => void) => void }) {
  const [trimming, startTrim] = useTransition();
  const toast = useToast();
  const m = doc.meta;
  const setMeta = (patch: Partial<SiteDoc["meta"]>) => commit({ ...doc, meta: { ...m, ...patch } });
  const F = ({ k, label }: { k: "businessName" | "tagline" | "phone" | "whatsapp" | "email" | "address" | "postalCode" | "city" | "schemaType" | "siteUrl"; label: string }) => (
    <label className="block"><span className="label">{label}</span><input className="field h-8 text-[13px]" defaultValue={m[k]} onBlur={(e) => e.target.value !== m[k] && setMeta({ [k]: e.target.value })} /></label>
  );
  return (
    <div className="space-y-3">
      <p className="text-[11.5px] text-mute">Informations communes à tout le site (en-tête, pied de page, contact, données structurées).</p>
      <F k="businessName" label="Nom de l'entreprise" />
      <F k="tagline" label="Accroche" />
      <div className="grid grid-cols-2 gap-2"><F k="phone" label="Téléphone" /><F k="whatsapp" label="WhatsApp" /></div>
      <F k="email" label="Email" />
      <F k="address" label="Adresse" />
      <div className="grid grid-cols-2 gap-2"><F k="postalCode" label="Code postal" /><F k="city" label="Ville" /></div>
      <label className="block"><span className="label">Horaires (Jour : horaires)</span><textarea className="field text-[13px]" rows={4} defaultValue={m.hours.map((h) => `${h.day} : ${h.hours}`).join("\n")} onBlur={(e) => setMeta({ hours: e.target.value.split("\n").map((l) => l.trim()).filter(Boolean).map((l) => { const i = l.indexOf(":"); return i > 0 ? { day: l.slice(0, i).trim(), hours: l.slice(i + 1).trim() } : { day: l, hours: "" }; }) })} /></label>
      <label className="block"><span className="label">Zone desservie (virgules)</span><input className="field h-8 text-[13px]" defaultValue={m.areaServed.join(", ")} onBlur={(e) => setMeta({ areaServed: e.target.value.split(",").map((x) => x.trim()).filter(Boolean) })} /></label>
      {["instagram", "facebook", "tiktok", "linkedin", "google"].map((k) => <label key={k} className="block"><span className="label capitalize">{k}</span><input className="field h-8 text-[12px]" defaultValue={m.socials[k] ?? ""} onBlur={(e) => setMeta({ socials: { ...m.socials, [k]: e.target.value.trim() } })} placeholder="https://" /></label>)}
      <F k="schemaType" label="Type Schema.org" />
      <F k="siteUrl" label="URL du site (canonique)" />
      <div className="border-t border-line-2 pt-3">
        <span className="label">Logo</span>
        <div className="flex gap-2">{doc.nav.logo && <img src={doc.nav.logo} alt="" className="h-9 w-14 rounded border border-line object-contain" />}<button className="rounded-md border border-line px-2 text-[12px] hover:bg-hover" onClick={() => onPickImage((url) => commit({ ...doc, nav: { ...doc.nav, logo: url } }))}>Choisir</button>{doc.nav.logo && <button className="rounded-md border border-line px-2 text-[12px] hover:bg-hover disabled:opacity-50" disabled={trimming} title="Retire les marges vides autour du logo pour qu'il s'affiche plus grand et plus net" onClick={() => startTrim(async () => { const r = await trimLogoFile(doc.nav.logo); if (r.ok) { const url = (r.data as { url: string } | undefined)?.url; if (url && url !== doc.nav.logo) commit({ ...doc, nav: { ...doc.nav, logo: url } }); toast.success(r.message ?? "Logo recadré"); } else toast.error(r.message); })}>{trimming ? "Recadrage…" : "Recadrer"}</button>}{doc.nav.logo && <button className="text-[12px] text-danger" onClick={() => commit({ ...doc, nav: { ...doc.nav, logo: "" } })}>Retirer</button>}</div>
      </div>
      <label className="block"><span className="label">Texte du logo (si pas d&apos;image)</span><input className="field h-8 text-[13px]" defaultValue={doc.nav.logoText} onBlur={(e) => commit({ ...doc, nav: { ...doc.nav, logoText: e.target.value } })} /></label>
      <div className="grid grid-cols-2 gap-2">
        <label><span className="label">Bouton du menu</span><input className="field h-8 text-[12.5px]" defaultValue={doc.nav.cta?.label ?? ""} onBlur={(e) => commit({ ...doc, nav: { ...doc.nav, cta: e.target.value ? { label: e.target.value, href: doc.nav.cta?.href ?? "#contact" } : null } })} placeholder="Libellé" /></label>
        <label><span className="label">Lien</span><input className="field h-8 text-[12px]" defaultValue={doc.nav.cta?.href ?? ""} onBlur={(e) => doc.nav.cta && commit({ ...doc, nav: { ...doc.nav, cta: { ...doc.nav.cta, href: e.target.value } } })} placeholder="page:contact" /></label>
      </div>
      <label className="block"><span className="label">Texte du pied de page</span><textarea className="field text-[13px]" rows={2} defaultValue={doc.footer.text} onBlur={(e) => commit({ ...doc, footer: { ...doc.footer, text: e.target.value } })} /></label>
      <div className="grid grid-cols-2 gap-2">
        <label><span className="label">Bouton du pied de page</span><input className="field h-8 text-[12.5px]" defaultValue={doc.footer.cta?.label ?? ""} onBlur={(e) => commit({ ...doc, footer: { ...doc.footer, cta: e.target.value ? { label: e.target.value, href: doc.footer.cta?.href ?? "page:faq" } : null } })} placeholder="Ex. Voir la FAQ" /></label>
        <label><span className="label">Lien</span><input className="field h-8 text-[12px]" defaultValue={doc.footer.cta?.href ?? ""} onBlur={(e) => doc.footer.cta && commit({ ...doc, footer: { ...doc.footer, cta: { ...doc.footer.cta, href: e.target.value } } })} placeholder="page:faq" /></label>
      </div>
      <p className="text-[11px] text-mute">Si un bouton est défini, il remplace le texte du pied de page. Lien vers une page : <code>page:faq</code>.</p>
      <label className="flex items-center gap-2 text-[12.5px]"><input type="checkbox" checked={doc.floating.call} onChange={(e) => commit({ ...doc, floating: { ...doc.floating, call: e.target.checked } })} />Bouton d&apos;appel flottant (mobile)</label>
      <label className="flex items-center gap-2 text-[12.5px]"><input type="checkbox" checked={doc.floating.whatsapp} onChange={(e) => commit({ ...doc, floating: { ...doc.floating, whatsapp: e.target.checked } })} />Bouton WhatsApp flottant</label>
    </div>
  );
}

function ImagesPanel({ kind, projectId, assets, setAssets, imagesConfigured, onUse }: { kind: "site" | "template"; projectId: string; assets: Asset[]; setAssets: (a: Asset[]) => void; imagesConfigured: boolean; onUse?: (url: string) => void }) {
  const toast = useToast();
  const [subject, setSubject] = useState("");
  const [imgKind, setImgKind] = useState<"hero" | "service" | "product" | "banner" | "ambiance">("hero");
  const [pending, start] = useTransition();
  const fileRef = useRef<HTMLInputElement>(null);
  // Banque de photos pro (Pexels)
  const [stockQ, setStockQ] = useState("");
  const [stockRes, setStockRes] = useState<StockPhoto[] | null>(null);
  const [stockOff, setStockOff] = useState(false);
  const [stockPending, startStock] = useTransition();
  const [importingId, setImportingId] = useState<number | null>(null);
  const doStockSearch = () => {
    if (!stockQ.trim()) return;
    startStock(async () => {
      const r = await stockSearch(stockQ);
      if (!r.ok) { toast.error(r.message); return; }
      const d = r.data as { configured: boolean; photos: StockPhoto[] };
      if (!d.configured) { setStockOff(true); return; }
      setStockRes(d.photos);
      if (d.photos.length === 0) toast.info("Aucune photo trouvée — essayez d'autres mots.");
    });
  };
  const doImport = (ph: StockPhoto) => {
    setImportingId(ph.id);
    startStock(async () => {
      const r = await importStockPhoto(projectId, ph.download, ph.alt);
      setImportingId(null);
      if (!r.ok) { toast.error(r.message); return; }
      setAssets([(r.data as { asset: Asset }).asset, ...assets]);
      toast.success("Photo ajoutée à vos images 👍");
    });
  };
  if (kind === "template") return <p className="text-[12.5px] text-mute">Les templates n&apos;ont pas de bibliothèque d&apos;images : les photos sont ajoutées par projet. Vous pouvez saisir une URL d&apos;image dans l&apos;inspecteur.</p>;
  return (
    <div className="space-y-4">
      <div className="rounded-lg border border-line p-3">
        <div className="mb-2 flex items-center gap-1.5 text-[12.5px] font-semibold"><Sparkles className="h-3.5 w-3.5 text-accent" />Générer une image IA</div>
        {!imagesConfigured ? <p className="text-[12px] text-mute">Non configuré : ajoutez <code>OPENAI_API_KEY</code> (fournisseur d&apos;images). Aucune image n&apos;est simulée.</p> : (
          <div className="space-y-2">
            <textarea className="field text-[12.5px]" rows={2} value={subject} onChange={(e) => setSubject(e.target.value)} placeholder="Ex : barbier réalisant un dégradé, salon sombre et chaleureux" />
            <select className="field h-8 text-[12.5px]" value={imgKind} onChange={(e) => setImgKind(e.target.value as typeof imgKind)}><option value="hero">Bannière principale</option><option value="service">Service</option><option value="product">Produit</option><option value="banner">Bandeau</option><option value="ambiance">Ambiance</option></select>
            <button disabled={pending || !subject.trim()} onClick={() => start(async () => { const r = await generateImages(projectId, subject, imgKind, imgKind === "product" ? "1024x1024" : "1536x1024", 2); if (r.ok) { setAssets([...(r.data as { assets: Asset[] }).assets.map((a) => ({ ...a, kind: "GENERATED" })), ...assets]); toast.success(r.message ?? "Images générées"); } else toast.error(r.message); })} className="inline-flex h-8 w-full items-center justify-center gap-1.5 rounded-[8px] bg-ink text-[12.5px] font-medium text-white disabled:opacity-50">{pending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}{pending ? "Génération…" : "Générer 2 variantes"}</button>
          </div>
        )}
      </div>
      <div className="rounded-lg border border-line p-3">
        <div className="mb-2 flex items-center gap-1.5 text-[12.5px] font-semibold"><Search className="h-3.5 w-3.5 text-accent" />Photos pro gratuites</div>
        {stockOff ? (
          <p className="text-[12px] text-mute">Non configuré : ajoutez <code>PEXELS_API_KEY</code> (clé gratuite sur pexels.com/api) pour chercher des photos libres de droits.</p>
        ) : (
          <>
            <form onSubmit={(e) => { e.preventDefault(); doStockSearch(); }} className="flex gap-2">
              <input value={stockQ} onChange={(e) => setStockQ(e.target.value)} placeholder="Ex : chambre enfant, salle de bain…" className="field h-8 min-w-0 flex-1 text-[12.5px]" />
              <button type="submit" disabled={stockPending || !stockQ.trim()} className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-[8px] bg-ink px-3 text-[12.5px] font-medium text-white disabled:opacity-50">{stockPending && importingId === null ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Search className="h-3.5 w-3.5" />}Chercher</button>
            </form>
            {stockRes && stockRes.length > 0 && (
              <>
                <div className="scroll-thin mt-2 grid max-h-64 grid-cols-3 gap-1.5 overflow-y-auto">
                  {stockRes.map((ph) => (
                    <button key={ph.id} type="button" disabled={stockPending} onClick={() => doImport(ph)} title={`Ajouter cette photo (© ${ph.credit})`} className="group relative aspect-[4/3] overflow-hidden rounded-md border border-line disabled:opacity-60">
                      <img src={ph.thumb} alt={ph.alt} className="h-full w-full object-cover" loading="lazy" />
                      <span className="absolute inset-0 flex items-center justify-center bg-black/0 transition-colors group-hover:bg-black/35">{importingId === ph.id ? <Loader2 className="h-4 w-4 animate-spin text-white" /> : <Download className="h-4 w-4 text-white opacity-0 group-hover:opacity-100" />}</span>
                    </button>
                  ))}
                </div>
                <p className="mt-1 text-[10.5px] text-mute">Cliquez une photo pour l&apos;ajouter à vos images. Photos Pexels, libres de droits.</p>
              </>
            )}
          </>
        )}
      </div>
      <div>
        <input ref={fileRef} type="file" accept="image/*" multiple hidden onChange={(e) => {
          const files = Array.from(e.target.files ?? []);
          if (e.target) e.target.value = "";
          if (!files.length) return;
          start(async () => {
            // Compression : on réduit les photos (souvent très lourdes sur mobile) avant l'envoi.
            if (files.length > 1) toast.info(`Préparation de ${files.length} photo(s)…`);
            const prepared = await Promise.all(files.map(compressImage));
            // Envoi par petits paquets (sous la limite de 15 Mo) pour ne pas planter avec beaucoup de photos.
            const MAX = 11 * 1024 * 1024;
            const batches: File[][] = [];
            let cur: File[] = [], size = 0;
            for (const file of prepared) {
              if (cur.length && size + file.size > MAX) { batches.push(cur); cur = []; size = 0; }
              cur.push(file); size += file.size;
            }
            if (cur.length) batches.push(cur);
            let added: Asset[] = [], done = 0, failed = 0;
            for (const batch of batches) {
              const f = new FormData(); f.set("kind", "PHOTO"); batch.forEach((x) => f.append("files", x));
              try {
                const r = await uploadAssets(projectId, f);
                if (r.ok && r.data) { added = [...added, ...(r.data as { assets: Asset[] }).assets]; done += batch.length; }
                else { failed += batch.length; toast.error(r.message ?? "Un envoi a échoué"); }
              } catch { failed += batch.length; }
            }
            if (added.length) setAssets([...added, ...assets]);
            if (done) toast.success(`${done} photo(s) ajoutée(s)${failed ? ` — ${failed} échouée(s) (trop lourde(s))` : ""}`);
            else if (failed) toast.error("Envoi impossible — essayez moins de photos à la fois ou des images plus légères.");
          });
        }} />
        <button onClick={() => fileRef.current?.click()} className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-dashed border-line py-2 text-[12.5px] text-ink-2 hover:bg-canvas"><Upload className="h-3.5 w-3.5" />Téléverser des photos</button>
      </div>
      <div className="grid grid-cols-2 gap-2">
        {assets.map((a) => (
          <div key={a.id} className="group relative aspect-[4/3] overflow-hidden rounded-lg border border-line bg-canvas" title={a.alt}>
            <button type="button" onClick={() => onUse ? onUse(a.url) : navigator.clipboard.writeText(a.url).then(() => toast.info("URL copiée"))} className="block h-full w-full">
              <img src={a.url} alt={a.alt} className={cn("h-full w-full", a.kind === "LOGO" ? "object-contain p-2" : "object-cover")} />
            </button>
            <span className="pointer-events-none absolute left-1 top-1 rounded bg-black/55 px-1 text-[9.5px] text-white">{a.kind === "GENERATED" ? "IA" : a.kind === "LOGO" ? "Logo" : "Photo"}</span>
            {kind === "site" && (
              <button type="button" title="Supprimer cette image" aria-label="Supprimer cette image" disabled={pending} onClick={() => { if (!window.confirm("Supprimer cette image ? Elle sera retirée du projet (et des sections qui l'utilisent, à régénérer si besoin).")) return; start(async () => { const r = await deleteAsset(a.id); if (r.ok) { setAssets(assets.filter((x) => x.id !== a.id)); toast.success("Image supprimée"); } else toast.error(r.message); }); }} className="absolute right-1 top-1 inline-flex h-6 w-6 items-center justify-center rounded-md bg-black/60 text-white shadow transition-colors hover:bg-danger disabled:opacity-50"><Trash2 className="h-3.5 w-3.5" /></button>
            )}
          </div>
        ))}
      </div>
      {!assets.length && <p className="text-[12px] text-mute">Aucune image. Téléversez les photos du client ou demandez-les via le formulaire de collecte.</p>}
    </div>
  );
}

function ImagePicker({ assets, onPick, onClose }: { assets: Asset[]; onPick: (url: string) => void; onClose: () => void }) {
  const [url, setUrl] = useState("");
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 p-4" onMouseDown={onClose}>
      <div className="max-h-[80vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-5 shadow-pop" onMouseDown={(e) => e.stopPropagation()}>
        <div className="mb-4 flex items-center justify-between"><h3 className="text-[15px] font-semibold">Choisir une image</h3><button onClick={onClose} aria-label="Fermer"><X className="h-4 w-4" /></button></div>
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
          <button onClick={() => onPick("")} className="flex aspect-[4/3] items-center justify-center rounded-lg border border-dashed border-line text-[12px] text-mute hover:bg-canvas">Aucune</button>
          {assets.map((a) => <button key={a.id} onClick={() => onPick(a.url)} className="aspect-[4/3] overflow-hidden rounded-lg border border-line hover:ring-2 hover:ring-ink"><img src={a.url} alt={a.alt} className={cn("h-full w-full", a.kind === "LOGO" ? "object-contain p-2" : "object-cover")} /></button>)}
        </div>
        <form className="mt-4 flex gap-2" onSubmit={(e) => { e.preventDefault(); if (url) onPick(url); }}><input className="field h-9 text-[13px]" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="Ou une URL https://…" /><button className="h-9 rounded-[8px] bg-ink px-3 text-[12.5px] text-white">Utiliser</button></form>
      </div>
    </div>
  );
}

function VersionsDrawer({ projectId, onClose, onRestore }: { projectId: string; onClose: () => void; onRestore: (d: SiteDoc) => void }) {
  const [list, setList] = useState<{ id: string; label: string; source: string; createdAt: string }[] | null>(null);
  const [pending, start] = useTransition();
  const toast = useToast();
  const confirm = useConfirm();
  useEffect(() => { listVersions(projectId).then(setList); }, [projectId]);
  const SRC: Record<string, string> = { AI_GENERATION: "Génération", AI_EDIT: "IA", MANUAL: "Manuel", RESTORE: "Restauration", TEMPLATE: "Template", AUTOSAVE: "Auto" };
  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/20" onMouseDown={onClose}>
      <aside className="h-full w-full max-w-sm overflow-y-auto bg-white p-5 shadow-pop" onMouseDown={(e) => e.stopPropagation()}>
        <div className="mb-4 flex items-center justify-between"><h3 className="text-[15px] font-semibold">Historique des versions</h3><button onClick={onClose} aria-label="Fermer"><X className="h-4 w-4" /></button></div>
        {!list ? <Loader2 className="h-4 w-4 animate-spin text-mute" /> : (
          <ul className="space-y-1">
            {list.map((v, i) => (
              <li key={v.id} className="flex items-center gap-2 rounded-lg px-2 py-2 hover:bg-canvas">
                <div className="min-w-0 flex-1"><div className="truncate text-[13px] font-medium">{v.label}</div><div className="text-[11.5px] text-mute">{SRC[v.source] ?? v.source} · {new Date(v.createdAt).toLocaleString("fr-FR", { dateStyle: "short", timeStyle: "short" })}{i === 0 ? " · plus récente" : ""}</div></div>
                <button disabled={pending} onClick={async () => { if (!(await confirm({ title: "Restaurer cette version ?", body: "La version actuelle reste dans l'historique." }))) return; start(async () => { const r = await restoreVersion(v.id); if (r.ok) { onRestore((r.data as { doc: SiteDoc }).doc); toast.success("Version restaurée"); } else toast.error(r.message); }); }} className="rounded-md border border-line px-2 py-1 text-[12px] hover:bg-white">Restaurer</button>
              </li>
            ))}
            {!list.length && <li className="text-[13px] text-mute">Aucune version.</li>}
          </ul>
        )}
      </aside>
    </div>
  );
}

function SaveTemplateButton({ projectId, name }: { projectId: string; name: string }) {
  const toast = useToast();
  return (
    <button onClick={async () => { const n = window.prompt("Nom du template :", `${name} — modèle`); if (!n) return; const r = await saveAsTemplate(projectId, n, "autre"); if (r.ok) toast.success(r.message ?? "Enregistré"); else toast.error(r.message); }} className="hidden rounded-md p-1.5 text-ink-2 hover:bg-hover sm:block" title="Enregistrer comme template" aria-label="Enregistrer comme template"><LayoutTemplate className="h-4 w-4" /></button>
  );
}
