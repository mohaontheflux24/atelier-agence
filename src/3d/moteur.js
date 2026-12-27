/* Moteur de la section « Produit 3D interactif » (compilé vers public/3d/atelier3d.js par npm run build:3d).
   Le HTML (textes, boutons, formulaire) vient de src/lib/site/product3d.ts : ce script ne fait que l'animer. */
import * as THREE from "three";
import { clamp, ease, studio } from "./outils.js";
import { build as canape } from "./canape.js";
import { build as montre } from "./montre.js";
import { build as flacon } from "./flacon.js";

const MODELES = { sofa: canape, watch: montre, bottle: flacon };
const still = matchMedia("(prefers-reduced-motion:reduce)").matches, coarse = matchMedia("(pointer:coarse)").matches;
// Progression du défilement : accueil → gros plan → vue éclatée → configuration
const CLES = [[0.1, "hero"], [0.25, "macro"], [0.36, "macro"], [0.5, "explode"], [0.68, "explode"], [0.82, "config"]];
const CHAPITRES = [[-1, 0.12], [0.22, 0.39], [0.48, 0.7], [0.8, 2]];

function start(root) {
  const $ = (s) => root.querySelector(s), $$ = (s) => [...root.querySelectorAll(s)];
  const cfg = JSON.parse($("[data-p3-cfg]").textContent), stage = $(".p3-stage"), track = $(".p3-track"), canvas = $("canvas");
  /* --- choix de la matière --- */
  const conf = $$('[name="configuration"]'), nom = $("[data-p3-name]"), wa = $("[data-p3-wa]"), waBase = wa?.getAttribute("href");
  function choisir(i) {
    const c = cfg.materials[i]; if (!c) return; m?.setMaterial(c);
    if (nom) nom.textContent = [c.name, c.price].filter(Boolean).join(" · ");
    const txt = `${cfg.title}, ${c.name}${c.price ? ` (${c.price})` : ""}`; conf.forEach((x) => { x.setAttribute("value", txt); x.value = txt; }); // l'attribut survit au reset du formulaire
    if (wa) wa.href = `${waBase}?text=${encodeURIComponent(`Bonjour, je souhaite un devis pour : ${txt}.`)}`;
  }
  function brancherChoix() { $$(".p3-sw input").forEach((r) => { r.addEventListener("change", () => choisir(+r.value)); }); choisir(actuel()); }
  function actuel() { return +($(".p3-sw input:checked")?.value ?? 0); }

  let gl, m = null;
  brancherChoix();
  try { gl = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: "high-performance" }); } catch { root.classList.add("p3-off"); return; }
  gl.toneMapping = THREE.ACESFilmicToneMapping; gl.toneMappingExposure = 1.02; gl.setClearColor(0, 0);
  gl.shadowMap.enabled = true; gl.shadowMap.type = THREE.PCFShadowMap;
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(28, 1, 0.05, 80);
  const env = (scene.environment = studio(gl)); scene.environmentIntensity = 0.82;
  m = (MODELES[cfg.model] ?? canape)({ env, coarse, brand: cfg.brand, maxTex: gl.capabilities.maxTextureSize });
  scene.add(m.root); choisir(actuel());
  const sun = new THREE.DirectionalLight("#fff1e2", 2); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.012; sun.shadow.radius = 4;
  const V = m.views, e0 = m.width * 0.95; Object.assign(sun.shadow.camera, { left: -e0, right: e0, top: e0, bottom: -e0, near: 0.5, far: 30 }); sun.position.set(-4, 7.5, 5.5); if (cfg.model === "bottle") sun.target.position.y = 0.8;
  scene.add(sun, sun.target);
  let ombre, sol;
  if (m.ground) {
    sol = new THREE.Mesh(new THREE.PlaneGeometry(14, 14).rotateX(-Math.PI / 2), new THREE.ShadowMaterial({ opacity: cfg.dark ? 0.5 : 0.2 })); sol.receiveShadow = true;
    const c = document.createElement("canvas"); c.width = c.height = 256; const x = c.getContext("2d"), g = x.createRadialGradient(128, 128, 0, 128, 128, 128); g.addColorStop(0, "rgba(0,0,0,.75)"); g.addColorStop(0.45, "rgba(0,0,0,.38)"); g.addColorStop(1, "rgba(0,0,0,0)"); x.fillStyle = g; x.fillRect(0, 0, 256, 256);
    const s = cfg.model === "sofa" ? [3.3, 1.75] : [1.7, 1.05]; ombre = new THREE.Mesh(new THREE.PlaneGeometry(...s).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false })); ombre.position.y = 0.003; scene.add(sol, ombre);
  }

  /* --- légendes de la vue éclatée --- */
  const lab = $(".p3-labels"), labels = m.layers.map((l) => { const d = document.createElement("div"), i = document.createElement("i"), s = document.createElement("span"); s.textContent = cfg.layers[lab.children.length] || l.userData.label; d.append(i, s); lab.append(d); return { l, d, i }; });

  /* --- points à toucher --- */
  const card = $(".p3-card"), pts = $$(".p3-pt").map((b, i) => ({ b, i, a: m.anchors[cfg.points[i].target] ?? Object.values(m.anchors)[i % Object.keys(m.anchors).length] }));
  let focus = null, foc = 0, der = null;
  const fermer = () => { if (focus) { focus.b.setAttribute("aria-expanded", "false"); const b = focus.b; focus = null; card.hidden = true; root.classList.remove("p3-focus"); b.focus({ preventScroll: true }); } };
  pts.forEach((q) => q.b.addEventListener("click", () => {
    if (focus === q) return fermer(); focus?.b.setAttribute("aria-expanded", "false"); focus = der = q; yaw = yv = 0; pitch = 0; q.b.setAttribute("aria-expanded", "true");
    card.querySelector("b").textContent = cfg.points[q.i].title; card.querySelector("p").textContent = cfg.points[q.i].text; card.hidden = false; root.classList.add("p3-focus");
  }));
  card.querySelector("button").addEventListener("click", fermer);
  root.addEventListener("keydown", (e) => e.key === "Escape" && fermer());

  /* --- tourner au doigt (le défilement vertical reste libre) --- */
  let yaw = 0, pitch = 0, yv = 0, drag = null;
  canvas.addEventListener("pointerdown", (e) => { drag = [e.clientX, e.clientY]; canvas.setPointerCapture(e.pointerId); canvas.classList.add("p3-drag"); });
  canvas.addEventListener("pointermove", (e) => { if (!drag) return; const dx = e.clientX - drag[0], dy = e.clientY - drag[1]; drag = [e.clientX, e.clientY]; yv = -dx * 0.007; yaw += yv; if (e.pointerType === "mouse") pitch = clamp(pitch + dy * 0.004, -0.35, 0.6); });
  for (const t of ["pointerup", "pointercancel"]) canvas.addEventListener(t, () => { drag = null; canvas.classList.remove("p3-drag"); });
  root.querySelectorAll("[data-p3-go]").forEach((a) => a.addEventListener("click", (e) => { e.preventDefault(); const y = track.getBoundingClientRect().top + scrollY + +a.dataset.p3Go * (track.offsetHeight - stage.offsetHeight); scrollTo({ top: y, behavior: still ? "auto" : "smooth" }); }));

  let W = 1, H = 1, tall = false, dpr = Math.min(devicePixelRatio, 2), p = 0;
  const size = () => { W = stage.clientWidth; H = stage.clientHeight; tall = W <= 820 || W / H < 0.95 /* même seuil que le CSS */; gl.setPixelRatio(dpr); gl.setSize(W, H, false); cam.aspect = W / H; };
  new ResizeObserver(size).observe(stage); size();
  const but = () => clamp(-track.getBoundingClientRect().top / Math.max(1, track.offsetHeight - stage.offsetHeight));
  const chs = $$(".p3-ch");

  // cadrage : la vue doit contenir une zone w × h, décalée pour laisser la place au texte
  const CADRE = {
    hero: () => (tall ? [0.94, 0.46, 0, -0.17] : [0.52, 0.74, 0.21, 0.02]), macro: () => (tall ? [0.98, 0.5, 0, -0.15] : [0.56, 0.9, 0.2, 0]),
    explode: () => (tall ? [0.6, 0.6, -0.14, 0.09] : [0.46, 0.78, 0.08, 0.04]), config: () => (tall ? [0.94, 0.4, 0, -0.17] : [0.54, 0.7, 0.2, 0.0]),
  };
  const tan = Math.tan((28 * Math.PI) / 360);
  const vue = (v, c) => { const [fw, fh, sx, sy] = c; return [v.az, v.el, Math.max(v.h / (2 * tan * fh), v.w / (2 * tan * cam.aspect * fw)), ...v.t, sx, sy]; };
  const de = (k) => vue(V[k], CADRE[k]()), mix = (a, b, t) => a.map((x, i) => x + (b[i] - x) * t);
  function camera(q) { if (q <= CLES[0][0]) return de("hero"); for (let i = 1; i < CLES.length; i++) if (q <= CLES[i][0]) return mix(de(CLES[i - 1][1]), de(CLES[i][1]), ease((q - CLES[i - 1][0]) / (CLES[i][0] - CLES[i - 1][0]))); return de("config"); }
  const tg = new THREE.Vector3(), v = new THREE.Vector3();

  function image(t, dt) {
    const boom = p < 0.59 ? ease(clamp((p - 0.38) / 0.13)) : 1 - ease(clamp((p - 0.68) / 0.12)), fin = clamp((p - 0.78) / 0.05);
    for (const l of m.layers) if (l.userData.y !== undefined) l.position.y = l.userData.y * boom;
    m.pose(boom, t, p);
    if (ombre) ombre.material.opacity = (cfg.dark ? 0.9 : 0.62) * (1 - boom * 0.35);
    if (!drag) { yaw += yv; yv *= Math.exp(-dt * 4); if (!fin) { yaw *= Math.exp(-dt * 5); pitch *= Math.exp(-dt * 5); yaw = Math.abs(yaw) < 1e-4 ? 0 : yaw; } }
    if (focus && fin < 1) fermer();
    foc += ((focus ? 1 : 0) - foc) * (still ? 1 : 1 - Math.exp(-dt * 5));
    let c = camera(p);
    if (foc > 0.001 && der) { const a = der.a; c = mix(c, vue({ az: a.az, el: a.el, w: a.w, h: a.h, t: a.at }, tall ? [0.95, 0.42, 0, -0.17] : [0.6, 0.75, 0.2, 0]), ease(foc)); }
    // on revient par le chemin le plus court après plusieurs tours
    if (Math.abs(yaw) > Math.PI && !drag) yaw -= Math.sign(yaw) * 2 * Math.PI;
    const [az, el0, d, x, y, z, sx, sy] = c, A = az + yaw + (still ? 0 : Math.sin(t * 0.35) * 0.05 * fin * (1 - foc)), el = clamp(el0 + pitch, m.ground ? 0.02 : -0.5, 1.2);
    tg.set(x, y, z); cam.position.set(Math.sin(A) * Math.cos(el), Math.sin(el), Math.cos(A) * Math.cos(el)).multiplyScalar(d).add(tg); cam.lookAt(tg);
    cam.setViewOffset(W, H, -W * sx, -H * sy, W, H); cam.updateMatrixWorld();
    chs.forEach((e, i) => { const o = Math.min(CHAPITRES[i][0] < 0 ? 1 : clamp((p - CHAPITRES[i][0]) / 0.025), clamp((CHAPITRES[i][1] - p) / 0.025)); e.style.opacity = o; e.style.visibility = o > 0.02 ? "visible" : "hidden"; });
    const lo = clamp((boom - 0.85) / 0.15); lab.style.opacity = lo;
    if (lo) {
      m.root.updateMatrixWorld(true); let prev = -1e9; const X = Math.min(tall ? W * 0.68 : W * 0.82, W - 10 - Math.max(...labels.map((q) => (q.w ||= q.d.offsetWidth))));
      labels.map((q) => { const b = q.box ??= boite(q.l); v.copy(b).applyMatrix4(q.l.matrixWorld).project(cam); return { ...q, x: (v.x * 0.5 + 0.5) * W, y: (-v.y * 0.5 + 0.5) * H }; }).sort((a, b) => a.y - b.y).forEach((q) => { const Y = Math.max(q.y, prev + 24); prev = Y; q.d.style.transform = `translate(${X}px,${Y - 11}px)`; q.i.style.width = `${Math.max(10, X - q.x - 10)}px`; });
    }
    m.root.updateMatrixWorld(true);
    for (const q of pts) {
      v.set(...q.a.at).applyMatrix4(m.root.matrixWorld).project(cam); const o = fin * (focus && focus !== q ? 0 : 1);
      q.b.style.transform = `translate(${(v.x * 0.5 + 0.5) * W}px,${(-v.y * 0.5 + 0.5) * H}px)`; q.b.style.opacity = o; q.b.style.visibility = o > 0.05 ? "visible" : "hidden";
    }
    gl.render(scene, cam);
  }
  // bord droit de chaque couche (point d'accroche de la légende)
  function boite(l) { const b = new THREE.Box3(), inv = l.matrixWorld.clone().invert(); l.updateMatrixWorld(true); l.traverse((o) => { if (o.isMesh) { o.geometry.computeBoundingBox(); b.union(o.geometry.boundingBox.clone().applyMatrix4(o.matrixWorld).applyMatrix4(inv)); } }); return new THREE.Vector3(b.max.x * 0.96, (b.min.y + b.max.y) / 2 * (cfg.model === "watch" ? 0 : 1), cfg.model === "sofa" ? b.max.z * 0.8 : 0); }

  let last = 0, lent = 0, vu = true, pret = false;
  new IntersectionObserver((e) => (vu = e.at(-1).isIntersecting)).observe(track);
  function boucle(ms) {
    requestAnimationFrame(boucle); const dt = Math.min(0.1, (ms - last) / 1000); last = ms; if (!vu && pret) return;
    p = still || !pret ? but() : p + (but() - p) * (1 - Math.exp(-dt * 7)); image(still ? 0 : ms / 1000, dt);
    if (!pret) { pret = true; root.classList.add("p3-on"); }
    lent = dt > 0.034 ? lent + 1 : Math.max(0, lent - 1); if (lent > 45 && dpr > 1) { dpr = Math.max(1, dpr - 0.5); lent = 0; size(); }
  }
  requestAnimationFrame(boucle);
}

// La 3D n'est chargée que lorsque la section approche de l'écran
const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { io.unobserve(e.target); start(e.target); } }), { rootMargin: "80% 0px" });
document.querySelectorAll("[data-p3d]").forEach((r) => io.observe(r));
