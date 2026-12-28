import type { Page, Section, SiteDoc, Theme } from "./schema";
import { icon } from "./icons";
import { product3dHtml, PRODUCT3D_CSS, PRODUCT3D_SCRIPT } from "./product3d-render";

/**
 * Moteur de rendu : SiteDoc -> HTML statique autonome (CSS + JS inline).
 * Utilisé pour l'éditeur (iframe), l'aperçu client et le déploiement.
 */

export interface RenderOptions {
  mode: "editor" | "preview" | "export";
  /** URL d'une page à partir de son slug ("" = accueil) */
  pageHref: (slug: string) => string;
  /** Endpoint absolu de réception des formulaires (sinon repli mailto:) */
  formEndpoint?: string;
  /** Réécriture des URLs d'images (ex : /api/files/x -> assets/x) */
  assetUrl?: (src: string) => string;
  /** URL canonique de base (export) */
  canonicalBase?: string;
  /** Suivi de visites (export) : endpoint absolu + identifiant du projet. */
  track?: { endpoint: string; id: string };
  /** Préfixe de chemin pour une version de langue secondaire (ex : "nl/"). */
  basePath?: string;
  /** Sélecteur de langue (site bilingue) : langue courante + lien vers l'autre langue. */
  lang?: { current: "fr" | "nl"; altHref: (slug: string) => string };
}

type R = Record<string, unknown>;
const s = (v: unknown, d = ""): string => (typeof v === "string" ? v : typeof v === "number" ? String(v) : d);
const arr = <T = R>(v: unknown): T[] => (Array.isArray(v) ? (v as T[]) : []);
const obj = (v: unknown): R => (v && typeof v === "object" && !Array.isArray(v) ? (v as R) : {});
const bool = (v: unknown, d = false) => (typeof v === "boolean" ? v : d);

export function esc(v: unknown): string {
  return s(v).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}
/** Texte avec retours à la ligne et **gras** */
function txt(v: unknown): string {
  return esc(v).replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>").replace(/\n/g, "<br>");
}
function paras(v: unknown): string {
  return s(v)
    .split(/\n{2,}/)
    .filter((p) => p.trim())
    .map((p) => `<p>${txt(p)}</p>`)
    .join("");
}
function safeHref(h: unknown): string {
  const v = s(h).trim();
  if (!v) return "#";
  if (/^(javascript|data|vbscript):/i.test(v)) return "#";
  return esc(v);
}
function phoneHref(p: string) {
  return "tel:" + p.replace(/[^\d+]/g, "");
}
function waHref(p: string) {
  let d = p.replace(/[^\d]/g, "");
  if (d.startsWith("0") && d.length === 10) d = "33" + d.slice(1);
  return "https://wa.me/" + d;
}

class Ctx {
  constructor(public doc: SiteDoc, public page: Page, public o: RenderOptions) {}
  get editor() { return this.o.mode === "editor"; }
  img(src: unknown, alt: unknown, cls = "", label = "Image", field = ""): string {
    const v = s(src).trim();
    const f = this.editor && field ? ` data-field="${esc(field)}"` : "";
    if (!v) {
      if (this.o.mode !== "editor") return `<div class="ph ${cls}" role="img" aria-label="${esc(alt || label)}"></div>`;
      return `<div class="ph ph-edit ${cls}"${f}><span>${esc(label)}<small>Image à fournir ou à générer</small></span></div>`;
    }
    const url = this.o.assetUrl ? this.o.assetUrl(v) : v;
    return `<img class="${cls}" src="${esc(url)}" alt="${esc(alt)}" loading="lazy" decoding="async"${f}>`;
  }
  f(name: string) { return this.editor ? ` data-field="${esc(name)}"` : ""; }
  btn(b: unknown, kind: "primary" | "ghost" = "primary", field = ""): string {
    const o = obj(b);
    const label = s(o.label).trim();
    if (!label) return "";
    return `<a class="btn btn-${kind}" href="${this.href(o.href)}"${this.f(field)}>${esc(label)}</a>`;
  }
  href(h: unknown): string {
    const v = s(h).trim();
    if (v.startsWith("page:")) return esc(this.o.pageHref(v.slice(5)));
    if (v === "tel:" && this.doc.meta.phone) return phoneHref(this.doc.meta.phone);
    if (v === "whatsapp:" && (this.doc.meta.whatsapp || this.doc.meta.phone)) return waHref(this.doc.meta.whatsapp || this.doc.meta.phone);
    return safeHref(v);
  }
  head(p: R, fallbackTitle = "") {
    const eyebrow = s(p.eyebrow);
    const title = s(p.title) || fallbackTitle;
    const intro = s(p.intro);
    if (!title && !intro && !eyebrow) return "";
    return `<header class="sh">${eyebrow ? `<p class="eyebrow"${this.f("eyebrow")}>${esc(eyebrow)}</p>` : ""}${title ? `<h2${this.f("title")}>${txt(title)}</h2>` : ""}${intro ? `<p class="lead"${this.f("intro")}>${txt(intro)}</p>` : ""}</header>`;
  }
  form(kind: string, fields: string, submit: string): string {
    const ep = this.o.formEndpoint;
    const mail = this.doc.meta.email;
    const action = ep ? esc(ep) : mail ? `mailto:${esc(mail)}` : "#";
    const method = ep ? "post" : "get";
    return `<form class="form" data-form method="${method}" action="${action}"${ep ? "" : ' enctype="text/plain"'}>
<input type="hidden" name="_type" value="${esc(kind)}"><input type="hidden" name="_page" value="${esc(this.page.slug || "/")}">
<div class="hp" aria-hidden="true"><label>Ne pas remplir<input name="_hp" tabindex="-1" autocomplete="off"></label></div>
${fields}
<button class="btn btn-primary" type="submit">${esc(submit)}</button>
<p class="form-msg" role="status" hidden></p></form>`;
  }
}

/* ------------------------------------------------------------------ sections */

type Renderer = (c: Ctx, p: R, v: string, sec: Section) => string;

const hero: Renderer = (c, p, v) => {
  const badges = arr<string>(p.badges).filter((b) => typeof b === "string" && b.trim());
  const content = `<div class="hero-copy">
${s(p.eyebrow) ? `<p class="eyebrow"${c.f("eyebrow")}>${esc(p.eyebrow)}</p>` : ""}
<h1${c.f("title")}>${txt(p.title || c.doc.meta.businessName)}</h1>
${s(p.subtitle) ? `<p class="lead"${c.f("subtitle")}>${txt(p.subtitle)}</p>` : ""}
<div class="actions">${c.btn(p.ctaPrimary, "primary", "ctaPrimary")}${c.btn(p.ctaSecondary, "ghost", "ctaSecondary")}</div>
${badges.length ? `<ul class="badges"${c.f("badges")}>${badges.map((b) => `<li>${icon("check", 16)}${esc(b)}</li>`).join("")}</ul>` : ""}
</div>`;
  if (v === "fullbleed") {
    return `<div class="hero-bg">${c.img(p.image, p.imageAlt || p.title, "cover", "Photo principale", "image")}<div class="hero-shade"></div></div><div class="wrap hero-inner">${content}</div>`;
  }
  if (v === "centered" || v === "minimal") {
    return `<div class="wrap narrow center">${content}</div>${v === "centered" && s(p.image) ? `<div class="wrap"><div class="hero-media wide">${c.img(p.image, p.imageAlt || p.title, "cover", "Photo principale", "image")}</div></div>` : v === "centered" && c.editor ? `<div class="wrap"><div class="hero-media wide">${c.img("", "", "cover", "Photo principale", "image")}</div></div>` : ""}`;
  }
  if (v === "editorial") {
    return `<div class="wrap"><div class="hero-ed">${content}<div class="hero-media tall">${c.img(p.image, p.imageAlt || p.title, "cover", "Photo principale", "image")}</div></div></div>`;
  }
  return `<div class="wrap"><div class="split">${content}<div class="hero-media">${c.img(p.image, p.imageAlt || p.title, "cover", "Photo principale", "image")}</div></div></div>`;
};

const about: Renderer = (c, p, v) => {
  const stats = arr(p.stats);
  const statsHtml = stats.length ? `<dl class="stats-inline"${c.f("stats")}>${stats.map((x) => `<div><dt>${esc(x.value)}</dt><dd>${esc(x.label)}</dd></div>`).join("")}</dl>` : "";
  if (v === "quote") {
    return `<div class="wrap narrow center"><p class="eyebrow"${c.f("title")}>${esc(p.title)}</p><blockquote class="big-quote"${c.f("text")}>${txt(p.text)}</blockquote>${s(p.signature) ? `<p class="muted"${c.f("signature")}>— ${esc(p.signature)}</p>` : ""}${statsHtml}</div>`;
  }
  // "contain"/"full" : affiche la photo ENTIÈRE (non recadrée), utile pour un portrait vertical.
  const full = s(p.imageFit) === "contain" || s(p.imageFit) === "full" || bool(p.fullImage);
  if (v === "stacked") {
    const media = full
      ? `<div class="wrap"><div class="about-full">${c.img(p.image, p.title, "about-full-img", "Photo", "image")}</div></div>`
      : `<div class="wrap"><div class="media-wide">${c.img(p.image, p.title, "cover", "Photo", "image")}</div></div>`;
    const mediaHtml = s(p.image) || c.editor ? media : "";
    const proseHtml = `<div class="wrap narrow"><div class="prose"${c.f("text")}>${paras(p.text)}</div>${statsHtml}</div>`;
    // imageTop : photo d'abord, puis le texte en dessous.
    if (bool(p.imageTop) || s(p.imagePosition) === "top") {
      return `<div class="wrap narrow">${c.head(p)}</div>${mediaHtml}${proseHtml}`;
    }
    return `<div class="wrap narrow">${c.head(p)}<div class="prose"${c.f("text")}>${paras(p.text)}</div>${statsHtml}</div>${mediaHtml}`;
  }
  const mediaCol = full
    ? `<div class="about-full about-full-col">${c.img(p.image, p.title, "about-full-img", "Photo", "image")}</div>`
    : `<div class="media">${c.img(p.image, p.title, "cover", "Photo de l'équipe ou du lieu", "image")}</div>`;
  return `<div class="wrap"><div class="split split-rev">${mediaCol}<div>${c.head(p)}<div class="prose"${c.f("text")}>${paras(p.text)}</div>${statsHtml}</div></div></div>`;
};

const services: Renderer = (c, p, v) => {
  const items = arr(p.items);
  const head = c.head(p);
  const price = (x: R) => (s(x.price) ? `<span class="price">${esc(x.price)}</span>` : "");
  if (v === "list") {
    return `<div class="wrap narrow">${head}<ul class="svc-list"${c.f("items")}>${items.map((x) => `<li><div><h3>${esc(x.title)}</h3>${s(x.description) ? `<p>${txt(x.description)}</p>` : ""}</div>${price(x)}</li>`).join("")}</ul></div>`;
  }
  if (v === "numbered") {
    return `<div class="wrap">${head}<ol class="svc-num"${c.f("items")}>${items.map((x, i) => `<li><span class="num">${String(i + 1).padStart(2, "0")}</span><h3>${esc(x.title)}</h3><p>${txt(x.description)}</p>${price(x)}</li>`).join("")}</ol></div>`;
  }
  if (v === "images") {
    return `<div class="wrap">${head}<div class="grid g3"${c.f("items")}>${items.map((x, i) => `<article class="card card-img">${c.img(x.image, x.title, "cover r43", "Visuel du service", `items.${i}.image`)}<div class="card-b"><h3>${esc(x.title)}</h3><p>${txt(x.description)}</p>${price(x)}</div></article>`).join("")}</div></div>`;
  }
  const withIcon = v === "icons";
  return `<div class="wrap">${head}<div class="grid g3"${c.f("items")}>${items.map((x) => `<article class="card">${withIcon || x.icon ? `<span class="ico">${icon(s(x.icon, "check"))}</span>` : ""}<h3>${esc(x.title)}</h3><p>${txt(x.description)}</p>${price(x)}</article>`).join("")}</div></div>`;
};

const pricing: Renderer = (c, p, v) => {
  const groups = arr(p.groups);
  const note = s(p.note) ? `<p class="note"${c.f("note")}>${txt(p.note)}</p>` : "";
  if (v === "cards") {
    return `<div class="wrap">${c.head(p)}<div class="grid g3"${c.f("groups")}>${groups.map((g) => `<article class="card"><h3>${esc(g.name)}</h3><ul class="plist">${arr(g.items).map((x) => `<li><span>${esc(x.name)}${s(x.description) ? `<small>${esc(x.description)}</small>` : ""}</span><b>${esc(x.price)}</b></li>`).join("")}</ul></article>`).join("")}</div>${note}</div>`;
  }
  return `<div class="wrap narrow">${c.head(p)}<div${c.f("groups")}>${groups.map((g) => `<div class="pgroup">${s(g.name) ? `<h3>${esc(g.name)}</h3>` : ""}<ul class="plist">${arr(g.items).map((x) => `<li><span>${esc(x.name)}${s(x.description) ? `<small>${esc(x.description)}</small>` : ""}</span><i></i><b>${esc(x.price)}</b></li>`).join("")}</ul></div>`).join("")}</div>${note}</div>`;
};

