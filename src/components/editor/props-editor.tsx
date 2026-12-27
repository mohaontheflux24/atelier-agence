"use client";
import { ArrowDown, ArrowUp, ImageIcon, Plus, Trash2, ChevronRight } from "lucide-react";
import { useState } from "react";
import { cn } from "@/lib/utils";
import { FINISHES, MODELS_3D, MODEL_3D_LABELS, TARGETS } from "@/lib/site/product3d";
import { ICON_NAMES } from "@/lib/site/icons";

type V = unknown;
type Obj = Record<string, V>;

const LABELS: Record<string, string> = {
  eyebrow: "Surtitre", title: "Titre", subtitle: "Sous-titre", intro: "Introduction", text: "Texte", body: "Contenu", image: "Image", imageAlt: "Texte alternatif de l'image",
  ctaPrimary: "Bouton principal", ctaSecondary: "Bouton secondaire", badges: "Badges (un par ligne)", items: "Éléments", description: "Description", price: "Prix", icon: "Icône",
  label: "Libellé", href: "Lien", button: "Bouton", secondary: "Bouton secondaire", groups: "Groupes", name: "Nom", note: "Note", categories: "Catégories", tags: "Étiquettes (une par ligne)",
  images: "Images", src: "Image", alt: "Texte alternatif", caption: "Légende", stats: "Chiffres", value: "Valeur", quote: "Citation", author: "Auteur", role: "Rôle", rating: "Note /5",
  members: "Membres", showForm: "Afficher le formulaire", showMap: "Afficher la carte", formTitle: "Titre du formulaire", q: "Question", a: "Réponse", externalUrl: "Lien de réservation externe",
  buttonLabel: "Libellé du bouton", services: "Prestations proposées (une par ligne)", cities: "Villes (une par ligne)", html: "HTML", anchor: "Ancre", signature: "Signature",
  before: "Photo AVANT", after: "Photo APRÈS", imageFit: "Cadrage image (cover/contain)", imageTop: "Photo au-dessus du texte", showContact: "Afficher le contact",
  detailTitle: "Gros plan : titre", detailText: "Gros plan : texte", insideTitle: "Vue éclatée : titre", insideText: "Vue éclatée : texte", layers: "Couches de la vue éclatée (une par ligne, garder l'ordre)",
  configTitle: "Titre du choix", materials: "Finitions au choix", color: "Couleur", finish: "Matière", points: "Points à toucher", target: "Emplacement sur le produit", showWhatsapp: "Bouton WhatsApp", formText: "Texte du formulaire",
};
const LONG = new Set(["text", "body", "description", "subtitle", "intro", "a", "quote", "html", "note", "detailText", "insideText", "formText"]);
const IMAGE = new Set(["image", "src", "logo", "favicon", "ogImage", "before", "after"]);
/** Clés dont un tableau est une simple liste de textes (sinon = liste d'éléments : images, items…). */
const STRING_ARRAYS = new Set(["badges", "keywords", "cities", "services", "tags", "areaServed", "layers"]);

function blankLike(v: V): V {
  if (typeof v === "string") return "";
  if (typeof v === "number") return 0;
  if (typeof v === "boolean") return false;
  if (Array.isArray(v)) return [];
  if (v && typeof v === "object") return Object.fromEntries(Object.entries(v as Obj).map(([k, x]) => [k, blankLike(x)]));
  return "";
}

export function PropsEditor({ value, onChange, onPickImage, path = "" }: { value: Obj; onChange: (v: Obj) => void; onPickImage: (apply: (url: string) => void) => void; path?: string }) {
  return (
    <div className="space-y-3.5">
      {Object.entries(value).map(([k, v]) => (
        <FieldFor key={k} k={k} v={v} path={path ? `${path}.${k}` : k} onPickImage={onPickImage} onChange={(nv) => onChange({ ...value, [k]: nv })} />
      ))}
    </div>
  );
}

