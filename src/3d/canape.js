// Canapé : piètement, structure bois, sangles, mousse, assises, dossier et coussins.
import * as THREE from "three";
import { cv, wrap, mesh, extr, roundRect, smooth, rnd, clamp, leather } from "./outils.js";

/* Tissus : chaque texture est grise, la couleur vient du choix du visiteur. */
const TISSUS = {
  boucle: () => cv(1024, 1024, (c, w) => {
    c.fillStyle = "#6e6e6e"; c.fillRect(0, 0, w, w); c.lineCap = "round";
    for (let i = 0; i < 15000; i++) {
      const k = i / 15000, x = rnd() * w, y = rnd() * w, r = 5 + rnd() * 8, a = rnd() * 7, l = 2.2 + rnd() * 3, g = 95 + k * 105 + rnd() * 45 | 0;
      for (const ox of x < 20 ? [0, w] : x > w - 20 ? [0, -w] : [0]) for (const oy of y < 20 ? [0, w] : y > w - 20 ? [0, -w] : [0]) {
        c.lineWidth = 5.5; c.strokeStyle = `rgba(48,48,48,${0.25 + 0.2 * k})`; c.beginPath(); c.arc(x + ox + 1.2, y + oy + 1.8, r, a, a + l); c.stroke();
        c.lineWidth = 3.6; c.strokeStyle = `rgb(${g},${g},${g})`; c.beginPath(); c.arc(x + ox, y + oy, r, a, a + l); c.stroke();
      }
    }
  }),
  lin: () => cv(1024, 1024, (c, w) => {
    const n = 128, d = w / n, A = Array.from({ length: n }, () => 0.75 + rnd() * 0.5), B = Array.from({ length: n }, () => 0.75 + rnd() * 0.5);
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const up = (x + y) & 1, g = (up ? A[x] : B[y]) * (168 + rnd() * 34), q = c.createLinearGradient(x * d, y * d, up ? x * d + d : x * d, up ? y * d : y * d + d);
      q.addColorStop(0, `rgb(${g * 0.55},${g * 0.55},${g * 0.55})`); q.addColorStop(0.5, `rgb(${g},${g},${g})`); q.addColorStop(1, `rgb(${g * 0.55},${g * 0.55},${g * 0.55})`); c.fillStyle = q; c.fillRect(x * d, y * d, d + 0.5, d + 0.5);
    }
  }),
  velours: () => cv(512, 512, (c, w) => { c.fillStyle = "#b4b4b4"; c.fillRect(0, 0, w, w); for (let i = 0; i < 60000; i++) { const g = 140 + rnd() * 90 | 0; c.fillStyle = `rgba(${g},${g},${g},.5)`; c.fillRect(rnd() * w, rnd() * w, 1.2, 2 + rnd() * 3); } }),
  cuir: () => leather(30),
};
const REGLAGES = {
  boucle: { bump: 5, rough: 1, sheen: 0.55, rep: 4.2, map: 1 },
  lin: { bump: 1.6, rough: 0.95, sheen: 0.25, rep: 5, map: 1 },
  velours: { bump: 0.5, rough: 0.8, sheen: 0.8, rep: 4, map: 1 },
  cuir: { bump: 1.1, rough: 0.42, sheen: 0, rep: 5, map: 0 },
};