const menu: Renderer = (c, p, v) => {
  const cats = arr(p.categories);
  const item = (x: R) => `<li><div class="mi-h"><span class="mi-n">${esc(x.name)}</span><i></i><b>${esc(x.price)}</b></div>${s(x.description) ? `<p>${txt(x.description)}</p>` : ""}${arr<string>(x.tags).length ? `<p class="tags">${arr<string>(x.tags).map((t) => `<span>${esc(t)}</span>`).join("")}</p>` : ""}</li>`;
  const note = s(p.note) ? `<p class="note"${c.f("note")}>${txt(p.note)}</p>` : "";
  if (v === "cards") {
    return `<div class="wrap">${c.head(p)}<div class="grid g2"${c.f("categories")}>${cats.map((k) => `<article class="card"><h3 class="mcat">${esc(k.name)}</h3><ul class="menu">${arr(k.items).map(item).join("")}</ul></article>`).join("")}</div>${note}</div>`;
  }
  const cols = v === "two-columns" ? " menu-2" : "";
  return `<div class="wrap${v === "two-columns" ? "" : " narrow"}">${c.head(p)}${cats.length > 1 ? `<nav class="mtabs">${cats.map((k, i) => `<a href="#mc-${i}">${esc(k.name)}</a>`).join("")}</nav>` : ""}<div class="${cols}"${c.f("categories")}>${cats.map((k, i) => `<div class="mblock" id="mc-${i}"><h3 class="mcat">${esc(k.name)}</h3><ul class="menu">${arr(k.items).map(item).join("")}</ul></div>`).join("")}</div>${note}</div>`;
};

const gallery: Renderer = (c, p, v) => {
  const imgs = arr(p.images);
  const list = imgs.length ? imgs : c.editor ? [{}, {}, {}] : [];
  if (!list.length) return "";
  const fig = (x: R, i: number, cls: string) => `<figure>${c.img(x.src, x.alt || x.caption, cls, "Photo de galerie", `images.${i}.src`)}${s(x.caption) ? `<figcaption>${esc(x.caption)}</figcaption>` : ""}</figure>`;
  if (v === "carousel") {
    return `<div class="wrap">${c.head(p)}</div><div class="carousel" data-carousel${c.f("images")}>${list.map((x, i) => fig(x, i, "cover")).join("")}</div>`;
  }
  if (v === "masonry") {
    return `<div class="wrap">${c.head(p)}<div class="masonry"${c.f("images")}>${list.map((x, i) => fig(x, i, "")).join("")}</div></div>`;
  }
  return `<div class="wrap">${c.head(p)}<div class="gallery"${c.f("images")}>${list.map((x, i) => fig(x, i, "cover")).join("")}</div></div>`;
};

const image: Renderer = (c, p, v) => {
  const cap = s(p.caption) ? `<figcaption class="big-cap">${esc(p.caption)}</figcaption>` : "";
  const img = c.img(p.image, p.alt || p.caption, "big-img-el", "Grande image", "image");
  if (v === "full") return `<figure class="big-img big-full">${img}</figure>${cap ? `<div class="wrap">${cap}</div>` : ""}`;
  return `<div class="wrap"><figure class="big-img">${img}${cap}</figure></div>`;
};

const compare: Renderer = (c, p) => {
  const items = arr(p.items);
  const one = (x: R, i: number) => `<figure class="ba-item"><div class="ba" data-ba style="--pos:50%">${c.img(x.after, x.label || "Après", "ba-after", "Photo APRÈS", `items.${i}.after`)}${c.img(x.before, x.label || "Avant", "ba-before", "Photo AVANT", `items.${i}.before`)}<span class="ba-tag ba-tag-b">Avant</span><span class="ba-tag ba-tag-a">Après</span><span class="ba-div"><span class="ba-grip"></span></span><input class="ba-range" type="range" min="0" max="100" value="50" aria-label="Glisser pour comparer avant et après"></div>${s(x.label) ? `<figcaption class="ba-cap">${esc(x.label)}</figcaption>` : ""}</figure>`;
  return `<div class="wrap">${c.head(p)}<div class="ba-grid"${c.f("items")}>${items.map(one).join("")}</div></div>`;
};

const showcase: Renderer = (c, p, v) => {
  const steps = arr(p.steps);
  const img = c.img(p.image, p.imageAlt || p.title, "show-img", "Grande image nette (produit, réalisation, lieu…)", "image");
  const head = (s(p.title) || s(p.eyebrow) || s(p.intro)) ? `<div class="wrap show-head">${c.head(p)}</div>` : "";
  const stepsHtml = steps.map((x, i) => `<div class="show-step"${i === 0 ? ' data-active="1"' : ""} data-focus="${esc(s(x.focus))}"><div class="show-card"><span class="show-n">${String(i + 1).padStart(2, "0")}</span><h3>${esc(x.title)}</h3>${s(x.text) ? `<p>${txt(x.text)}</p>` : ""}</div></div>`).join("");
  const mode = v === "stack" ? " show-stack" : "";
  return `${head}<div class="wrap"><div class="show${mode}" data-showcase><div class="show-visual"><div class="show-stage">${img}</div></div><div class="show-steps"${c.f("steps")}>${stepsHtml}</div></div></div>`;
};

const features: Renderer = (c, p, v) => {
  const items = arr(p.items);
  if (v === "checklist") {
    return `<div class="wrap"><div class="split">${c.head(p)}<ul class="checks"${c.f("items")}>${items.map((x) => `<li>${icon("check", 18)}<div><b>${esc(x.title)}</b>${s(x.description) ? `<span>${txt(x.description)}</span>` : ""}</div></li>`).join("")}</ul></div></div>`;
  }
  if (v === "band") {
    return `<div class="wrap"><ul class="band"${c.f("items")}>${items.map((x) => `<li>${icon(s(x.icon, "check"), 20)}<b>${esc(x.title)}</b></li>`).join("")}</ul></div>`;
  }
  return `<div class="wrap">${c.head(p)}<div class="grid g4"${c.f("items")}>${items.map((x) => `<div class="feat">${icon(s(x.icon, "check"))}<h3>${esc(x.title)}</h3><p>${txt(x.description)}</p></div>`).join("")}</div></div>`;
};

const stats: Renderer = (c, p) => {
  const items = arr(p.items);
  return `<div class="wrap">${c.head(p)}<dl class="stats"${c.f("items")}>${items.map((x) => `<div><dt>${esc(x.value)}</dt><dd>${esc(x.label)}</dd></div>`).join("")}</dl></div>`;
};

const testimonials: Renderer = (c, p, v) => {
  const items = arr(p.items).filter((x) => s(x.quote).trim());
  if (!items.length) {
    if (!c.editor) return "";
    return `<div class="wrap">${c.head(p)}<div class="ph-note"${c.f("items")}>Aucun avis renseigné. Ajoutez uniquement de <b>vrais avis clients</b> (ex : repris de la fiche Google, avec accord). Cette section reste masquée sur le site tant qu'elle est vide.</div></div>`;
  }
  const stars = (n: unknown) => { const k = Math.max(0, Math.min(5, Number(n) || 0)); return k ? `<span class="stars" aria-label="${k} sur 5">${"★".repeat(k)}</span>` : ""; };
  if (v === "single") {
    const x = items[0];
    return `<div class="wrap narrow center">${stars(x.rating)}<blockquote class="big-quote"${c.f("items")}>${txt(x.quote)}</blockquote><p class="muted">${esc(x.author)}${s(x.role) ? ` · ${esc(x.role)}` : ""}</p></div>`;
  }
  return `<div class="wrap">${c.head(p)}<div class="grid g3"${c.f("items")}>${items.map((x) => `<figure class="card quote">${stars(x.rating)}<blockquote>${txt(x.quote)}</blockquote><figcaption><b>${esc(x.author)}</b>${s(x.role) ? `<span>${esc(x.role)}</span>` : ""}</figcaption></figure>`).join("")}</div>${s(p.note) ? `<p class="note">${txt(p.note)}</p>` : ""}</div>`;
};

const team: Renderer = (c, p, v) => {
  const m = arr(p.members);
  if (!m.length && !c.editor) return "";
  if (v === "list") {
    return `<div class="wrap narrow">${c.head(p)}<ul class="svc-list"${c.f("members")}>${m.map((x) => `<li><div><h3>${esc(x.name)}</h3><p>${esc(x.role)}</p></div></li>`).join("")}</ul></div>`;
  }
  return `<div class="wrap">${c.head(p)}<div class="grid g4"${c.f("members")}>${m.map((x, i) => `<figure class="member">${c.img(x.image, x.name, "cover r34", "Portrait", `members.${i}.image`)}<figcaption><b>${esc(x.name)}</b><span>${esc(x.role)}</span></figcaption></figure>`).join("")}</div></div>`;
};

function hoursTable(c: Ctx) {
  const h = c.doc.meta.hours;
  if (!h.length) return c.editor ? `<p class="ph-note">Horaires non renseignés (Paramètres du site → Informations).</p>` : "";
  return `<table class="hours">${h.map((x) => `<tr><th>${esc(x.day)}</th><td>${esc(x.hours)}</td></tr>`).join("")}</table>`;
}

const hours: Renderer = (c, p, v) => {
  if (v === "compact") return `<div class="wrap narrow center">${c.head(p)}${hoursTable(c)}${s(p.note) ? `<p class="note">${txt(p.note)}</p>` : ""}</div>`;
  return `<div class="wrap"><div class="split">${c.head(p)}<div>${hoursTable(c)}${s(p.note) ? `<p class="note"${c.f("note")}>${txt(p.note)}</p>` : ""}</div></div></div>`;
};

function contactInfo(c: Ctx) {
  const m = c.doc.meta;
  const addr = [m.address, [m.postalCode, m.city].filter(Boolean).join(" ")].filter(Boolean).join(", ");
  return `<ul class="cinfo">
${m.phone ? `<li>${icon("phone", 18)}<a href="${phoneHref(m.phone)}">${esc(m.phone)}</a></li>` : ""}
${m.whatsapp ? `<li>${icon("whatsapp", 18)}<a href="${waHref(m.whatsapp)}" target="_blank" rel="noopener">WhatsApp</a></li>` : ""}
${m.email ? `<li>${icon("mail", 18)}<a href="mailto:${esc(m.email)}">${esc(m.email)}</a></li>` : ""}
${addr ? `<li>${icon("pin", 18)}<span>${esc(addr)}</span></li>` : ""}
</ul>`;
}

function mapEmbed(c: Ctx) {
  const m = c.doc.meta;
  const q = [m.address, m.postalCode, m.city].filter(Boolean).join(" ") || m.businessName;
  if (!m.address && !m.city) return "";
  return `<div class="map"><iframe title="Plan d'accès" loading="lazy" referrerpolicy="no-referrer-when-downgrade" src="https://www.google.com/maps?q=${encodeURIComponent(q)}&output=embed"></iframe></div>`;
}

const contactFields = `<div class="row"><label>Nom<input name="nom" required autocomplete="name"></label><label>Téléphone<input name="telephone" type="tel" autocomplete="tel"></label></div>
<label>Email<input name="email" type="email" autocomplete="email"></label>
<label>Message<textarea name="message" rows="4" required></textarea></label>`;

const contact: Renderer = (c, p, v) => {
  const form = bool(p.showForm, true) ? `<div class="card form-card">${s(p.formTitle) ? `<h3>${esc(p.formTitle)}</h3>` : ""}${c.form("contact", contactFields, "Envoyer")}</div>` : "";
  const map = bool(p.showMap, true) ? mapEmbed(c) : "";
  if (v === "map") {
    return `<div class="wrap">${c.head(p)}<div class="split"><div>${contactInfo(c)}${hoursTable(c)}</div>${map || form}</div>${map && form ? `<div class="narrow" style="margin-top:2rem">${form}</div>` : ""}</div>`;
  }
  if (v === "card") {
    return `<div class="wrap narrow">${c.head(p)}<div class="card">${s(p.text) ? `<p${c.f("text")}>${txt(p.text)}</p>` : ""}${contactInfo(c)}</div>${form}${map}</div>`;
  }
  return `<div class="wrap"><div class="split"><div>${c.head(p)}${s(p.text) ? `<p class="lead"${c.f("text")}>${txt(p.text)}</p>` : ""}${contactInfo(c)}${map}</div>${form || hoursTable(c)}</div></div>`;
};

const cta: Renderer = (c, p, v) => {
  const inner = `<div><h2${c.f("title")}>${txt(p.title)}</h2>${s(p.text) ? `<p class="lead"${c.f("text")}>${txt(p.text)}</p>` : ""}</div><div class="actions">${c.btn(p.button, "primary", "button")}${c.btn(p.secondary, "ghost", "secondary")}</div>`;
  if (v === "card") return `<div class="wrap"><div class="cta-card">${inner}</div></div>`;
  if (v === "split") return `<div class="wrap"><div class="cta-split">${inner}</div></div>`;
  return `<div class="wrap narrow center cta-band">${inner}</div>`;
};