function FieldFor({ k, v, path, onChange, onPickImage }: { k: string; v: V; path: string; onChange: (v: V) => void; onPickImage: (apply: (url: string) => void) => void }) {
  const label = LABELS[k] ?? k;
  const id = `f-${path}`;
  if (typeof v === "boolean") {
    return <label className="flex items-center gap-2 text-[12.5px]" id={id}><input type="checkbox" checked={v} onChange={(e) => onChange(e.target.checked)} />{label}</label>;
  }
  if (typeof v === "number") {
    return <label className="block"><span className="label">{label}</span><input id={id} type="number" className="field h-8 text-[13px]" value={v} onChange={(e) => onChange(Number(e.target.value))} /></label>;
  }
  if (typeof v === "string" || v === null || v === undefined) {
    const s = (v as string) ?? "";
    if (IMAGE.has(k)) {
      return (
        <div>
          <span className="label">{label}</span>
          <div className="flex gap-2">
            {s ? <img src={s} alt="" className="h-9 w-12 shrink-0 rounded border border-line object-cover" /> : <span className="flex h-9 w-12 shrink-0 items-center justify-center rounded border border-dashed border-line text-faint"><ImageIcon className="h-4 w-4" /></span>}
            <input id={id} className="field h-9 min-w-0 flex-1 text-[12px]" value={s} onChange={(e) => onChange(e.target.value)} placeholder="URL ou bibliothèque" />
            <button type="button" className="h-9 shrink-0 rounded-[8px] border border-line px-2 text-[12px] hover:bg-hover" onClick={() => onPickImage((url) => onChange(url))}>Choisir</button>
          </div>
        </div>
      );
    }
    if (k === "icon") {
      return <label className="block"><span className="label">{label}</span><select id={id} className="field h-8 text-[13px]" value={s} onChange={(e) => onChange(e.target.value)}><option value="">—</option>{ICON_NAMES.map((n) => <option key={n}>{n}</option>)}</select></label>;
    }
    if (k === "color" && /^#[0-9a-f]{6}$/i.test(s || "#cccccc")) {
      return <label className="block"><span className="label">{label}</span><input id={id} type="color" className="h-9 w-full cursor-pointer rounded border border-line" value={s || "#cccccc"} onChange={(e) => onChange(e.target.value)} /></label>;
    }
    if (k === "finish" || k === "target") {
      const groups = k === "finish" ? { "": FINISHES } : Object.fromEntries(MODELS_3D.map((m) => [MODEL_3D_LABELS[m], TARGETS[m]]));
      return <label className="block"><span className="label">{label}</span><select id={id} className="field h-8 text-[13px]" value={s} onChange={(e) => onChange(e.target.value)}><option value="">Automatique</option>{Object.entries(groups).map(([g, o]) => <optgroup key={g} label={g || label}>{Object.entries(o).map(([v, l]) => <option key={v} value={v}>{l}</option>)}</optgroup>)}</select></label>;
    }
    const long = LONG.has(k) || s.length > 70;
    return (
      <label className="block">
        <span className="label">{label}</span>
        {long ? <textarea id={id} className={cn("field text-[13px]", k === "html" && "font-mono text-[11.5px]")} rows={k === "html" ? 8 : Math.min(8, Math.max(3, Math.ceil(s.length / 45)))} value={s} onChange={(e) => onChange(e.target.value)} /> : <input id={id} className="field h-8 text-[13px]" value={s} onChange={(e) => onChange(e.target.value)} />}
      </label>
    );
  }
  if (Array.isArray(v)) {
    // Un tableau VIDE : on décide d'après la clé (sinon une galerie vide s'affiche comme un champ texte).
    const isStringArray = v.length ? v.every((x) => typeof x === "string") : STRING_ARRAYS.has(k);
    if (isStringArray) {
      return <label className="block"><span className="label">{LABELS[k] ?? k}</span><textarea id={id} className="field text-[13px]" rows={Math.min(8, Math.max(2, v.length + 1))} value={(v as string[]).join("\n")} onChange={(e) => onChange(e.target.value.split("\n"))} onBlur={(e) => onChange(e.target.value.split("\n").map((x) => x.trim()).filter(Boolean))} /></label>;
    }
    return <ArrayField k={k} v={v as Obj[]} path={path} onChange={onChange} onPickImage={onPickImage} />;
  }
  if (v && typeof v === "object") {
    const o = v as Obj;
    if ("label" in o && "href" in o && Object.keys(o).length <= 3) {
      return (
        <div id={id}>
          <span className="label">{label}</span>
          <div className="grid grid-cols-2 gap-2">
            <input className="field h-8 text-[13px]" placeholder="Libellé" value={String(o.label ?? "")} onChange={(e) => onChange({ ...o, label: e.target.value })} />
            <input className="field h-8 text-[12px]" placeholder="#contact, page:slug, tel:" value={String(o.href ?? "")} onChange={(e) => onChange({ ...o, href: e.target.value })} />
          </div>
        </div>
      );
    }
    return <div className="rounded-lg border border-line p-3" id={id}><div className="mb-2 text-[12px] font-medium text-ink-2">{label}</div><PropsEditor value={o} onChange={onChange as (v: Obj) => void} onPickImage={onPickImage} path={path} /></div>;
  }
  return null;
}