/* Volume rembourré : boîte arrondie, bombée, aux faces légèrement irrégulières. UV en mètres. */
function coussin(w, h, d, r, bombe = 0, seed = 1, seg = [44, 16, 36]) {
  const g = new THREE.BoxGeometry(w, h, d, ...seg), p = g.attributes.position, u = g.attributes.uv, n = g.attributes.normal;
  // répartition cosinus : plus de points près des bords arrondis
  const q = (x, H) => H * Math.sin((clamp(x / H, -1, 1) * Math.PI) / 2);
  for (let i = 0; i < p.count; i++) {
    const X = q(p.getX(i), w / 2), Y = q(p.getY(i), h / 2), Z = q(p.getZ(i), d / 2);
    const ix = clamp(X, -w / 2 + r, w / 2 - r), iy = clamp(Y, -h / 2 + r, h / 2 - r), iz = clamp(Z, -d / 2 + r, d / 2 - r);
    let a = X - ix, b = Y - iy, c = Z - iz; const L = Math.hypot(a, b, c) || 1; a *= r / L; b *= r / L; c *= r / L;
    const fx = 1 - (2 * X / w) ** 2, fy = 1 - (2 * Y / h) ** 2, fz = 1 - (2 * Z / d) ** 2;
    const o = 0.006 * (Math.sin(X * 9 + seed * 2) * Math.sin(Z * 8 + seed) + 0.6 * Math.sin(X * 21 + Z * 17 + seed * 5) + 0.5 * Math.sin(Y * 23 + X * 7 + seed));
    const px = ix + a * (1 + (bombe * 0.35 * Math.max(0, fy * fz)) / r), py = iy + b * (1 + (bombe * Math.sqrt(Math.max(0, fx * fz))) / r) + (Math.abs(b) > r * 0.5 ? Math.sign(b) * o : 0), pz = iz + c * (1 + (bombe * 0.5 * Math.sqrt(Math.max(0, fx * fy))) / r) + (Math.abs(c) > r * 0.5 ? Math.sign(c) * o : 0);
    const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i));
    if (ay > 0.5) u.setXY(i, px, pz); else if (ax > 0.5) u.setXY(i, pz, py); else u.setXY(i, px, py);
    p.setXYZ(i, px, py, pz);
  }
  return smooth(g);
}
function passepoil(w, d, r, m, y) { // couture gansée autour d'un coussin
  const pts = roundRect(w, d, r).getPoints(14).map((a) => new THREE.Vector3(a.x, y, a.y));
  return mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true, "centripetal"), 260, 0.0055, 8, true), m);
}
function oreiller(s, e, seed) {
  const g = new THREE.BoxGeometry(s, s, e, 36, 36, 2), p = g.attributes.position, u = g.attributes.uv;
  for (let i = 0; i < p.count; i++) {
    let x = p.getX(i) / (s / 2), y = p.getY(i) / (s / 2); const z = Math.sign(p.getZ(i)) * (Math.abs(p.getZ(i)) > 0.001 ? 1 : 0);
    const t = Math.pow(Math.max(0, (1 - x ** 4) * (1 - y ** 4)), 0.42), k = 1 - 0.07 * (1 - Math.abs(x * y)) * Math.max(Math.abs(x), Math.abs(y)) ** 6;
    const pli = 0.05 * Math.sin(Math.atan2(y, x) * 9 + seed) * Math.max(Math.abs(x), Math.abs(y)) ** 3 * t;
    p.setXYZ(i, (x * k * s) / 2, (y * k * s) / 2, z * (e / 2) * (t + pli)); u.setXY(i, (x * s) / 2, (y * s) / 2);
  }
  return smooth(g);
}