const faq: Renderer = (c, p, v) => {
  const items = arr(p.items);
  const list = `<div class="faq"${c.f("items")}>${items.map((x) => `<details><summary>${esc(x.q)}</summary><div>${paras(x.a)}</div></details>`).join("")}</div>`;
  if (v === "two-columns") return `<div class="wrap"><div class="split">${c.head(p)}${list}</div></div>`;
  return `<div class="wrap narrow">${c.head(p)}${list}</div>`;
};

const booking: Renderer = (c, p, v) => {
  const ext = s(p.externalUrl).trim();
  if (v === "external" && ext) {
    return `<div class="wrap narrow center">${c.head(p)}${s(p.text) ? `<p class="lead">${txt(p.text)}</p>` : ""}<div class="actions center"><a class="btn btn-primary" href="${safeHref(ext)}" target="_blank" rel="noopener"${c.f("externalUrl")}>${esc(p.buttonLabel || "Réserver en ligne")}</a></div></div>`;
  }
  const svcs = arr<string>(p.services).filter((x) => typeof x === "string");
  const fields = `<div class="row"><label>Nom<input name="nom" required></label><label>Téléphone<input name="telephone" type="tel" required></label></div>
${svcs.length ? `<label>Prestation<select name="prestation">${svcs.map((x) => `<option>${esc(x)}</option>`).join("")}</select></label>` : ""}
<div class="row"><label>Date souhaitée<input name="date" type="date" required></label><label>Créneau<select name="creneau"><option>Matin</option><option>Midi</option><option>Après-midi</option><option>Soir</option></select></label></div>
<label>Précisions<textarea name="message" rows="3"></textarea></label>`;
  return `<div class="wrap"><div class="split"><div>${c.head(p)}${s(p.text) ? `<p class="lead"${c.f("text")}>${txt(p.text)}</p>` : ""}<p class="muted small">Demande de rendez-vous : nous vous confirmons le créneau par téléphone ou SMS.</p></div><div class="card form-card">${c.form("reservation", fields, "Demander un rendez-vous")}</div></div></div>`;
};

const quote: Renderer = (c, p) => {
  const svcs = arr<string>(p.services).filter((x) => typeof x === "string");
  const fields = `<div class="row"><label>Nom<input name="nom" required></label><label>Téléphone<input name="telephone" type="tel" required></label></div>
<div class="row"><label>Email<input name="email" type="email"></label><label>Ville / code postal<input name="ville"></label></div>
${svcs.length ? `<label>Type de besoin<select name="besoin">${svcs.map((x) => `<option>${esc(x)}</option>`).join("")}</select></label>` : ""}
<label>Urgence<select name="urgence"><option>Pas urgent</option><option>Dans la semaine</option><option>Urgent (48 h)</option></select></label>
<label>Décrivez votre besoin<textarea name="message" rows="4" required></textarea></label>`;
  return `<div class="wrap"><div class="split"><div>${c.head(p)}${s(p.text) ? `<p class="lead"${c.f("text")}>${txt(p.text)}</p>` : ""}${contactInfo(c)}</div><div class="card form-card">${c.form("devis", fields, "Recevoir mon devis")}</div></div></div>`;
};

const zone: Renderer = (c, p, v) => {
  const cities = arr<string>(p.cities).length ? arr<string>(p.cities) : c.doc.meta.areaServed;
  const list = v === "list" ? `<ul class="cols"${c.f("cities")}>${cities.map((x) => `<li>${icon("pin", 16)}${esc(x)}</li>`).join("")}</ul>` : `<ul class="chips"${c.f("cities")}>${cities.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>`;
  return `<div class="wrap"><div class="split">${c.head(p)}<div>${s(p.text) ? `<p class="lead"${c.f("text")}>${txt(p.text)}</p>` : ""}${list}</div></div></div>`;
};

const text: Renderer = (c, p, v) => `<div class="wrap ${v === "narrow" ? "narrow" : "narrow"}">${c.head(p)}<div class="prose"${c.f("body")}>${paras(p.body)}</div></div>`;

const custom: Renderer = (c, p) => `<div${c.f("html")}>${s(p.html)}</div>`;

const product3d: Renderer = (c, p, v, sec) => {
  const t = c.doc.theme.colors, m = c.doc.meta, wa = m.whatsapp || m.phone;
  const tones: Record<string, string> = { surface: t.surface, primary: t.primary, dark: t.text };
  return product3dHtml(p, v, {
    brand: m.businessName,
    background: sec.bg || tones[sec.tone ?? ""] || t.bg,
    first: c.page.sections.find((x) => !x.hidden)?.id === sec.id,
    id: sec.id,
    whatsapp: wa ? waHref(wa) : "",
    field: (n) => c.f(n),
    form: (k, f, l) => c.form(k, f, l),
  });
};

const SCENE_PAL = [
  { pc: "#c0241c", pa: "#ffd24a", ptx: "#fff6e9", pwc: "rgba(255,255,255,.09)" },
  { pc: "#e7dbc2", pa: "#b5341f", ptx: "#2a2016", pwc: "rgba(0,0,0,.07)" },
  { pc: "#1f6b4a", pa: "#ffe08a", ptx: "#f2fff4", pwc: "rgba(255,255,255,.1)" },
  { pc: "#d2691e", pa: "#fff1c9", ptx: "#fff8ec", pwc: "rgba(255,255,255,.1)" },
  { pc: "#8a1a14", pa: "#ffcf3f", ptx: "#ffeede", pwc: "rgba(255,255,255,.08)" },
  { pc: "#15314d", pa: "#8fd0ff", ptx: "#eaf4ff", pwc: "rgba(255,255,255,.09)" },
];
const bigWord = (name: unknown) => {
  const w = s(name).split(/[\s&,]+/).filter(Boolean)[0] || s(name);
  return w.length > 11 ? w.slice(0, 11) : w;
};
const ORDER_DRAWER = `<div class="imenu-order" data-imenu-order hidden><div class="imenu-order-c"><div class="imenu-order-h">Votre commande</div><ul class="imenu-order-list"></ul><div class="imenu-order-f"><span>Total</span><b class="imenu-total"></b></div><button type="button" class="btn btn-primary imenu-confirm">Confirmer — retrait sur place</button><p class="imenu-done" hidden>Commande confirmée — à retirer sur place. (démonstration)</p></div></div>`;

const immersivemenu: Renderer = (c, p, v) => {
  const dishes = arr(p.dishes);
  const label = s(p.orderLabel) || "Ajouter à la commande";
  const floats = ["🌿", "🍅", "🧀", "🌶️", "🫒", "🌿"];

  if (v === "scene") {
    const list = dishes.length ? dishes : [{} as R];
    const endColor = s(c.doc.theme.colors.bg) || "#0f0f11";
    const scenes = list.map((d, i) => {
      const t = SCENE_PAL[i % SCENE_PAL.length];
      const nextColor = i < list.length - 1 ? SCENE_PAL[(i + 1) % SCENE_PAL.length].pc : endColor;
      const img = c.img(d.image, d.imageAlt || d.name, "pscene-img", "Photo du plat (pizza détourée sur fond transparent de préférence)", "");
      const chips = arr<string>(d.tags).slice(0, 3).map((x) => `<span>${esc(x)}</span>`).join("");
      const wave = `<svg class="pscene-wave" viewBox="0 0 1440 120" preserveAspectRatio="none" aria-hidden="true"><path fill="${esc(nextColor)}" d="M0,48 C240,112 480,8 720,40 C960,72 1200,120 1440,56 L1440,120 L0,120 Z"></path></svg>`;
      return `<section class="pscene" data-pscene data-i="${i}" style="--pc:${t.pc};--pa:${t.pa};--ptx:${t.ptx};--pwc:${t.pwc}">
<div class="pscene-word" aria-hidden="true">${esc(bigWord(d.name))}</div>
<div class="pscene-ix">${String(i + 1).padStart(2, "0")}${s(p.eyebrow) ? ` · ${esc(p.eyebrow)}` : ""}</div>
<div class="pscene-pie">${img}</div>
<div class="pscene-float" aria-hidden="true">${floats.map((f) => `<span>${f}</span>`).join("")}</div>
<div class="pscene-info"><span class="pscene-cat">Spécialité n°${String(i + 1).padStart(2, "0")}</span><h3>${esc(d.name)}</h3>${s(d.description) ? `<p>${txt(d.description)}</p>` : ""}${chips ? `<div class="pscene-chips">${chips}</div>` : ""}<div class="pscene-row">${s(d.price) ? `<b class="pscene-price">${esc(d.price)}</b>` : ""}<button type="button" class="btn btn-primary imenu-add" data-name="${esc(d.name)}" data-price="${esc(d.price)}">${esc(label)}</button></div></div>
${wave}
</section>`;
    }).join("");
    return `<div class="pscenes" data-imenu${c.f("dishes")}>${scenes}</div>${ORDER_DRAWER}`;
  }

  const head = (s(p.title) || s(p.eyebrow) || s(p.subtitle)) ? `<div class="wrap imenu-head">${c.head(p)}</div>` : "";
  const plate = dishes.length
    ? dishes.map((d, i) => c.img(d.image, d.imageAlt || d.name, `imenu-dish${i === 0 ? " is-on" : ""}`, "Photo du plat", "")).join("")
    : c.img("", "", "imenu-dish is-on", "Photo du plat", "");
  const items = dishes.map((d, i) => `<article class="imenu-item"${i === 0 ? ' data-active="1"' : ""} data-i="${i}"><span class="imenu-n">${String(i + 1).padStart(2, "0")}</span><h3>${esc(d.name)}</h3>${s(d.description) ? `<p>${txt(d.description)}</p>` : ""}<div class="imenu-row">${s(d.price) ? `<b class="imenu-price">${esc(d.price)}</b>` : "<span></span>"}<button type="button" class="btn btn-primary btn-sm imenu-add" data-name="${esc(d.name)}" data-price="${esc(d.price)}">${esc(label)}</button></div></article>`).join("");
  const note = s(p.note) ? `<p class="note imenu-note"${c.f("note")}>${txt(p.note)}</p>` : "";
  return `${head}<div class="wrap"><div class="imenu" data-imenu><div class="imenu-stage"><div class="imenu-plate">${plate}</div></div><div class="imenu-list"${c.f("dishes")}>${items}</div></div>${note}</div>
${ORDER_DRAWER}`;
};

const journey: Renderer = (c, p) => {
  const steps = arr(p.steps);
  const head = (s(p.title) || s(p.eyebrow) || s(p.intro)) ? `<div class="wrap jrny-head">${c.head(p)}</div>` : "";
  const imgs = steps.length
    ? steps.map((x, i) => c.img(x.image, x.imageAlt || x.title, `jrny-img${i === 0 ? " is-on" : ""}`, "Image de l'étape (ex. avant / pendant / après)", "")).join("")
    : c.img("", "", "jrny-img is-on", "Image de l'étape", "");
  const total = String(steps.length || 1).padStart(2, "0");
  const cards = steps.map((x, i) => `<div class="jrny-step"${i === 0 ? ' data-active="1"' : ""} data-i="${i}"><div class="jrny-card"><span class="jrny-n">${String(i + 1).padStart(2, "0")}</span><h3>${esc(x.title)}</h3>${s(x.text) ? `<p>${txt(x.text)}</p>` : ""}</div></div>`).join("");
  return `${head}<div class="wrap"><div class="jrny" data-journey><div class="jrny-visual"><div class="jrny-stage">${imgs}<div class="jrny-badge"><b class="jrny-badge-n">01</b><span class="jrny-badge-t">/ ${total}</span></div></div></div><div class="jrny-steps"${c.f("steps")}>${cards}</div></div></div>`;
};

const RENDERERS: Record<string, Renderer> = { hero, about, services, pricing, menu, gallery, showcase, features, stats, testimonials, team, hours, contact, cta, faq, booking, quote, zone, compare, image, text, custom, product3d, immersivemenu, journey };

/** Luminance perçue d'une couleur hex (#rgb ou #rrggbb), entre 0 (noir) et 1 (blanc). */
export function luminance(hex: string): number {
  let h = hex.replace("#", "").trim();
  if (h.length === 3) h = h.split("").map((x) => x + x).join("");
  if (h.length < 6) return 1;
  const r = parseInt(h.slice(0, 2), 16), g = parseInt(h.slice(2, 4), 16), b = parseInt(h.slice(4, 6), 16);
  if ([r, g, b].some(Number.isNaN)) return 1;
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255;
}
/** Choisit un texte lisible sur un fond donné : le texte foncé du thème sur fond clair, sinon le fond clair du thème. */
function readableOn(bg: string, colors: { text: string; bg: string }): string {
  return luminance(bg) > 0.6 ? colors.text : colors.bg;
}