function ArrayField({ k, v, path, onChange, onPickImage }: { k: string; v: Obj[]; path: string; onChange: (v: V) => void; onPickImage: (apply: (url: string) => void) => void }) {
  const [open, setOpen] = useState<number | null>(v.length <= 3 ? 0 : null);
  const title = (o: Obj, i: number) => String(o.title ?? o.name ?? o.q ?? o.label ?? o.author ?? o.caption ?? o.alt ?? o.value ?? `Élément ${i + 1}`) || `Élément ${i + 1}`;
  const template: Obj = v[0] ? (blankLike(v[0]) as Obj) : k === "images" ? { src: "", alt: "", caption: "" } : k === "items" ? { title: "", description: "" } : { name: "" };
  const move = (i: number, d: number) => { const n = [...v]; const j = i + d; if (j < 0 || j >= n.length) return; [n[i], n[j]] = [n[j], n[i]]; onChange(n); };
  return (
    <div id={`f-${path}`}>
      <div className="mb-1.5 flex items-center justify-between"><span className="label mb-0">{LABELS[k] ?? k} <span className="font-normal text-mute">({v.length})</span></span>
        <button type="button" className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[12px] text-accent hover:bg-accent-soft" onClick={() => { onChange([...v, structuredClone(template)]); setOpen(v.length); }}><Plus className="h-3 w-3" />Ajouter</button>
      </div>
      <ul className="divide-y divide-line-2 overflow-hidden rounded-lg border border-line">
        {v.map((o, i) => (
          <li key={i} id={`f-${path}.${i}`}>
            <div className="flex items-center gap-1 bg-[#fbfbfa] px-2 py-1.5">
              <button type="button" className="flex min-w-0 flex-1 items-center gap-1 text-left text-[12.5px]" onClick={() => setOpen(open === i ? null : i)}><ChevronRight className={cn("h-3.5 w-3.5 shrink-0 text-mute transition-transform", open === i && "rotate-90")} /><span className="truncate">{title(o, i)}</span></button>
              <button type="button" className="rounded p-1 text-faint hover:text-ink" onClick={() => move(i, -1)} aria-label="Monter"><ArrowUp className="h-3 w-3" /></button>
              <button type="button" className="rounded p-1 text-faint hover:text-ink" onClick={() => move(i, 1)} aria-label="Descendre"><ArrowDown className="h-3 w-3" /></button>
              <button type="button" className="rounded p-1 text-faint hover:text-danger" onClick={() => onChange(v.filter((_, j) => j !== i))} aria-label="Supprimer"><Trash2 className="h-3 w-3" /></button>
            </div>
            {open === i && <div className="p-3"><PropsEditor value={o} path={`${path}.${i}`} onPickImage={onPickImage} onChange={(no) => onChange(v.map((x, j) => (j === i ? no : x)))} /></div>}
          </li>
        ))}
        {!v.length && <li className="px-3 py-3 text-[12px] text-mute">Vide.</li>}
      </ul>
    </div>
  );
}