export function build() {
  const root = new THREE.Group(), L = {};
  const couche = (k, y, label) => { const g = new THREE.Group(); g.userData = { y, label }; root.add(g); return (L[k] = g); };
  couche("pied", 0, "Piètement noyer"); couche("bois", 0.32, "Structure bois massif"); couche("sangle", 0.62, "Sangles élastiques"); couche("mousse", 0.96, "Mousse haute résilience");
  couche("assise", 1.36, "Assises rembourrées"); couche("dossier", 1.72, "Dossier et accoudoirs"); couche("coussin", 2.12, "Coussins déco");

  const tissu = new THREE.MeshPhysicalMaterial({ roughness: 1, sheenRoughness: 0.55 }), gansee = tissu.clone(), deco = new THREE.MeshPhysicalMaterial({ roughness: 0.95, sheen: 0.3, sheenRoughness: 0.6 });
  const noyer = cv(1024, 256, (c, w, h) => {
    c.fillStyle = "#6b452b"; c.fillRect(0, 0, w, h);
    for (let i = 0; i < 420; i++) { const y = rnd() * h, a = 2 + rnd() * 7, f = 1 + rnd() * 2, o = rnd() * 7, d = rnd() < 0.6; c.strokeStyle = d ? `rgba(38,20,10,${0.08 + rnd() * 0.3})` : `rgba(176,122,78,${rnd() * 0.24})`; c.lineWidth = 0.5 + rnd() * 2.2; c.beginPath(); for (let x = 0; x <= w; x += 16) c.lineTo(x, y + Math.sin((x / w) * Math.PI * 2 * Math.round(f) + o) * a); c.stroke(); }
    for (let i = 0; i < 2600; i++) { c.fillStyle = "rgba(28,14,7,.35)"; c.fillRect(rnd() * w, rnd() * h, 5 + rnd() * 16, 0.8); }
  }, true);
  wrap(noyer);
  const bois = new THREE.MeshPhysicalMaterial({ map: noyer, bumpMap: noyer, bumpScale: 0.35, roughness: 0.42, clearcoat: 0.25, clearcoatRoughness: 0.4 });
  const pin = new THREE.MeshStandardMaterial({ map: noyer, color: "#ffe0b8", emissive: "#a5794a", emissiveIntensity: 0.38, roughness: 0.7 });
  const planche = (w, h, d, m, r = 0.006) => { const o = extr(roundRect(w, h, Math.min(w, h) * 0.18), d - 2 * r, m, r, 3), u = o.geometry.attributes.uv, p = o.geometry.attributes.position, lx = w >= d; for (let i = 0; i < p.count; i++) { p.setZ(i, p.getZ(i) - d / 2 + r); u.setXY(i, (lx ? p.getX(i) : p.getZ(i)) * 0.9, ((lx ? p.getZ(i) : p.getX(i)) + p.getY(i)) * 2.4); } return o; };
  const pose = (g, o, x, y, z) => { o.position.set(x, y, z); g.add(o); return o; };
  const W = 2.5, D = 0.98;

  // piètement : socle fuselé + patins
  pose(L.pied, planche(W - 0.16, 0.05, D - 0.16, bois, 0.012), 0, 0.085, 0);
  for (const x of [-1, 1]) for (const z of [-1, 1]) { const f = mesh(new THREE.CylinderGeometry(0.034, 0.022, 0.07, 40), bois); pose(L.pied, f, x * (W / 2 - 0.2), 0.035, z * (D / 2 - 0.18)); }
  // structure
  for (const z of [-1, 1]) pose(L.bois, planche(W - 0.26, 0.09, 0.035, pin), 0, 0.17, z * (D / 2 - 0.12));
  for (let i = 0; i < 5; i++) pose(L.bois, planche(0.035, 0.08, D - 0.27, pin), -W / 2 + 0.15 + ((W - 0.3) * i) / 4, 0.17, 0);
  for (const x of [-1, 1]) for (const z of [-1, 1]) { const v = mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.006, 20), new THREE.MeshStandardMaterial({ color: "#b8b2aa", metalness: 1, roughness: 0.3 })); v.rotation.x = Math.PI / 2; pose(L.bois, v, x * (W / 2 - 0.15), 0.17, z * (D / 2 - 0.1)); }
  // sangles tressées
  {
    const t = wrap(cv(128, 128, (c, w) => { c.fillStyle = "#39332e"; c.fillRect(0, 0, w, w); for (let y = 0; y < w; y += 4) { c.fillStyle = y % 8 ? "#4a433c" : "#2d2824"; c.fillRect(0, y, w, 2); } c.fillStyle = "#b9895f"; c.fillRect(20, 0, 7, w); c.fillRect(101, 0, 7, w); }, true), 1, 9);
    const m = new THREE.MeshStandardMaterial({ map: t, bumpMap: t, bumpScale: 0.8, roughness: 0.9, side: 2 }), wide = W - 0.32, deep = D - 0.26;
    const bande = (len, k, x) => { const g = new THREE.PlaneGeometry(0.065, len, 1, 80).rotateX(-Math.PI / 2), p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setY(i, 0.0045 * Math.sin((p.getZ(i) / len) * Math.PI * k + (x ? Math.PI : 0))); g.computeVertexNormals(); return mesh(g, m); };
    for (let i = 0; i < 17; i++) pose(L.sangle, bande(deep, 7, i % 2), -wide / 2 + (wide * (i + 0.5)) / 17, 0.235, 0);
    for (let j = 0; j < 6; j++) { const b = bande(wide, 17, j % 2); b.rotation.y = Math.PI / 2; pose(L.sangle, b, 0, 0.235, -deep / 2 + (deep * (j + 0.5)) / 6); }
  }
  // assises : mousse + housse
  const pores = wrap(cv(512, 512, (c, w) => { c.fillStyle = "#cfcfcf"; c.fillRect(0, 0, w, w); for (let i = 0; i < 9000; i++) { const r = 0.6 + rnd() * 2.6, g = 70 + rnd() * 90 | 0; c.fillStyle = `rgba(${g},${g},${g},.7)`; c.beginPath(); c.arc(rnd() * w, rnd() * w, r, 0, 7); c.fill(); } }), 4, 4);
  const mousse = new THREE.MeshStandardMaterial({ color: "#f0d9a4", roughness: 1, bumpMap: pores, bumpScale: 2 });
  const aw = 0.25, sw = (W - 2 * aw) / 3;
  for (let i = 0; i < 3; i++) {
    const x = (i - 1) * sw, z = 0.08;
    pose(L.mousse, mesh(coussin(sw - 0.05, 0.13, 0.7, 0.022, 0.004, i, [24, 8, 24]), mousse), x, 0.375, z);
    const c = pose(L.assise, mesh(coussin(sw - 0.006, 0.2, 0.8, 0.068, 0.028, i + 1), tissu), x, 0.375, z);
    c.add(passepoil(sw - 0.008, 0.802, 0.068, gansee, 0.045));
  }
  // carcasse habillée : ceinture, dossier, accoudoirs
  pose(L.dossier, mesh(coussin(W - 0.05, 0.19, D - 0.05, 0.06, 0.004, 5), tissu), 0, 0.2, 0);
  pose(L.dossier, mesh(coussin(W - 0.06, 0.6, 0.19, 0.085, 0.012, 6, [60, 24, 12]), tissu), 0, 0.43, -D / 2 + 0.12);
  for (const s of [-1, 1]) { pose(L.dossier, mesh(coussin(aw, 0.46, D - 0.01, 0.105, 0.012, 7 + s, [20, 24, 40]), tissu), s * (W / 2 - aw / 2), 0.35, 0); }
  for (let i = 0; i < 3; i++) { const b = pose(L.dossier, mesh(coussin(sw - 0.012, 0.4, 0.2, 0.085, 0.032, 10 + i, [40, 28, 14]), tissu), (i - 1) * sw, 0.63, -0.235); b.rotation.x = -0.16; }
  // coussins déco
  for (const [x, z, ry, rz, s, k] of [[-0.8, 0.0, 0.32, 0.16, 0.47, 1], [-0.52, 0.09, 0.12, -0.1, 0.38, 2], [0.8, 0.0, -0.36, -0.13, 0.46, 3]]) { const o = pose(L.coussin, mesh(oreiller(s, 0.17, k), k === 2 ? tissu : deco), x, 0.485 + s / 2 - 0.015, z); o.rotation.set(-0.3, ry, rz); }

  const cache = {};
  const texture = (f) => (cache[f] ??= wrap(TISSUS[f](), REGLAGES[f].rep, REGLAGES[f].rep));
  deco.map = deco.bumpMap = wrap(TISSUS.lin(), 6, 6); deco.bumpScale = 1.6;
  return {
    root, layers: Object.values(L), ground: true, width: W,
    setMaterial({ color, finish }) {
      const f = REGLAGES[finish] ? finish : "lin", r = REGLAGES[f], c = new THREE.Color(color), t = texture(f);
      for (const m of [tissu, gansee]) {
        m.color.copy(c).multiplyScalar((c.getHSL({}).l > 0.5 ? 1 : 0.66) * (r.map ? (f === "boucle" ? 1.5 : 1.35) : 0.95)); m.map = r.map ? t : null; m.bumpMap = t; m.bumpScale = r.bump; m.roughness = r.rough; m.sheen = r.sheen; m.sheenColor.copy(c).lerp(new THREE.Color("#fff"), c.getHSL({}).l > 0.5 ? 0.45 : 0.12); m.clearcoat = f === "cuir" ? 0.15 : 0; m.needsUpdate = true;
      }
      gansee.color.multiplyScalar(0.8);
      // coussins déco : toujours neutres, plus clairs que le tissu s'il est foncé, plus foncés s'il est clair
      const clair = c.getHSL({}).l > 0.5; deco.color.copy(c).lerp(new THREE.Color(clair ? "#7d6247" : "#d8c8ab"), clair ? 0.55 : 0.75).multiplyScalar(1.35); deco.sheenColor.copy(deco.color);
    },
    pose() {},
    views: {
      hero: { az: 0.52, el: 0.17, w: 2.9, h: 1.35, t: [0, 0.4, 0] },
      macro: { az: -0.55, el: 0.3, w: 1.5, h: 0.95, t: [-0.5, 0.48, 0.1] },
      explode: { az: 0.55, el: 0.24, w: 3.0, h: 3.25, t: [0, 1.36, 0] },
      config: { az: -0.42, el: 0.2, w: 2.95, h: 1.3, t: [0, 0.4, 0] },
    },
    anchors: {
      assise: { at: [0.1, 0.5, 0.3], az: 0.15, el: 0.42, w: 1.3, h: 0.9 }, dossier: { at: [0.72, 0.76, -0.1], az: 0.3, el: 0.2, w: 1.25, h: 0.9 },
      accoudoir: { at: [-1.13, 0.56, 0.36], az: -0.75, el: 0.22, w: 1.2, h: 0.85 }, pied: { at: [1.0, 0.07, 0.4], az: 0.55, el: 0.03, w: 0.8, h: 0.55 }, coussin: { at: [-0.66, 0.72, 0.13], az: -0.1, el: 0.2, w: 1.0, h: 0.75 },
    },
  };
}