function renderSection(c: Ctx, sec: Section): string {
  if (sec.hidden && c.o.mode !== "editor") return "";
  const r = RENDERERS[sec.type];
  if (!r) return "";
  const variant = sec.variant || "";
  const inner = r(c, obj(sec.props), variant, sec);
  if (!inner) return "";
  const anchor = s(obj(sec.props).anchor) || (sec.type === "contact" ? "contact" : sec.type === "booking" ? "reservation" : sec.type === "quote" ? "devis" : sec.type === "menu" ? "carte" : sec.type);
  const toneClass = sec.bg ? " tone-band" : sec.tone && sec.tone !== "default" ? ` tone-${sec.tone}` : "";
  let style = "";
  if (sec.bg) {
    const fg = sec.fg || readableOn(sec.bg, c.doc.theme.colors);
    style = ` style="background:${esc(sec.bg)};color:${esc(fg)};--band:${esc(sec.bg)};--fg:${esc(fg)}"`;
  }
  const ed = c.editor ? ` data-section-id="${esc(sec.id)}" data-section-type="${esc(sec.type)}"${sec.hidden ? ' data-hidden="1"' : ""}` : "";
  return `<section id="${esc(anchor)}" class="sec sec-${sec.type} v-${esc(variant || "default")}${toneClass} reveal"${style}${ed}>${inner}</section>`;
}

/* ------------------------------------------------------------------ layout */

function header(c: Ctx): string {
  const d = c.doc;
  const pages = d.pages.filter((p) => p.inNav !== false);
  const logo = d.nav.logo ? c.img(d.nav.logo, d.meta.businessName, "logo-img") : `<span class="logo-txt">${esc(d.nav.logoText || d.meta.businessName)}</span>`;
  const links = pages.length > 1 ? pages.map((p) => `<a href="${esc(c.o.pageHref(p.slug))}"${p.id === c.page.id ? ' aria-current="page"' : ""}>${esc(p.title)}</a>`).join("") : "";
  const cta = d.nav.cta && d.nav.cta.label ? `<a class="btn btn-primary btn-sm" href="${c.href(d.nav.cta.href)}">${esc(d.nav.cta.label)}</a>` : d.meta.phone ? `<a class="btn btn-primary btn-sm" href="${phoneHref(d.meta.phone)}">${icon("phone", 16)}<span>${esc(d.meta.phone)}</span></a>` : "";
  const lang = c.o.lang;
  const langSw = lang ? `<div class="lang-sw">${lang.current === "fr" ? `<span>FR</span><a href="${esc(lang.altHref(c.page.slug))}" hreflang="nl">NL</a>` : `<a href="${esc(lang.altHref(c.page.slug))}" hreflang="fr">FR</a><span>NL</span>`}</div>` : "";
  return `<header class="site-h h-${d.theme.headerStyle}"><div class="wrap h-in"><a class="logo" href="${esc(c.o.pageHref(""))}">${logo}</a>${links ? `<nav class="nav" id="nav">${links}</nav>` : ""}<div class="h-act">${langSw}${cta}${links ? `<button class="burger" aria-label="Menu" aria-expanded="false" aria-controls="nav" data-burger>${icon("menu")}</button>` : ""}</div></div></header>`;
}

