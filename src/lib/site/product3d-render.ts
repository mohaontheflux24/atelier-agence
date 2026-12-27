import { esc, luminance } from "./render";
import { isModel3d, product3dDefaults } from "./product3d";

/** HTML et CSS de la section 3D. Tout le texte est dans la page : lisible par Google et sans WebGL. */
export const ENGINE_3D = "/3d/atelier3d.js";

type R = Record<string, unknown>;
const s = (v: unknown) => (typeof v === "string" ? v.trim() : "");
const rows = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is R => !!x && typeof x === "object" && !Array.isArray(x)) : []);
const HEX = /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i;
const ENGINE_NAME = { canape: "sofa", montre: "watch", flacon: "bottle" } as const;

export interface Product3dContext {
  brand: string;
  /** Fond réel de la section : règle l'ombre portée sous le produit. */
  background: string;
  /** Première section de la page : son titre devient le h1. */
  first: boolean;
  id: string;
  whatsapp: string;
  field: (name: string) => string;
  form: (kind: string, fields: string, submit: string) => string;
}

export function product3dHtml(p: R, variant: string, c: Product3dContext): string {
  const model = isModel3d(variant) ? variant : "canape";
  const title = s(p.title) || s(product3dDefaults(model).title);
  const materials = rows(p.materials).filter((m) => HEX.test(s(m.color)) && s(m.name)).map((m) => ({ name: s(m.name), color: s(m.color), finish: s(m.finish), price: s(m.price) }));
  if (!materials.length) materials.push(...(product3dDefaults(model).materials as typeof materials));
  const points = rows(p.points).filter((x) => s(x.title)).slice(0, 5).map((x) => ({ target: s(x.target), title: s(x.title), text: s(x.text) }));
  const layers = Array.isArray(p.layers) ? p.layers.map(s) : [];
  const cfg = JSON.stringify({ model: ENGINE_NAME[model], brand: c.brand, title, dark: luminance(c.background) < 0.45, materials, points, layers }).replace(/</g, "\\u003c");
  const showForm = p.showForm !== false;
  const wa = p.showWhatsapp !== false ? c.whatsapp : "";
  const formId = `devis-${c.id}`;
  const H = c.first ? "h1" : "h2";
  const chapter = (t: string, x: string) => (s(p[t]) || s(p[x]) ? `<h3${c.field(t)}>${esc(s(p[t]))}</h3>${s(p[x]) ? `<p${c.field(x)}>${esc(s(p[x]))}</p>` : ""}` : "");
  const first = [materials[0].name, materials[0].price].filter(Boolean).join(" · ");
  const picked = `${title}, ${materials[0].name}${materials[0].price ? ` (${materials[0].price})` : ""}`;
  return `<div class="p3" style="--p3-bg:${esc(c.background)}" data-p3d><script type="application/json" data-p3-cfg>${cfg}</script>
<div class="p3-track"><div class="p3-stage"><canvas aria-hidden="true"></canvas><div class="p3-labels" aria-hidden="true"></div>
<div class="p3-ch p3-first">${s(p.eyebrow) ? `<p class="eyebrow"${c.field("eyebrow")}>${esc(s(p.eyebrow))}</p>` : ""}<${H} class="p3-title"${c.field("title")}>${esc(title)}</${H}>${s(p.subtitle) ? `<p${c.field("subtitle")}>${esc(s(p.subtitle))}</p>` : ""}<div class="actions"><a class="btn btn-primary" href="#${esc(formId)}-choix" data-p3-go="0.9">Personnaliser</a></div></div>
<div class="p3-ch">${chapter("detailTitle", "detailText")}</div>
<div class="p3-ch p3-top">${chapter("insideTitle", "insideText")}</div>
<div class="p3-ch p3-conf" id="${esc(formId)}-choix"><h3${c.field("configTitle")}>${esc(s(p.configTitle) || "Choisissez votre finition")}</h3>
<fieldset class="p3-sw"${c.field("materials")}><legend class="p3-sr">Finition</legend>${materials.map((m, i) => `<label title="${esc(m.name)}"><input type="radio" name="p3-${esc(c.id)}" value="${i}"${i ? "" : " checked"}><span style="background:${m.color}"></span><b class="p3-sr">${esc(m.name)}</b></label>`).join("")}</fieldset>
<p class="p3-name" data-p3-name aria-live="polite">${esc(first)}</p>
<div class="actions">${showForm ? `<a class="btn btn-primary" href="#${esc(formId)}">Demander un devis</a>` : ""}${wa ? `<a class="btn btn-ghost" data-p3-wa href="${esc(wa)}" target="_blank" rel="noopener">WhatsApp</a>` : ""}</div>${points.length ? `<p class="p3-hint">Touchez un point pour en savoir plus, ou faites tourner le produit.</p>` : ""}</div>
${points.map((x) => `<button type="button" class="p3-pt" aria-expanded="false" aria-label="${esc(x.title)}"></button>`).join("")}
<div class="p3-card" role="status" hidden><b></b><p></p><button type="button">Fermer</button></div>
</div></div>
<ul class="p3-list wrap">${points.map((x) => `<li><b>${esc(x.title)}</b> ${esc(x.text)}</li>`).join("")}</ul>
${showForm ? `<div class="wrap p3-devis" id="${esc(formId)}"><div class="split"><div><h2${c.field("formTitle")}>${esc(s(p.formTitle) || "Recevoir un devis")}</h2>${s(p.formText) ? `<p class="lead"${c.field("formText")}>${esc(s(p.formText))}</p>` : ""}</div><div class="card form-card">${c.form("devis", `<label>Votre choix<input name="configuration" value="${esc(picked)}" readonly></label>
<div class="row"><label>Nom<input name="nom" autocomplete="name" required></label><label>Téléphone<input name="telephone" type="tel" autocomplete="tel" required></label></div>
<label>Email<input name="email" type="email" autocomplete="email"></label>
<label>Précisions (facultatif)<textarea name="message" rows="3"></textarea></label>`, "Envoyer ma demande")}</div></div></div>` : ""}</div>`;
}