function footer(c: Ctx): string {
  const d = c.doc;
  const socials = Object.entries(d.meta.socials || {}).filter(([, v]) => v && /^https?:\/\//.test(v));
  const year = new Date().getFullYear();
  const showContact = d.footer.showContact !== false;
  const contactPage = d.pages.find((p) => p.slug === "contact");
  const contactCol = showContact
    ? contactInfo(c)
    : `${d.meta.city ? `<p class="muted">${esc(d.meta.city)}</p>` : ""}${contactPage ? `<a class="btn btn-ghost btn-sm" href="${esc(c.o.pageHref("contact"))}">Nous contacter</a>` : ""}`;
  return `<footer class="site-f"><div class="wrap f-grid">
<div><p class="logo-txt">${esc(d.meta.businessName)}</p>${d.footer.cta && s(d.footer.cta.label).trim() ? `<p class="f-cta"><a class="btn btn-primary btn-sm" href="${c.href(d.footer.cta.href)}">${esc(d.footer.cta.label)}</a></p>` : d.footer.text ? `<p class="muted">${txt(d.footer.text)}</p>` : d.meta.tagline ? `<p class="muted">${esc(d.meta.tagline)}</p>` : ""}</div>
<div>${contactCol}</div>
<div>${d.footer.showHours && d.meta.hours.length ? hoursTable(c) : ""}${socials.length ? `<p class="socials">${socials.map(([k, v]) => `<a href="${safeHref(v)}" target="_blank" rel="noopener">${esc(k.charAt(0).toUpperCase() + k.slice(1))}</a>`).join("")}</p>` : ""}</div>
</div><div class="wrap f-bottom"><span>© ${year} ${esc(d.meta.businessName)}</span><span>${d.pages.filter((p) => !p.inNav && p.slug).map((p) => `<a href="${esc(c.o.pageHref(p.slug))}">${esc(p.title)}</a>`).join(" · ")}</span></div></footer>`;
}

function floating(c: Ctx): string {
  const m = c.doc.meta;
  const out: string[] = [];
  if (c.doc.floating.whatsapp && (m.whatsapp || m.phone)) out.push(`<a class="fab fab-wa" href="${waHref(m.whatsapp || m.phone)}" target="_blank" rel="noopener" aria-label="WhatsApp">${icon("whatsapp", 22)}</a>`);
  if (c.doc.floating.call && m.phone) out.push(`<a class="fab fab-call" href="${phoneHref(m.phone)}" aria-label="Appeler">${icon("phone", 22)}</a>`);
  return out.length ? `<div class="fabs">${out.join("")}</div>` : "";
}

function jsonLd(c: Ctx): string {
  if (c.page.slug !== "") return "";
  const m = c.doc.meta;
  const ld: R = {
    "@context": "https://schema.org",
    "@type": m.schemaType || "LocalBusiness",
    name: m.businessName,
    ...(m.tagline ? { description: m.tagline } : {}),
    ...(m.phone ? { telephone: m.phone } : {}),
    ...(m.email ? { email: m.email } : {}),
    ...(m.siteUrl || c.o.canonicalBase ? { url: m.siteUrl || c.o.canonicalBase } : {}),
    ...(m.address || m.city ? { address: { "@type": "PostalAddress", streetAddress: m.address, postalCode: m.postalCode, addressLocality: m.city, addressCountry: "FR" } } : {}),
    ...(m.areaServed.length ? { areaServed: m.areaServed } : {}),
    ...(m.hours.length ? { openingHours: m.hours.map((h) => `${h.day} ${h.hours}`) } : {}),
  };
  const same = Object.values(m.socials || {}).filter((v) => /^https?:\/\//.test(v));
  if (same.length) ld.sameAs = same;
  return `<script type="application/ld+json">${JSON.stringify(ld).replace(/</g, "\\u003c")}</script>`;
}

/* ------------------------------------------------------------------ CSS */

const RADIUS: Record<Theme["radius"], string> = { none: "0px", sm: "4px", md: "10px", lg: "18px", full: "28px" };

function fontFamily(name: string, fallback: string) {
  return `'${name.replace(/'/g, "")}', ${fallback}`;
}
const SERIFS = ["Playfair Display", "Cormorant Garamond", "DM Serif Display", "Fraunces", "Libre Baskerville", "Lora", "EB Garamond", "Instrument Serif", "Bodoni Moda", "Merriweather"];

export function fontsLink(t: Theme): string {
  const fams = Array.from(new Set([t.fonts.heading, t.fonts.body]))
    .map((f) => `family=${encodeURIComponent(f).replace(/%20/g, "+")}:wght@300;400;500;600;700;800`)
    .join("&");
  return `<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin><link rel="stylesheet" href="https://fonts.googleapis.com/css2?${fams}&display=swap">`;
}

export function themeCss(t: Theme): string {
  const c = t.colors;
  const headingFallback = SERIFS.includes(t.fonts.heading) ? "Georgia, serif" : "system-ui, sans-serif";
  const sp = t.density === "compact" ? "clamp(48px,7vw,80px)" : t.density === "airy" ? "clamp(80px,12vw,160px)" : "clamp(64px,9vw,120px)";
  const btnR = t.buttonStyle === "pill" ? "999px" : RADIUS[t.radius];
  const st = STYLE_CSS[t.style] ?? "";
  return `:root{color-scheme:light only;--bg:${c.bg};--surface:${c.surface};--text:${c.text};--muted:${c.muted};--primary:${c.primary};--on-primary:${c.onPrimary};--accent:${c.accent};--border:${c.border};--r:${RADIUS[t.radius]};--btn-r:${btnR};--fh:${fontFamily(t.fonts.heading, headingFallback)};--fb:${fontFamily(t.fonts.body, "system-ui, sans-serif")};--sp:${sp};--hw:700;--ht:none;--hls:-0.02em;--wrap:1180px}
${BASE_CSS}
${t.buttonStyle === "outline" ? ".btn-primary{background:transparent;color:var(--primary);border-color:var(--primary)}.btn-primary:hover{background:var(--primary);color:var(--on-primary)}" : ""}
${st}
${t.animations ? ".anim .reveal{opacity:0;transform:translateY(18px);transition:opacity .7s ease,transform .7s ease}.anim .reveal.in{opacity:1;transform:none}@media (prefers-reduced-motion:reduce){.anim .reveal{opacity:1;transform:none;transition:none}}" : ""}`;
}

const BASE_CSS = `*,*::before,*::after{box-sizing:border-box}html{scroll-behavior:smooth;-webkit-text-size-adjust:100%}body{margin:0;background:var(--bg);color:var(--text);font-family:var(--fb);font-size:17px;line-height:1.65;-webkit-font-smoothing:antialiased}
img{max-width:100%;display:block}a{color:inherit}h1,h2,h3{font-family:var(--fh);font-weight:var(--hw);text-transform:var(--ht);letter-spacing:var(--hls);line-height:1.08;margin:0 0 .5em}
h1{font-size:clamp(2.4rem,6vw,4.6rem)}h2{font-size:clamp(1.9rem,4vw,3rem)}h3{font-size:1.2rem;line-height:1.3;letter-spacing:-.01em}p{margin:0 0 1em}
.wrap{width:100%;max-width:var(--wrap);margin:0 auto;padding:0 clamp(18px,4vw,40px)}.narrow{max-width:820px}.center{text-align:center}.center .actions{justify-content:center}.muted{color:var(--muted)}.small{font-size:.9rem}
.sec{padding:var(--sp) 0;position:relative}.tone-surface{background:var(--surface)}.tone-primary{background:var(--primary);color:var(--on-primary)}.tone-primary .muted,.tone-primary .lead,.tone-primary .eyebrow{color:inherit;opacity:.85}.tone-primary .btn-primary{background:var(--on-primary);color:var(--primary);border-color:var(--on-primary)}
.tone-dark{background:var(--text);color:var(--bg)}.tone-dark .muted,.tone-dark .lead{color:inherit;opacity:.75}.tone-dark .card{background:color-mix(in srgb,var(--bg) 7%,transparent);border-color:color-mix(in srgb,var(--bg) 15%,transparent)}.tone-dark .card p{color:inherit;opacity:.8}
.tone-band .muted,.tone-band .lead,.tone-band .eyebrow,.tone-band .show-card p{color:inherit;opacity:.85}.tone-band .show-n{color:inherit}.tone-band .btn-primary{background:var(--fg);color:var(--band);border-color:var(--fg)}.tone-band .btn-primary:hover{opacity:.9}.tone-band .btn-ghost{background:transparent;border-color:var(--fg);color:var(--fg)}.tone-band .btn-ghost:hover{background:color-mix(in srgb,var(--fg) 14%,transparent)}.tone-band .stats div,.tone-band .svc-num li{border-color:color-mix(in srgb,currentColor 45%,transparent)}.tone-band .num,.tone-band .feat svg,.tone-band .band svg,.tone-band .cinfo svg,.tone-band .badges svg,.tone-band .cols svg{color:inherit}
.tone-band .card{background:color-mix(in srgb,var(--bg) 84%,#fff);border-color:color-mix(in srgb,#000 8%,transparent);color:var(--text)}.tone-band .card h3{color:var(--text)}.tone-band .card p,.tone-band .card .muted{color:var(--muted);opacity:1}.tone-band .chips li,.tone-band .form-card{background:color-mix(in srgb,var(--bg) 84%,#fff);color:var(--text)}
.eyebrow{font-size:.78rem;font-weight:600;letter-spacing:.14em;text-transform:uppercase;color:var(--accent);margin-bottom:1rem}.lead{font-size:clamp(1.05rem,1.6vw,1.25rem);color:var(--muted);max-width:60ch}.center .lead{margin-left:auto;margin-right:auto}
.sh{margin-bottom:clamp(28px,4vw,52px);max-width:720px}.center .sh,.sh.center{margin-left:auto;margin-right:auto}
.btn{display:inline-flex;align-items:center;gap:.5em;padding:.9em 1.5em;border-radius:var(--btn-r);font-weight:600;font-size:.98rem;text-decoration:none;border:1.5px solid transparent;cursor:pointer;transition:transform .2s,background .2s,color .2s,box-shadow .2s;font-family:var(--fb);line-height:1.2}
.btn:hover{transform:translateY(-1px)}.btn-primary{background:var(--primary);color:var(--on-primary);border-color:var(--primary)}.btn-ghost{background:transparent;border-color:currentColor;color:inherit}.btn-sm{padding:.6em 1.05em;font-size:.9rem}
.actions{display:flex;flex-wrap:wrap;gap:12px;margin-top:1.8rem}
.site-h{position:sticky;top:0;z-index:50;background:color-mix(in srgb,var(--bg) 88%,transparent);backdrop-filter:saturate(1.4) blur(12px);border-bottom:1px solid var(--border)}
.h-in{display:flex;align-items:center;gap:24px;height:72px}.logo{text-decoration:none;display:flex;align-items:center;margin-right:auto;min-width:0}
.lang-sw{display:inline-flex;align-items:center;gap:7px;font-size:.82rem;font-weight:700;letter-spacing:.02em}.lang-sw a{text-decoration:none;color:inherit;opacity:.5}.lang-sw a:hover{opacity:1}.lang-sw span{color:var(--primary)}.logo-txt{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.logo-img{height:44px;width:auto}.logo-txt{font-family:var(--fh);font-weight:700;font-size:1.25rem;letter-spacing:-.01em}
.nav{display:flex;gap:26px}.nav a{text-decoration:none;font-size:.95rem;color:var(--muted);transition:color .2s}.nav a:hover,.nav a[aria-current]{color:var(--text)}.h-act{display:flex;align-items:center;gap:10px}
.burger{display:none;background:none;border:0;color:inherit;padding:8px;cursor:pointer}
.site-h.h-dark{background:#0f0f11;color:#fff;border-bottom-color:#26262b}.h-dark .nav a{color:rgba(255,255,255,.7)}.h-dark .nav a:hover,.h-dark .nav a[aria-current]{color:#fff}.h-dark .logo-txt{color:#fff}
@media (max-width:860px){.h-dark .nav{background:#0f0f11;border-bottom-color:#26262b}.h-dark .nav a{border-bottom-color:#26262b}}
.h-centered .h-in{flex-wrap:wrap;height:auto;padding-top:14px;padding-bottom:14px;justify-content:center}.h-centered .logo{margin:0 auto;width:100%;justify-content:center}
@media (max-width:860px){.burger{display:inline-flex}.nav{display:none;position:absolute;left:0;right:0;top:100%;flex-direction:column;gap:0;background:var(--bg);border-bottom:1px solid var(--border);padding:8px clamp(18px,4vw,40px) 18px}.nav.open{display:flex}.nav a{padding:12px 0;border-bottom:1px solid var(--border);font-size:1.05rem}.h-act .btn span{display:none}.h-act .btn-sm{padding:.55em .85em;font-size:.8rem}.logo-txt{font-size:1.08rem}.h-in{gap:12px}.h-centered .logo{width:auto;margin-right:auto}.h-centered .h-in{flex-wrap:nowrap}}
.split{display:grid;grid-template-columns:1fr 1fr;gap:clamp(32px,6vw,88px);align-items:center}.split-rev>:first-child{order:0}
@media (max-width:860px){.split{grid-template-columns:1fr}}
.hero-media,.media,.media-wide{border-radius:var(--r);overflow:hidden;aspect-ratio:4/5;background:var(--surface)}.hero-media.wide,.media-wide{aspect-ratio:16/7;margin-top:clamp(32px,5vw,64px)}.hero-media.tall{aspect-ratio:3/4}.media{aspect-ratio:5/4}
.about-full{max-width:460px;margin:clamp(24px,4vw,44px) auto 0}.about-full-col{max-width:100%;margin:0;align-self:center}.about-full-img{width:100%;height:auto;border-radius:var(--r);display:block}.about-full .ph{min-height:320px;border-radius:var(--r)}
.cover{width:100%;height:100%;object-fit:cover}.r43{aspect-ratio:4/3;height:auto}.r34{aspect-ratio:3/4;height:auto}
.sec-hero{padding-top:clamp(48px,8vw,110px)}.badges{list-style:none;padding:0;margin:1.8rem 0 0;display:flex;flex-wrap:wrap;gap:10px 22px;font-size:.92rem;color:var(--muted)}.badges li{display:flex;align-items:center;gap:6px}.badges svg{color:var(--accent)}
.v-fullbleed{min-height:min(88vh,820px);display:flex;align-items:flex-end;padding:0;color:#fff}.hero-bg{position:absolute;inset:0}.hero-bg .ph,.hero-bg img{width:100%;height:100%}.hero-shade{position:absolute;inset:0;background:linear-gradient(180deg,rgba(0,0,0,.15),rgba(0,0,0,.65))}
.hero-inner{position:relative;padding-top:120px;padding-bottom:clamp(48px,8vw,96px)}.v-fullbleed .lead,.v-fullbleed .badges{color:rgba(255,255,255,.85)}.v-fullbleed .btn-ghost{color:#fff}.v-fullbleed .hero-copy{max-width:760px}
.hero-ed{display:grid;grid-template-columns:1.25fr .75fr;gap:clamp(32px,5vw,72px);align-items:end}.hero-ed h1{font-size:clamp(2.8rem,7.5vw,6rem)}@media (max-width:860px){.hero-ed{grid-template-columns:1fr}}
.v-minimal h1{font-size:clamp(2.2rem,5vw,3.8rem)}
.grid{display:grid;gap:clamp(16px,2.4vw,28px)}.g2{grid-template-columns:repeat(2,1fr)}.g3{grid-template-columns:repeat(3,1fr)}.g4{grid-template-columns:repeat(4,1fr)}
@media (max-width:980px){.g3,.g4{grid-template-columns:repeat(2,1fr)}}@media (max-width:620px){.g2,.g3,.g4{grid-template-columns:1fr}}
.card{background:var(--surface);border:1px solid var(--border);border-radius:var(--r);padding:clamp(22px,2.6vw,32px)}.card p{color:var(--muted);margin:0}.card h3{margin-bottom:.4em}.card-img{padding:0;overflow:hidden}.card-b{padding:22px 24px 26px}
.ico{display:inline-flex;width:46px;height:46px;border-radius:calc(var(--r) * .8);align-items:center;justify-content:center;background:color-mix(in srgb,var(--primary) 12%,transparent);color:var(--primary);margin-bottom:18px}
.price{display:inline-block;margin-top:14px;font-weight:700;color:var(--primary);font-family:var(--fh)}
.svc-list{list-style:none;margin:0;padding:0;border-top:1px solid var(--border)}.svc-list li{display:flex;justify-content:space-between;gap:24px;padding:22px 0;border-bottom:1px solid var(--border);align-items:baseline}.svc-list h3{margin:0 0 .2em}.svc-list p{margin:0;color:var(--muted)}.svc-list .price{margin:0;white-space:nowrap}
.svc-num{list-style:none;padding:0;margin:0;display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:clamp(20px,3vw,40px)}.svc-num li{border-top:2px solid var(--text);padding-top:20px}.svc-num .num{font-family:var(--fh);font-size:.9rem;color:var(--accent);font-weight:700;display:block;margin-bottom:14px}.svc-num p{color:var(--muted)}
.plist{list-style:none;margin:0;padding:0}.plist li{display:flex;align-items:baseline;gap:12px;padding:12px 0;border-bottom:1px dashed var(--border)}.plist li span{display:flex;flex-direction:column}.plist small{color:var(--muted);font-size:.85rem}.plist i{flex:1;border-bottom:1px dotted var(--border);transform:translateY(-4px)}.plist b{white-space:nowrap;font-family:var(--fh)}.card .plist i{display:none}.card .plist li{justify-content:space-between}
.pgroup+.pgroup{margin-top:40px}.note{margin-top:28px;font-size:.88rem;color:var(--muted)}
.mtabs{display:flex;flex-wrap:wrap;gap:8px;margin-bottom:36px}.center .mtabs{justify-content:center}.mtabs a{padding:8px 16px;border:1px solid var(--border);border-radius:999px;text-decoration:none;font-size:.9rem}.mtabs a:hover{border-color:var(--text)}
.mblock+.mblock{margin-top:48px}.menu-2{display:grid;grid-template-columns:1fr 1fr;gap:48px 64px}.menu-2 .mblock+.mblock{margin-top:0}@media (max-width:860px){.menu-2{grid-template-columns:1fr}}
.mcat{font-size:1.5rem;padding-bottom:12px;border-bottom:1px solid var(--text);margin-bottom:8px}.menu{list-style:none;padding:0;margin:0}.menu li{padding:14px 0;border-bottom:1px solid var(--border)}.mi-h{display:flex;align-items:baseline;gap:10px}.mi-n{font-weight:600}.mi-h i{flex:1;border-bottom:1px dotted var(--muted);opacity:.5}.mi-h b{font-family:var(--fh)}.menu p{margin:.25em 0 0;color:var(--muted);font-size:.93rem}
.tags{display:flex;gap:6px;flex-wrap:wrap}.tags span{font-size:.72rem;padding:2px 8px;border-radius:999px;background:color-mix(in srgb,var(--accent) 14%,transparent);color:var(--text)}
.gallery{display:grid;grid-template-columns:repeat(3,1fr);gap:12px}.gallery figure{margin:0;aspect-ratio:1;overflow:hidden;border-radius:var(--r)}.gallery figure:nth-child(5n+1){grid-column:span 2;grid-row:span 2}.gallery img,.gallery .ph{transition:transform .6s}.gallery figure:hover img{transform:scale(1.04)}
@media (max-width:620px){.gallery{grid-template-columns:1fr 1fr}.gallery figure:nth-child(5n+1){grid-column:span 2;grid-row:auto}}
figcaption{font-size:.88rem;color:var(--muted);margin-top:8px}.masonry{columns:3 260px;column-gap:14px}.masonry figure{margin:0 0 14px;break-inside:avoid;border-radius:var(--r);overflow:hidden}.masonry .ph{aspect-ratio:4/5}
.carousel{display:flex;gap:16px;overflow-x:auto;scroll-snap-type:x mandatory;padding:0 clamp(18px,4vw,40px) 12px;scrollbar-width:thin}.carousel figure{flex:0 0 min(78vw,520px);margin:0;scroll-snap-align:start;aspect-ratio:4/3;border-radius:var(--r);overflow:hidden}
.feat svg{color:var(--accent);margin-bottom:14px}.feat p{color:var(--muted);margin:0}
.checks{list-style:none;padding:0;margin:0;display:grid;gap:18px}.checks li{display:flex;gap:14px}.checks svg{flex:none;color:var(--on-primary);background:var(--primary);border-radius:999px;padding:3px;width:24px;height:24px;margin-top:2px}.checks b{display:block}.checks span{color:var(--muted)}
.band{list-style:none;padding:0;margin:0;display:flex;flex-wrap:wrap;justify-content:space-between;gap:20px 32px}.band li{display:flex;align-items:center;gap:10px;font-weight:600}.band svg{color:var(--accent)}
.stats{display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:24px;margin:0}.stats div{border-left:2px solid var(--accent);padding-left:18px}.stats dt,.stats-inline dt{font-family:var(--fh);font-size:clamp(2rem,4vw,3rem);font-weight:700;line-height:1}.stats dd,.stats-inline dd{margin:.4em 0 0;color:var(--muted)}
.stats-inline{display:flex;flex-wrap:wrap;gap:36px;margin:2rem 0 0}.stats-inline dt{font-size:2rem}
.quote blockquote{margin:12px 0 18px;font-size:1.05rem}.quote figcaption{display:flex;flex-direction:column;margin:0;color:var(--text)}.quote figcaption span{color:var(--muted);font-size:.88rem}.stars{color:#E8A317;letter-spacing:2px}
.big-quote{font-family:var(--fh);font-size:clamp(1.5rem,3vw,2.3rem);line-height:1.3;margin:0 0 1.2rem;letter-spacing:-.01em}
.member{margin:0}.member .ph,.member img{border-radius:var(--r)}.member figcaption{display:flex;flex-direction:column;color:var(--text)}.member figcaption span{color:var(--muted)}
.hours{border-collapse:collapse;width:100%;max-width:460px}.center .hours{margin:0 auto}.hours th,.hours td{text-align:left;padding:10px 0;border-bottom:1px solid var(--border);font-weight:400}.hours th{font-weight:600;padding-right:24px}.hours td{text-align:right;color:var(--muted)}
.cinfo{list-style:none;padding:0;margin:1.5rem 0;display:grid;gap:12px}.cinfo li{display:flex;gap:12px;align-items:center}.cinfo svg{color:var(--accent);flex:none}.cinfo a{text-decoration:none}.cinfo a:hover{text-decoration:underline}
.map{margin-top:24px;border-radius:var(--r);overflow:hidden;border:1px solid var(--border);aspect-ratio:16/10}.map iframe{width:100%;height:100%;border:0}
.form{display:grid;gap:14px}.form label{display:grid;gap:6px;font-size:.88rem;font-weight:600}.form input,.form select,.form textarea{font:inherit;font-weight:400;padding:12px 14px;border-radius:calc(var(--r) * .7);border:1px solid var(--border);background:var(--bg);color:var(--text);width:100%}
.form input:focus,.form select:focus,.form textarea:focus{outline:2px solid var(--primary);outline-offset:1px}.form .row{display:grid;grid-template-columns:1fr 1fr;gap:14px}@media (max-width:620px){.form .row{grid-template-columns:1fr}}.form .btn{justify-self:start;margin-top:4px}.hp{position:absolute;left:-9999px}.form-msg{margin:0;font-size:.92rem}
.form-card{background:var(--surface)}.form-card h3{margin-bottom:18px}
.cta-band h2{margin-bottom:.4em}.cta-card{background:var(--primary);color:var(--on-primary);border-radius:var(--r);padding:clamp(32px,6vw,72px);display:grid;gap:12px;text-align:center;justify-items:center}.cta-card .lead{color:inherit;opacity:.85}.cta-card .btn-primary{background:var(--on-primary);color:var(--primary);border-color:var(--on-primary)}
.cta-split{display:flex;justify-content:space-between;align-items:center;gap:32px;flex-wrap:wrap;border-top:1px solid var(--border);border-bottom:1px solid var(--border);padding:clamp(28px,4vw,48px) 0}.cta-split .actions{margin:0}.cta-split h2{margin:0}
.faq details{border-bottom:1px solid var(--border);padding:4px 0}.faq summary{cursor:pointer;list-style:none;padding:18px 36px 18px 0;font-weight:600;position:relative;font-size:1.05rem}.faq summary::-webkit-details-marker{display:none}.faq summary::after{content:"+";position:absolute;right:4px;top:12px;font-size:1.5rem;font-weight:300;transition:transform .2s}.faq details[open] summary::after{transform:rotate(45deg)}.faq details div{color:var(--muted);padding-bottom:12px}
.chips{list-style:none;padding:0;margin:0;display:flex;flex-wrap:wrap;gap:8px}.chips li{padding:8px 16px;border:1px solid var(--border);border-radius:999px;font-size:.92rem;background:var(--surface)}.cols{list-style:none;padding:0;margin:0;columns:2 180px;gap:24px}.cols li{display:flex;gap:8px;align-items:center;padding:6px 0}.cols svg{color:var(--accent)}
.prose p{color:inherit}.prose{font-size:1.05rem}
.site-f{border-top:1px solid var(--border);padding:64px 0 24px;font-size:.94rem;background:var(--surface)}.f-grid{display:grid;grid-template-columns:1.2fr 1fr 1fr;gap:40px}.f-grid .cinfo{margin:0}.f-cta{margin:16px 0 0}@media (max-width:860px){.f-grid{grid-template-columns:1fr}}.f-bottom{display:flex;justify-content:space-between;gap:16px;flex-wrap:wrap;margin-top:48px;padding-top:20px;border-top:1px solid var(--border);color:var(--muted);font-size:.85rem}.socials{display:flex;gap:16px;margin-top:20px}
.fabs{position:fixed;right:18px;bottom:18px;display:flex;flex-direction:column;gap:10px;z-index:60}.fab{width:54px;height:54px;border-radius:999px;display:flex;align-items:center;justify-content:center;color:#fff;box-shadow:0 8px 24px rgba(0,0,0,.18)}.fab-call{background:var(--primary);color:var(--on-primary)}.fab-wa{background:#25D366}@media (min-width:861px){.fab-call{display:none}}
.ph{background:linear-gradient(135deg,color-mix(in srgb,var(--primary) 22%,var(--surface)),color-mix(in srgb,var(--accent) 18%,var(--surface)));width:100%;height:100%;min-height:120px;display:flex;align-items:center;justify-content:center}
.ph-edit span{display:flex;flex-direction:column;align-items:center;gap:4px;font:600 13px/1.3 system-ui;color:var(--text);opacity:.65;text-align:center;padding:12px}.ph-edit small{font-weight:400}.hero-bg .ph-edit{align-items:flex-start;justify-content:flex-end}.hero-bg .ph-edit span{margin:96px 20px 0 0;align-items:flex-end;color:#fff;opacity:.7}
.ph-note{border:1px dashed var(--border);border-radius:var(--r);padding:20px;color:var(--muted);font-size:.92rem;background:var(--surface)}
.ba-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(300px,1fr));gap:clamp(16px,3vw,28px);margin-top:clamp(20px,3vw,36px)}
.ba{position:relative;aspect-ratio:4/3;border-radius:var(--r);overflow:hidden;background:var(--surface);margin:0;touch-action:pan-y}
.ba-after,.ba-before{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;display:block}
.ba-before{clip-path:inset(0 calc(100% - var(--pos,50%)) 0 0)}
.ba-tag{position:absolute;top:10px;padding:3px 11px;border-radius:999px;background:rgba(0,0,0,.55);color:#fff;font-size:.72rem;font-weight:700;letter-spacing:.03em;pointer-events:none;z-index:3}
.ba-tag-b{left:10px}.ba-tag-a{right:10px}
.ba-div{position:absolute;top:0;bottom:0;left:var(--pos,50%);width:2px;background:#fff;transform:translateX(-50%);pointer-events:none;z-index:4;box-shadow:0 0 0 1px rgba(0,0,0,.12)}
.ba-grip{position:absolute;top:50%;left:50%;transform:translate(-50%,-50%);width:40px;height:40px;border-radius:999px;background:#fff;box-shadow:0 2px 12px rgba(0,0,0,.35);display:flex;align-items:center;justify-content:center;font-size:17px;color:var(--text)}
.ba-grip::before{content:"\\2194"}
.ba-range{position:absolute;inset:0;width:100%;height:100%;margin:0;opacity:0;cursor:ew-resize;-webkit-appearance:none;appearance:none;background:transparent;z-index:5}
.ba-range::-webkit-slider-thumb{-webkit-appearance:none;width:46px;height:100%}
.ba-range::-moz-range-thumb{width:46px;height:100%;border:0;background:transparent}
.ba-item{margin:0}.ba-cap{margin-top:12px;text-align:center;font-family:var(--fh);font-weight:700;font-size:1.05rem;color:var(--text);line-height:1.2}
.big-img{margin:0}.big-img-el{width:100%;height:auto;display:block;border-radius:var(--r)}.big-full{border-radius:0}.big-full .big-img-el{border-radius:0}.big-cap{margin-top:10px;text-align:center;color:var(--muted);font-size:.9rem}.big-img .ph{min-height:320px;border-radius:var(--r)}
.sec-showcase{padding-bottom:0}.show-head{margin-bottom:clamp(16px,3vw,36px)}
.show{display:grid;grid-template-columns:1fr 1fr;gap:clamp(24px,5vw,80px);align-items:start}
.show-visual{position:relative;height:100%}
.show-stage{position:sticky;top:12vh;height:76vh;border-radius:var(--r);overflow:hidden;background:var(--surface)}
.show-img{width:100%;height:100%;object-fit:cover;transition:transform .7s cubic-bezier(.22,.61,.36,1);transform-origin:50% 50%;will-change:transform}
.show-steps{display:flex;flex-direction:column}
.show-step{min-height:72vh;display:flex;align-items:center}.show-step:last-child{min-height:56vh}
.show-card{transition:opacity .45s ease,transform .45s ease;opacity:.3;transform:translateY(8px)}
.show-step[data-active] .show-card{opacity:1;transform:none}
.show-n{font-family:var(--fh);font-weight:700;color:var(--accent);font-size:.85rem;letter-spacing:.12em;display:block;margin-bottom:.5rem}
.show-card h3{font-size:clamp(1.5rem,2.6vw,2.3rem);margin:0 0 .4em}.show-card p{color:var(--muted);font-size:1.05rem;max-width:46ch;margin:0}
@media (max-width:980px) and (min-width:701px){.show,.show-stack{gap:clamp(20px,3vw,40px)}.show-stage{top:10vh;height:72vh}.show-card h3{font-size:clamp(1.3rem,2.2vw,1.9rem)}}
@media (max-width:700px){.show,.show-stack{display:block;gap:0}
.show-visual{position:sticky;top:0;height:50vh;z-index:0}.show-stage{position:relative;top:0;height:50vh;border-radius:0}
.show-steps{position:relative;z-index:2;margin-top:-50vh}
.show-step{min-height:84vh;align-items:center;padding:0 16px}.show-step:last-child{min-height:84vh}
.show-card{opacity:.3;background:color-mix(in srgb,var(--bg) 92%,transparent);border:1px solid var(--border);border-radius:16px;padding:16px 18px;box-shadow:0 14px 36px -14px rgba(0,0,0,.35)}
.show-step[data-active] .show-card{opacity:1;transform:none}.show-card p{color:var(--muted)}}
@media (prefers-reduced-motion:reduce){.show-img{transition:none}.show-card{opacity:1;transform:none}}
.imenu-head{margin-bottom:clamp(16px,3vw,40px)}
.imenu{display:grid;grid-template-columns:1fr 1fr;gap:clamp(24px,5vw,72px);align-items:start}
.imenu-stage{position:sticky;top:8vh;height:84vh;display:flex;align-items:center;justify-content:center}
.imenu-plate{position:relative;width:min(84%,560px);aspect-ratio:1}
.imenu-dish{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;border-radius:50%;opacity:0;transform:scale(.92);transition:opacity .6s ease,transform .6s ease;filter:drop-shadow(0 40px 60px rgba(0,0,0,.55));animation:imenu-spin 46s linear infinite;animation-play-state:paused}
.imenu-dish.is-on{opacity:1;transform:scale(1);animation-play-state:running}
.imenu-dish.ph{background:var(--surface)}
@keyframes imenu-spin{to{transform:rotate(360deg)}}
.imenu-list{display:flex;flex-direction:column}
.imenu-item{min-height:72vh;display:flex;flex-direction:column;justify-content:center;opacity:.32;transition:opacity .45s ease}
.imenu-item:last-child{min-height:60vh}
.imenu-item[data-active]{opacity:1}
.imenu-n{font-family:var(--fh);font-weight:700;color:var(--accent);font-size:.85rem;letter-spacing:.12em;margin-bottom:.6rem}
.imenu-item h3{font-size:clamp(1.8rem,3.4vw,3rem);margin:0 0 .3em;line-height:1.03}
.imenu-item>p{color:var(--muted);font-size:1.05rem;max-width:42ch;margin:0 0 1.3rem}
.imenu-row{display:flex;align-items:center;gap:18px;flex-wrap:wrap}
.imenu-price{font-family:var(--fh);font-size:1.3rem;color:var(--text)}
.imenu-order{position:fixed;right:clamp(12px,3vw,28px);bottom:clamp(12px,3vw,28px);z-index:60;width:min(92vw,340px)}
.imenu-order-c{background:color-mix(in srgb,var(--surface) 90%,#000);border:1px solid var(--border);border-radius:16px;padding:16px 18px;box-shadow:0 24px 60px -18px rgba(0,0,0,.7)}
.imenu-order-h{font-family:var(--fh);font-weight:700;margin-bottom:10px}
.imenu-order-list{list-style:none;margin:0 0 10px;padding:0;max-height:34vh;overflow:auto;display:flex;flex-direction:column;gap:6px}
.imenu-order-list li{display:flex;justify-content:space-between;gap:12px;font-size:.92rem;color:var(--muted)}
.imenu-order-list b{color:var(--text);font-weight:600;white-space:nowrap}
.imenu-order-f{display:flex;justify-content:space-between;align-items:baseline;border-top:1px solid var(--border);padding-top:10px;margin-bottom:12px;font-size:.95rem}
.imenu-total{font-family:var(--fh);font-size:1.25rem}
.imenu-confirm{width:100%}
.imenu-done{margin:10px 0 0;font-size:.85rem;color:var(--accent);text-align:center}
.imenu-note{text-align:center;margin-top:24px}
@media (max-width:700px){.imenu{display:block}.imenu-stage{position:sticky;top:0;height:44vh}.imenu-plate{width:min(68%,320px)}.imenu-list{margin-top:-4vh}.imenu-item{min-height:82vh;padding:0 2px}.imenu-item:last-child{min-height:82vh}}
@media (prefers-reduced-motion:reduce){.imenu-dish{animation:none}}
.pscenes{position:relative}
.pscene{position:relative;width:100vw;margin-left:calc(50% - 50vw);min-height:100vh;display:grid;place-items:center;overflow:hidden;background:var(--pc);color:var(--ptx)}
.pscene-word{position:absolute;top:50%;left:50%;transform:translate(-50%,-56%);font-family:var(--fh);font-weight:800;font-size:clamp(4rem,22vw,19rem);letter-spacing:-.03em;color:var(--pwc);white-space:nowrap;line-height:.8;z-index:0;text-transform:uppercase;pointer-events:none;user-select:none}
.pscene-ix{position:absolute;top:clamp(84px,13vh,150px);left:clamp(16px,6vw,90px);font-family:var(--fh);font-weight:700;font-size:clamp(.85rem,1.2vw,1.1rem);color:var(--pa);letter-spacing:.22em;z-index:3;text-transform:uppercase}
.pscene-pie{position:relative;z-index:1;width:min(76vw,600px);aspect-ratio:1;filter:drop-shadow(0 50px 70px rgba(0,0,0,.45));transform:scale(.82) rotate(-8deg);opacity:0;transition:transform 1s cubic-bezier(.2,.7,.2,1),opacity .8s ease}
.pscene.is-in .pscene-pie{transform:none;opacity:1}
.pscene-img{width:100%;height:100%;object-fit:contain;border-radius:50%;animation:imenu-spin 42s linear infinite}
.pscene-info{position:absolute;z-index:3;right:clamp(16px,6vw,90px);bottom:clamp(60px,12vh,120px);max-width:min(90vw,430px);text-align:right}
.pscene-cat{font-family:var(--fh);font-weight:700;letter-spacing:.2em;font-size:.72rem;text-transform:uppercase;color:var(--pa)}
.pscene-info h3{font-family:var(--fh);font-weight:800;font-size:clamp(1.7rem,3.1vw,2.7rem);margin:.25em 0 .3em;text-transform:uppercase;letter-spacing:-.01em;line-height:1}
.pscene-info p{font-size:1rem;opacity:.86;margin:0 0 1rem;line-height:1.45}
.pscene-chips{display:flex;gap:7px;flex-wrap:wrap;justify-content:flex-end;margin-bottom:1rem}
.pscene-chips span{border:1px solid color-mix(in srgb,var(--ptx) 40%,transparent);border-radius:999px;padding:3px 11px;font-size:.78rem}
.pscene-row{display:flex;align-items:center;gap:16px;justify-content:flex-end}
.pscene-price{font-family:var(--fh);font-size:1.5rem;font-weight:800}
.pscene .imenu-add{background:var(--pa);color:#1a1205;border:0}
.pscene-float{position:absolute;inset:0;z-index:2;pointer-events:none}
.pscene-wave{position:absolute;left:0;bottom:-1px;width:100%;height:clamp(44px,7vw,110px);z-index:5;pointer-events:none;display:block}
.pscene-float span{position:absolute;font-size:clamp(1.4rem,3vw,2.6rem);animation:pfloat 7s ease-in-out infinite;opacity:.92;filter:drop-shadow(0 6px 10px rgba(0,0,0,.3))}
.pscene-float span:nth-child(1){left:8%;top:22%;animation-delay:0s}
.pscene-float span:nth-child(2){right:12%;top:15%;animation-delay:.8s}
.pscene-float span:nth-child(3){left:13%;bottom:19%;animation-delay:1.6s}
.pscene-float span:nth-child(4){right:9%;bottom:27%;animation-delay:2.2s}
.pscene-float span:nth-child(5){left:47%;top:9%;animation-delay:1.1s}
.pscene-float span:nth-child(6){right:42%;bottom:11%;animation-delay:.4s}
@keyframes pfloat{0%,100%{transform:translateY(0) rotate(0)}50%{transform:translateY(-22px) rotate(12deg)}}
@media (max-width:700px){.pscene-info{right:16px;left:16px;bottom:9vh;text-align:center;max-width:none}.pscene-row,.pscene-chips{justify-content:center}.pscene-word{font-size:clamp(3.4rem,26vw,10rem)}.pscene-ix{left:16px;top:84px}}
@media (prefers-reduced-motion:reduce){.pscene-img{animation:none}.pscene-pie{transition:none;opacity:1;transform:none}.pscene-float span{animation:none}}
.jrny-head{margin-bottom:clamp(16px,3vw,40px)}
.jrny{display:grid;grid-template-columns:1fr 1fr;gap:clamp(24px,5vw,80px);align-items:start}
.jrny-visual{position:relative;height:100%}
.jrny-stage{position:sticky;top:10vh;height:78vh;border-radius:var(--r);overflow:hidden;background:var(--surface);box-shadow:0 30px 70px -30px rgba(0,0,0,.45)}
.jrny-img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;opacity:0;transform:scale(1.04);transition:opacity .7s ease,transform 1.2s ease;will-change:opacity}
.jrny-img.is-on{opacity:1;transform:scale(1)}
.jrny-badge{position:absolute;left:18px;bottom:18px;z-index:2;display:flex;align-items:baseline;gap:6px;background:color-mix(in srgb,var(--bg) 78%,transparent);border:1px solid var(--border);border-radius:999px;padding:7px 14px;font-family:var(--fh)}
.jrny-badge-n{font-size:1.1rem;color:var(--text)}
.jrny-badge-t{font-size:.85rem;color:var(--muted)}
.jrny-steps{display:flex;flex-direction:column}
.jrny-step{min-height:74vh;display:flex;align-items:center}.jrny-step:last-child{min-height:58vh}
.jrny-card{transition:opacity .45s ease,transform .45s ease;opacity:.32;transform:translateY(10px)}
.jrny-step[data-active] .jrny-card{opacity:1;transform:none}
.jrny-n{font-family:var(--fh);font-weight:700;color:var(--accent);font-size:.85rem;letter-spacing:.14em;display:block;margin-bottom:.6rem}
.jrny-card h3{font-size:clamp(1.5rem,2.8vw,2.4rem);margin:0 0 .35em;line-height:1.05}
.jrny-card p{color:var(--muted);font-size:1.06rem;max-width:44ch;margin:0}
@media (max-width:980px) and (min-width:701px){.jrny{gap:clamp(20px,3vw,40px)}.jrny-stage{top:9vh;height:72vh}}
@media (max-width:700px){.jrny{display:block}.jrny-visual{position:sticky;top:0;height:52vh;z-index:0}.jrny-stage{position:relative;top:0;height:52vh;border-radius:0}.jrny-steps{position:relative;z-index:2;margin-top:-52vh}.jrny-step{min-height:86vh;padding:0 16px}.jrny-step:last-child{min-height:86vh}.jrny-card{opacity:.32;background:color-mix(in srgb,var(--bg) 92%,transparent);border:1px solid var(--border);border-radius:16px;padding:16px 18px;box-shadow:0 14px 36px -14px rgba(0,0,0,.35)}.jrny-step[data-active] .jrny-card{opacity:1}}
@media (prefers-reduced-motion:reduce){.jrny-img{transition:opacity .2s linear;transform:none}.jrny-card{opacity:1;transform:none}}`;

const STYLE_CSS: Record<string, string> = {
  editorial: `:root{--hw:500;--hls:-0.025em}h1{font-weight:400}.eyebrow{color:var(--muted)}.sec+.sec:not([class*=tone-]){border-top:1px solid var(--border)}.card{background:transparent}.site-h{background:var(--bg)}`,
  bold: `:root{--hw:800;--ht:uppercase;--hls:-0.01em}h1{font-size:clamp(2.6rem,7vw,5.4rem);line-height:.98}h3{text-transform:none}.btn{text-transform:uppercase;letter-spacing:.06em;font-size:.88rem}.card{border-width:2px}.eyebrow{background:var(--accent);color:var(--on-primary);display:inline-block;padding:4px 10px;border-radius:2px}`,
  minimal: `:root{--hw:600;--hls:-0.03em}h1{font-size:clamp(2.2rem,5.4vw,4rem)}.card{background:transparent}.sec-hero .hero-media{aspect-ratio:1}`,
  luxury: `:root{--hw:400;--hls:0.01em}h1,h2{font-weight:400}h1{font-size:clamp(2.6rem,6.4vw,5rem);line-height:1.05}.eyebrow{letter-spacing:.32em;font-weight:500;font-size:.72rem}.nav a{text-transform:uppercase;letter-spacing:.18em;font-size:.76rem}.btn{text-transform:uppercase;letter-spacing:.18em;font-size:.76rem;font-weight:500;padding:1.1em 2em}.card{background:transparent;border-color:color-mix(in srgb,var(--accent) 40%,transparent)}.logo-txt{letter-spacing:.2em;text-transform:uppercase;font-weight:400;font-size:1.05rem}.svc-num li{border-top-width:1px;border-color:var(--accent)}.mcat{border-color:var(--accent);font-weight:400}`,
  industrial: `:root{--hw:800;--ht:uppercase;--hls:0}h1{font-size:clamp(2.4rem,6vw,4.6rem);line-height:1}.btn{text-transform:uppercase;letter-spacing:.04em;font-weight:700}.card{border-left:4px solid var(--primary)}.eyebrow{color:var(--primary)}.sec-hero::before{content:"";position:absolute;left:0;right:0;top:0;height:6px;background:repeating-linear-gradient(-45deg,var(--accent) 0 14px,var(--text) 14px 28px)}.ico{border-radius:0;background:var(--primary);color:var(--on-primary)}`,
  warm: `:root{--hw:700;--hls:-0.015em}.card{box-shadow:0 1px 2px rgba(0,0,0,.04),0 10px 30px -12px rgba(0,0,0,.12);border-color:transparent}.eyebrow{font-family:var(--fh);text-transform:none;letter-spacing:0;font-size:1.05rem;font-style:italic}`,
  fresh: `:root{--hw:700;--hls:-0.025em}.card{box-shadow:0 12px 40px -18px color-mix(in srgb,var(--primary) 45%,transparent);border-color:color-mix(in srgb,var(--primary) 10%,var(--border))}.sec-hero{background:radial-gradient(1000px 500px at 85% 0%,color-mix(in srgb,var(--primary) 12%,transparent),transparent)}`,
  playful: `:root{--hw:800;--hls:-0.03em}.card{border-width:2px;border-color:var(--text);box-shadow:5px 5px 0 var(--text)}.btn{box-shadow:3px 3px 0 var(--text)}.btn:hover{transform:translate(-1px,-1px);box-shadow:4px 4px 0 var(--text)}.eyebrow{color:var(--primary)}`,
  cinematic: `:root{--hw:800;--ht:uppercase;--hls:-0.02em}
h1{font-size:clamp(3rem,9vw,7rem);line-height:.92}h2{font-size:clamp(2.2rem,5.5vw,4.4rem);line-height:.96}h3{text-transform:none;font-weight:700}
.eyebrow{letter-spacing:.34em;font-size:.72rem;font-weight:600;color:var(--accent)}
.lead{font-size:clamp(1.12rem,1.9vw,1.4rem);max-width:56ch}
.btn{text-transform:uppercase;letter-spacing:.14em;font-size:.8rem;font-weight:700;padding:1.1em 2.1em}
.nav a{text-transform:uppercase;letter-spacing:.14em;font-size:.76rem;font-weight:600}
.logo-txt{text-transform:uppercase;letter-spacing:.18em;font-weight:800;font-size:1.1rem}
.site-h{background:color-mix(in srgb,var(--bg) 55%,transparent);border-bottom-color:transparent}
.card{background:color-mix(in srgb,var(--surface) 72%,transparent);border-color:color-mix(in srgb,#fff 12%,transparent);backdrop-filter:saturate(1.2) blur(6px)}
.feat svg,.ico{color:var(--accent)}.svc-num li{border-top-color:var(--accent)}
.v-fullbleed{min-height:min(100vh,980px)}.v-fullbleed h1{font-size:clamp(3.2rem,10vw,8rem);line-height:.9;text-shadow:0 2px 40px rgba(0,0,0,.4)}
.hero-shade{background:linear-gradient(180deg,rgba(0,0,0,.22),rgba(0,0,0,.5) 50%,rgba(0,0,0,.92))}
.v-fullbleed .hero-copy{max-width:900px}
.hero-bg img{animation:kb 22s ease-out forwards}@keyframes kb{from{transform:scale(1.14)}to{transform:scale(1)}}
@media(prefers-reduced-motion:reduce){.hero-bg img{animation:none}}`,
};

/* ------------------------------------------------------------------ JS */

const SITE_JS = `(function(){var d=document;d.documentElement.classList.add('anim');var b=d.querySelector('[data-burger]'),n=d.getElementById('nav');if(b&&n){b.addEventListener('click',function(){var o=n.classList.toggle('open');b.setAttribute('aria-expanded',o)});n.addEventListener('click',function(e){if(e.target.tagName==='A'){n.classList.remove('open')}})}
if('IntersectionObserver' in window){var io=new IntersectionObserver(function(es){es.forEach(function(e){if(e.isIntersecting){e.target.classList.add('in');io.unobserve(e.target)}})},{rootMargin:'0px 0px -8% 0px'});d.querySelectorAll('.reveal').forEach(function(el){io.observe(el)});setTimeout(function(){d.querySelectorAll('.reveal:not(.in)').forEach(function(el){var r=el.getBoundingClientRect();if(r.top<innerHeight){el.classList.add('in')}})},300);addEventListener('load',function(){setTimeout(function(){d.querySelectorAll('.reveal:not(.in)').forEach(function(el){el.classList.add('in')})},2500)})}else{d.querySelectorAll('.reveal').forEach(function(el){el.classList.add('in')})}
d.querySelectorAll('[data-ba]').forEach(function(ba){var r=ba.querySelector('.ba-range');if(!r)return;function u(){ba.style.setProperty('--pos',r.value+'%')}r.addEventListener('input',u);u()});
d.querySelectorAll('[data-showcase]').forEach(function(sc){var img=sc.querySelector('.show-img');var steps=[].slice.call(sc.querySelectorAll('.show-step'));if(!img||!steps.length)return;var foci=[[50,45,1.16],[30,33,1.32],[70,38,1.32],[34,70,1.32],[68,66,1.32],[50,52,1.22]];function focusFor(st,i){var f=(st.getAttribute('data-focus')||'').trim();if(f){var m=f.split(/[ ,]+/);if(m.length>=2){return [parseFloat(m[0]),parseFloat(m[1]),m[2]?parseFloat(m[2]):1.3]}}return foci[i%foci.length]}
function apply(i){steps.forEach(function(st,j){if(j===i){st.setAttribute('data-active','1')}else{st.removeAttribute('data-active')}});var f=focusFor(steps[i],i);img.style.transformOrigin=f[0]+'% '+f[1]+'%';img.style.transform='scale('+f[2]+')'}
if('IntersectionObserver' in window){var so=new IntersectionObserver(function(es){es.forEach(function(e){if(e.isIntersecting){var i=steps.indexOf(e.target);if(i>-1){apply(i)}}})},{rootMargin:'-45% 0px -45% 0px',threshold:0});steps.forEach(function(st){so.observe(st)})}apply(0)});
d.querySelectorAll('[data-imenu]').forEach(function(mn){var dishes=[].slice.call(mn.querySelectorAll('.imenu-dish')),items=[].slice.call(mn.querySelectorAll('.imenu-item'));function act(i){items.forEach(function(it,j){if(j===i){it.setAttribute('data-active','1')}else{it.removeAttribute('data-active')}});dishes.forEach(function(ds,j){ds.classList.toggle('is-on',j===i)})}
if('IntersectionObserver' in window&&items.length){var mo=new IntersectionObserver(function(es){es.forEach(function(e){if(e.isIntersecting){var i=items.indexOf(e.target);if(i>-1){act(i)}}})},{rootMargin:'-45% 0px -45% 0px',threshold:0});items.forEach(function(it){mo.observe(it)})}act(0);var scn=[].slice.call(mn.querySelectorAll('.pscene'));if(scn.length&&'IntersectionObserver' in window){var so=new IntersectionObserver(function(es){es.forEach(function(e){if(e.isIntersecting){e.target.classList.add('is-in')}})},{threshold:.2});scn.forEach(function(x){so.observe(x)})}else{scn.forEach(function(x){x.classList.add('is-in')})}
var order={},drawer=mn.parentNode.querySelector('[data-imenu-order]')||d.querySelector('[data-imenu-order]'),cur='\u20ac';
function num(x){x=(x||'').replace(/[^0-9,.]/g,'').replace(',','.');var n=parseFloat(x);return isFinite(n)?n:0}
function sym(x){var m=(x||'').match(/[\u20ac$\u00a3]/);return m?m[0]:'\u20ac'}
function money(n){return n.toFixed(2).replace('.',',')+' '+cur}
function draw(){if(!drawer)return;var list=drawer.querySelector('.imenu-order-list'),tot=drawer.querySelector('.imenu-total'),done=drawer.querySelector('.imenu-done'),keys=Object.keys(order);if(!keys.length){drawer.hidden=true;return}drawer.hidden=false;if(done){done.hidden=true}var sum=0;list.innerHTML=keys.map(function(k){var o=order[k];sum+=o.p*o.q;return '<li><span>'+(o.q>1?o.q+'\u00d7 ':'')+k+'</span><b>'+money(o.p*o.q)+'</b></li>'}).join('');tot.textContent=money(sum)}
mn.querySelectorAll('.imenu-add').forEach(function(b){b.addEventListener('click',function(){var n=b.getAttribute('data-name')||'Plat',p=b.getAttribute('data-price');cur=sym(p);if(!order[n]){order[n]={p:num(p),q:0}}order[n].q++;draw()})});
if(drawer){var cf=drawer.querySelector('.imenu-confirm');if(cf){cf.addEventListener('click',function(){if(!Object.keys(order).length)return;order={};var list=drawer.querySelector('.imenu-order-list'),tot=drawer.querySelector('.imenu-total'),done=drawer.querySelector('.imenu-done');list.innerHTML='';tot.textContent='';if(done){done.hidden=false}})}}});d.querySelectorAll('[data-journey]').forEach(function(jy){var imgs=[].slice.call(jy.querySelectorAll('.jrny-img')),steps=[].slice.call(jy.querySelectorAll('.jrny-step')),bn=jy.querySelector('.jrny-badge-n');function go(i){steps.forEach(function(st,j){if(j===i){st.setAttribute('data-active','1')}else{st.removeAttribute('data-active')}});imgs.forEach(function(im,j){im.classList.toggle('is-on',j===i)});if(bn){bn.textContent=('0'+(i+1)).slice(-2)}}if('IntersectionObserver' in window&&steps.length){var jo=new IntersectionObserver(function(es){es.forEach(function(e){if(e.isIntersecting){var i=steps.indexOf(e.target);if(i>-1){go(i)}}})},{rootMargin:'-45% 0px -45% 0px',threshold:0});steps.forEach(function(st){jo.observe(st)})}go(0);});
d.querySelectorAll('form[data-form]').forEach(function(f){if(f.method.toLowerCase()!=='post')return;f.addEventListener('submit',function(e){e.preventDefault();var m=f.querySelector('.form-msg'),btn=f.querySelector('button[type=submit]');btn.disabled=true;var data={};new FormData(f).forEach(function(v,k){data[k]=v});fetch(f.action,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)}).then(function(r){if(!r.ok)throw 0;f.reset();m.textContent='Merci ! Votre demande a bien été envoyée. Nous vous recontactons rapidement.';m.hidden=false}).catch(function(){m.textContent="L'envoi a échoué. Vous pouvez nous appeler directement.";m.hidden=false}).finally(function(){btn.disabled=false})})})})();`;

const EDITOR_CSS = `[data-section-id]{outline:2px solid transparent;outline-offset:-2px;transition:outline-color .15s;cursor:pointer}[data-section-id]:hover{outline-color:rgba(59,130,246,.55)}[data-section-id].is-selected{outline-color:#2563eb}[data-section-id][data-hidden]{opacity:.35}
[data-field]:hover{box-shadow:0 0 0 1px rgba(37,99,235,.5);border-radius:2px}.reveal{opacity:1!important;transform:none!important}.p3-ch{pointer-events:auto!important}`;

const EDITOR_JS = `(function(){var sel=null;function mark(id){document.querySelectorAll('.is-selected').forEach(function(e){e.classList.remove('is-selected')});if(!id)return;var el=document.querySelector('[data-section-id="'+id+'"]');if(el){el.classList.add('is-selected')}return el}
document.addEventListener('click',function(e){var a=e.target.closest('a');var f=e.target.closest('[data-field]');var s=e.target.closest('[data-section-id]');if(e.target.closest('.p3-sw,.p3-pt,.p3-card button'))return;if(a||e.target.closest('button,summary,input,select,textarea'))e.preventDefault();if(a&&a.getAttribute('data-page')!==null){parent.postMessage({type:'page',slug:a.getAttribute('data-page')},'*');return}if(s){e.preventDefault();sel=s.getAttribute('data-section-id');mark(sel);parent.postMessage({type:'select',sectionId:sel,field:f?f.getAttribute('data-field'):null},'*')}},true);
window.addEventListener('message',function(e){var m=e.data||{};if(m.type==='select'){var el=mark(m.sectionId);if(el&&m.scroll)el.scrollIntoView({behavior:'smooth',block:'start'})}});
document.querySelectorAll('form').forEach(function(f){f.addEventListener('submit',function(e){e.preventDefault()})});
document.querySelectorAll('[data-journey]').forEach(function(jy){var imgs=[].slice.call(jy.querySelectorAll('.jrny-img')),steps=[].slice.call(jy.querySelectorAll('.jrny-step')),bn=jy.querySelector('.jrny-badge-n');function go(i){steps.forEach(function(st,j){if(j===i){st.setAttribute('data-active','1')}else{st.removeAttribute('data-active')}});imgs.forEach(function(im,j){im.classList.toggle('is-on',j===i)});if(bn){bn.textContent=('0'+(i+1)).slice(-2)}}if('IntersectionObserver' in window&&steps.length){var jo=new IntersectionObserver(function(es){es.forEach(function(e){if(e.isIntersecting){var i=steps.indexOf(e.target);if(i>-1){go(i)}}})},{rootMargin:'-45% 0px -45% 0px',threshold:0});steps.forEach(function(st){jo.observe(st)})}go(0)})})();`;

/* ------------------------------------------------------------------ page */

function trackJs(t: { endpoint: string; id: string }): string {
  return `<script>(function(){var U=${JSON.stringify(t.endpoint)},S=${JSON.stringify(t.id)};function h(e){try{var b=JSON.stringify({s:S,e:e});if(navigator.sendBeacon){navigator.sendBeacon(U,b)}else{fetch(U,{method:'POST',body:b,mode:'no-cors',keepalive:true})}}catch(x){}}h('view');document.addEventListener('click',function(e){var a=e.target.closest&&e.target.closest('a');if(!a)return;var f=(a.getAttribute('href')||'');if(f.indexOf('tel:')===0){h('call')}else if(f.indexOf('wa.me')>-1||f.indexOf('api.whatsapp')>-1||f.indexOf('whatsapp:')===0){h('whatsapp')}},true);document.addEventListener('submit',function(){h('lead')},true);})();</script>`;
}

export function renderPage(doc: SiteDoc, pageId: string | null, o: RenderOptions): string {
  const page = doc.pages.find((p) => p.id === pageId) ?? doc.pages.find((p) => p.slug === "") ?? doc.pages[0];
  const c = new Ctx(doc, page, o);
  const title = page.seo.title || (page.slug ? `${page.title} — ${doc.meta.businessName}` : doc.meta.businessName);
  const desc = page.seo.description || doc.meta.tagline;
  const canonical = o.canonicalBase ? o.canonicalBase.replace(/\/$/, "") + (page.slug ? `/${page.slug}/` : "/") : "";
  const og = page.seo.ogImage || (s(obj(page.sections.find((x) => x.type === "hero")?.props).image));
  const ogUrl = og && o.assetUrl ? o.assetUrl(og) : og;
  const body = page.sections.map((sec) => renderSection(c, sec)).join("\n");
  const editor = o.mode === "editor";
  const has3d = body.includes("data-p3d>");
  let html = `<!doctype html><html lang="${esc(doc.meta.lang || "fr")}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light only">
<title>${esc(title)}</title>${desc ? `<meta name="description" content="${esc(desc)}">` : ""}
${page.seo.noindex || o.mode === "preview" ? '<meta name="robots" content="noindex,nofollow">' : ""}
${canonical ? `<link rel="canonical" href="${esc(canonical)}">` : ""}
<meta property="og:type" content="website"><meta property="og:title" content="${esc(title)}">${desc ? `<meta property="og:description" content="${esc(desc)}">` : ""}${ogUrl && /^https?:/.test(ogUrl) ? `<meta property="og:image" content="${esc(ogUrl)}">` : ""}${canonical ? `<meta property="og:url" content="${esc(canonical)}">` : ""}
<meta name="theme-color" content="${esc(doc.theme.colors.primary)}">
${doc.meta.favicon ? `<link rel="icon" href="${esc(o.assetUrl ? o.assetUrl(doc.meta.favicon) : doc.meta.favicon)}">` : ""}
${fontsLink(doc.theme)}<style>${themeCss(doc.theme)}${has3d ? PRODUCT3D_CSS : ""}${editor ? EDITOR_CSS : ""}</style>${jsonLd(c)}</head>
<body>${header(c)}<main>${body}</main>${footer(c)}${floating(c)}<script>${editor ? EDITOR_JS : SITE_JS}</script>${o.mode === "export" && o.track ? trackJs(o.track) : ""}${has3d ? PRODUCT3D_SCRIPT : ""}</body></html>`;
  if (editor) {
    // Les liens internes sont interceptés : on marque les liens de page
    for (const p of doc.pages) {
      const href = esc(o.pageHref(p.slug));
      html = html.split(`href="${href}"`).join(`href="${href}" data-page="${esc(p.slug)}"`);
    }
  }
  return html;
}

/** Fichiers statiques d'un site complet (déploiement). */
export function renderSiteFiles(doc: SiteDoc, o: Omit<RenderOptions, "mode" | "pageHref">): { file: string; data: string }[] {
  const files: { file: string; data: string }[] = [];
  const bp = o.basePath ? o.basePath.replace(/^\/|\/$/g, "") + "/" : "";
  const opts: RenderOptions = { ...o, mode: "export", pageHref: (slug) => `/${bp}${slug ? `${slug}/` : ""}` };
  for (const p of doc.pages) {
    files.push({ file: `${bp}${p.slug ? `${p.slug}/index.html` : "index.html"}`, data: renderPage(doc, p.id, opts) });
  }
  // Les fichiers racine (sitemap, robots, 404) ne sont émis que pour l'arbre principal (FR).
  if (bp) return files;
  const base = (o.canonicalBase || doc.meta.siteUrl || "").replace(/\/$/, "");
  const indexable = doc.pages.filter((p) => !p.seo.noindex);
  if (base) {
    const today = new Date().toISOString().slice(0, 10);
    files.push({
      file: "sitemap.xml",
      data: `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${indexable.map((p) => `  <url><loc>${esc(base + (p.slug ? `/${p.slug}/` : "/"))}</loc><lastmod>${today}</lastmod></url>`).join("\n")}\n</urlset>\n`,
    });
  }
  files.push({ file: "robots.txt", data: `User-agent: *\nAllow: /\n${base ? `Sitemap: ${base}/sitemap.xml\n` : ""}` });
  files.push({
    file: "404.html",
    data: `<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Page introuvable — ${esc(doc.meta.businessName)}</title><style>${themeCss(doc.theme)}</style></head><body><main class="sec"><div class="wrap narrow center"><h1>Page introuvable</h1><p class="lead">Cette page n'existe pas ou a été déplacée.</p><div class="actions"><a class="btn btn-primary" href="/">Retour à l'accueil</a></div></div></main></body></html>`,
  });
  return files;
}