export const PRODUCT3D_SCRIPT = `<script type="module" src="${ENGINE_3D}" onerror="document.querySelectorAll('[data-p3d]').forEach(function(e){e.classList.add('p3-off')})"></script><noscript><style>${offCss(".p3")}</style></noscript>`;

/** Sans WebGL ou sans JavaScript : les textes et les finitions restent, en simple colonne. */
function offCss(r: string): string {
  return `${r} .p3-track{height:auto}${r} .p3-stage{position:static;height:auto;padding:calc(var(--sp) + 40px) 0 0}${r} canvas,${r} .p3-pt,${r} .p3-hint,${r} .p3-labels,${r} [data-p3-go]{display:none}${r} .p3-ch{position:static;opacity:1!important;visibility:visible!important;transform:none;margin:0 auto 40px;max-width:760px;width:auto;padding:0 20px}${r} .p3-list{display:block}`;
}

export const PRODUCT3D_CSS = `.sec-product3d{padding:0}.sec-product3d.reveal{opacity:1!important;transform:none!important}
.p3{--pad:clamp(20px,6vw,96px)}.p3-track{height:620vh}.p3-stage{position:sticky;top:0;height:100vh;height:100svh;overflow:hidden;background:radial-gradient(90% 70% at 66% 50%,color-mix(in srgb,currentColor 9%,transparent),transparent)}
.p3 canvas{position:absolute;inset:0;width:100%;height:100%;opacity:0;transition:opacity .9s;touch-action:pan-y;cursor:grab}.p3-on canvas{opacity:1}.p3 canvas.p3-drag{cursor:grabbing}
.p3-ch{position:absolute;left:var(--pad);top:50%;transform:translateY(-50%);width:min(400px,36vw);pointer-events:none;z-index:2}.p3-ch+.p3-ch{visibility:hidden}.p3-ch a,.p3-ch label{pointer-events:auto}
.p3-ch p{color:inherit;opacity:.78;font-size:1.06rem;margin:0}.p3-ch .eyebrow{opacity:1;font-size:.78rem;margin-bottom:1rem}.p3-title{font-size:clamp(2.1rem,4.4vw,4rem);line-height:1.02;text-wrap:balance;overflow-wrap:break-word}.p3-ch h3{font-size:clamp(1.7rem,3vw,2.7rem);line-height:1.08;letter-spacing:var(--hls);text-wrap:balance}
.p3-first{width:min(520px,42vw)}.p3-sw{display:flex;flex-wrap:wrap;gap:8px;border:0;padding:0;margin:0 0 10px -4px}.p3-sw label{position:relative;width:48px;height:48px;display:grid;place-items:center;cursor:pointer}.p3-sw input{position:absolute;inset:0;width:100%;height:100%;margin:0;opacity:0;cursor:pointer}
.p3-sw span{width:36px;height:36px;border-radius:50%;box-shadow:inset 0 0 0 1px rgba(0,0,0,.16),inset 0 -6px 12px rgba(0,0,0,.16)}.p3-sw input:checked+span{outline:2px solid currentColor;outline-offset:3px}.p3-sw input:focus-visible+span{outline:3px solid var(--accent);outline-offset:3px}
.p3 .p3-name{font-weight:600;opacity:1}.p3 .p3-hint{font-size:.9rem;margin-top:1.2rem}.p3-conf .actions{margin-top:1.2rem}.p3-sr{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
.p3-pt{position:absolute;left:-22px;top:-22px;width:44px;height:44px;padding:0;border:0;background:none;cursor:pointer;visibility:hidden;z-index:3}.p3-pt::before{content:"";position:absolute;inset:11px;border-radius:50%;background:#fff;border:6px solid var(--primary);box-shadow:0 2px 12px rgba(0,0,0,.35);transition:transform .2s}.p3-pt:hover::before,.p3-pt[aria-expanded=true]::before{transform:scale(1.2)}.p3-pt:focus-visible{outline:3px solid var(--accent);border-radius:50%}
.p3-card{position:absolute;left:var(--pad);top:50%;transform:translateY(-50%);width:min(380px,36vw);z-index:4;padding:26px 28px;border-radius:var(--r);background:color-mix(in srgb,var(--p3-bg) 90%,transparent);backdrop-filter:blur(10px)}.p3-card[hidden]{display:none}.p3-card b{display:block;font-family:var(--fh);font-size:clamp(1.6rem,2.8vw,2.4rem);line-height:1.1;margin-bottom:.4em}.p3-card p{opacity:.8;font-size:1.06rem}.p3-card button{font:inherit;font-weight:600;min-height:44px;padding:0 20px;border-radius:var(--btn-r);border:1.5px solid currentColor;background:none;color:inherit;cursor:pointer}.p3-focus .p3-conf{display:none}
.p3-labels{position:absolute;inset:0;pointer-events:none;opacity:0;overflow:hidden}.p3-labels div{position:absolute;left:0;top:0;font-size:.86rem;line-height:22px;white-space:nowrap}.p3-labels i{position:absolute;right:calc(100% + 8px);top:11px;height:1px;background:currentColor;opacity:.4}
.p3-list{display:none;padding-bottom:20px}.p3-devis{padding-top:var(--sp);padding-bottom:var(--sp)}
@media(max-width:820px),(max-aspect-ratio:19/20){.p3-ch,.p3-card,.p3-first{left:20px;right:20px;width:auto;top:auto;bottom:max(28px,env(safe-area-inset-bottom));transform:none}.p3-ch.p3-top{bottom:auto;top:92px}body:has(.fabs) :is(.p3-ch:not(.p3-top),.p3-card){padding-right:68px}.p3-ch p,.p3-card p{font-size:1rem}.p3-title{font-size:clamp(2rem,9.4vw,3.4rem)}.p3-ch h3{font-size:1.65rem;margin-bottom:.35em}.p3-conf .actions{margin-top:.8rem;gap:8px}.p3-conf .btn{padding:.85em 1.2em}.p3 .p3-hint{margin-top:.7rem;font-size:.84rem}.p3-labels div{font-size:.76rem}}
@media(max-height:480px) and (min-width:821px){.p3-ch,.p3-card{top:calc(50% + 36px)}.p3 .p3-hint{display:none}.p3-ch h3,.p3-title{font-size:1.5rem}.p3-conf .actions{margin-top:.5rem;flex-wrap:nowrap}.p3-conf .btn{padding:.8em 1.1em}}
${offCss(".p3-off")}`;
