// Montre : boîte acier, lunette, cadran à phase de lune, mouvement et bracelet.
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { cv, wrap, metal, mesh, lathe, disc, flatUV, extr, rnd, clamp } from "./outils.js";

export function build({ env, maxTex, coarse, brand }) {
const BRAND = brand.toUpperCase().slice(0, 14), root = new THREE.Group();
const brush = vertical => cv(512, 512, (c, w) => {
  c.fillStyle = '#808080'; c.fillRect(0, 0, w, w);
  for (let i = 0; i < 2600; i++) { const g = rnd() * 255 | 0, a = rnd() * w, b = rnd() * w, l = 90 + rnd() * 420; c.fillStyle = `rgba(${g},${g},${g},.35)`; for (const o of [0, -w]) if (vertical) c.fillRect(a, b + o, 1, l); else c.fillRect(b + o, a, l, 1); }
});
const bV = wrap(brush(false), 4, 1), bU = wrap(brush(true));
const M = {
  polish: metal('#e4e3e4', .045), satin: metal('#c3c2c5', .27, { bumpMap: bV, bumpScale: .5 }), link: metal('#c3c2c5', .27, { bumpMap: bU, bumpScale: .6 }),
  rose: metal('#dfa68d', .06), roseSatin: metal('#d9a189', .27, { bumpMap: bV, bumpScale: .5 }),
  brass: metal('#d9ad6c', .2), blue: metal('#2f4fae', .14), ruby: new THREE.MeshPhysicalMaterial({ color: '#b00a34', roughness: .05, clearcoat: 1, emissive: '#42000e' }),
  glass: new THREE.MeshPhysicalMaterial({ color: '#000', roughness: .01, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, envMap: env, specularIntensity: .4 }),
};
const crescentShape = (r, f = -.6) => { const s = new THREE.Shape(); s.absarc(0, 0, r, f + .955, f - .955 + 2 * Math.PI, false); s.absarc(r * .5 * Math.cos(f), r * .5 * Math.sin(f), r * .82, f - 1.476, f + 1.476, true); s.closePath(); return s; };
// vis à fente, bleuie
function screw(r, m = M.blue) { const s = new THREE.Shape().absarc(0, 0, r, 0, 2 * Math.PI, false), g = new THREE.Group(); g.add(extr(s, r * .4, m, r * .16)); const f = mesh(new THREE.PlaneGeometry(r * 1.7, r * .26), new THREE.MeshBasicMaterial({ color: '#05060c' }), false); f.position.z = r * .56 + .0006; g.add(f); g.rotation.z = rnd() * 3; return g; }
function jewel(r) { const g = new THREE.Group(); g.add(lathe([[r * .72, .004], [r * .8, .012], [r, .012], [r * 1.06, .004], [r * 1.06, 0]], M.brass, 48), lathe([[r * .2, .002], [r * .3, .007], [r * .6, .012], [r * .74, .008], [r * .74, 0]], M.ruby, 48)); return g; }

/* ---------- La montre ---------- */
const watch = new THREE.Group(); root.add(watch);
const layer = z => { const g = new THREE.Group(); g.userData.z = z; watch.add(g); return g; };
// z = distance de chaque couche quand la montre est éclatée
const L = { glass: layer(4.3), bezel: layer(3.3), hands: layer(2.35), dial: layer(1.45), moon: layer(.55), move: layer(-.75), body: layer(-2.3), back: layer(-4) };

L.glass.add(lathe([[0, .245], [.4, .238], [.7, .22], [.84, .195], [.86, .16], [.8, .15], [0, .17]], M.glass, 96));
L.glass.children[0].castShadow = false; L.glass.children[0].renderOrder = 8;

L.bezel.add(
  lathe([[.852, .07], [.862, .186], [.868, .192], [.876, .192], [.882, .186]], M.polish, 200),      // rehaut et lèvre
  lathe([[.882, .186], [.888, .178], [.935, .163], [.94, .158]], M.roseSatin, 200),                 // plage satinée
  lathe([[.94, .158], [.944, .163], [.955, .161], [.972, .149], [.984, .13], [.988, .112]], M.rose, 200), // jonc poli
  lathe([[.988, .064], [.98, .055], [.86, .055], [.852, .07]], M.rose, 200));
{ // tranche cannelée, façon pièce de monnaie
  const s = new THREE.Shape(), n = 144 * 6;
  for (let i = 0; i < n; i++) { const a = i / n * 2 * Math.PI, q = 1.0 - .011 * Math.pow(Math.abs(Math.sin(i / 6 * Math.PI)), .7) * 1; s[i ? 'lineTo' : 'moveTo'](Math.cos(a) * (2 - 1.0 - (1 - q)), Math.sin(a) * q); }
  s.closePath(); s.holes.push(new THREE.Path().absarc(0, 0, .95, 0, 2 * Math.PI, false));
  const e = extr(s, .036, M.rose, .005, 2, .3); e.position.z = .069; L.bezel.add(e);
}

// Aiguilles dauphine : une facette polie, une facette satinée
const goldP = metal('#f3c3a7', .05), goldS = metal('#eab596', .3);
function hand(len, w, tail = .17) {
  const z = .022, e = -.007, y = len * .14, g = new THREE.Group();
  for (const [sd, m] of [[-1, goldP], [1, goldS]]) {
    const A = [0, len, 0], B = [sd * w, y, 0], C = [0, -tail, 0], O = [0, y, z], a = [0, len, e], b = [sd * w, y, e], c = [0, -tail, e];
    const f = [A, B, O, B, C, O, A, a, b, A, b, B, B, b, c, B, c, C, a, c, b].flat(), q = new THREE.BufferGeometry();
    q.setAttribute('position', new THREE.Float32BufferAttribute(f, 3)); q.computeVertexNormals();
    if (sd > 0) { for (let i = 0; i < f.length; i += 9) for (let k = 0; k < 3; k++) { const t = f[i + 3 + k]; f[i + 3 + k] = f[i + 6 + k]; f[i + 6 + k] = t; } q.setAttribute('position', new THREE.Float32BufferAttribute(f, 3)); q.computeVertexNormals(); }
    const o = mesh(q, m.clone()); o.material.side = 2; g.add(o);
  }
  return g;
}
const hh = hand(.46, .043), mh = hand(.735, .034), sh = new THREE.Group();
hh.position.z = .1; mh.position.z = .122; sh.position.z = .15;
{
  const s = new THREE.Shape(); s.moveTo(-.0035, .8); s.lineTo(.0035, .8); s.lineTo(.0065, -.2); s.lineTo(-.0065, -.2); s.closePath();
  sh.add(extr(s, .003, M.blue, .001, 1));
  const c = extr(crescentShape(.05, Math.PI / 2), .004, M.blue, .0025); c.position.set(0, -.235, -.001); sh.add(c);
  sh.add(lathe([[0, .016], [.018, .015], [.027, .01], [.031, 0], [.031, -.05]], M.rose, 48), lathe([[0, .019], [.009, .018], [.011, .014]], M.polish, 32));
}
hh.rotation.z = -(10 + 8 / 60) / 12 * 2 * Math.PI; mh.rotation.z = -8 / 60 * 2 * Math.PI;
L.hands.add(hh, mh, sh);

// Cadran : brossage soleil par anisotropie, impressions dessinées au canvas
const dialTex = {}, DS = Math.min(maxTex, coarse ? 2048 : 4096);
function dialMap(name) {
  const base = new THREE.Color(name), ton = [`#${base.clone().multiplyScalar(1.05).getHexString()}`, `#${base.clone().multiplyScalar(.1).getHexString()}`];
  return dialTex[name] ??= (() => {
    const t = cv(DS, DS, (c, W0) => {
      const w = 2048, K = W0 / w, [a, b] = ton; c.scale(K, K); c.translate(w / 2, w / 2);
      const g = c.createRadialGradient(0, 0, 0, 0, 0, w / 2); g.addColorStop(0, a); g.addColorStop(.55, a); g.addColorStop(1, b);
      c.fillStyle = g; c.fillRect(-w / 2, -w / 2, w, w);
      for (let i = 0; i < 1500; i++) { c.rotate(2.39996); c.strokeStyle = i % 2 ? 'rgba(255,255,255,.035)' : 'rgba(0,0,0,.06)'; c.lineWidth = 1 + i % 3; c.beginPath(); c.moveTo(50, 0); c.lineTo(w / 2, 0); c.stroke(); }
      c.setTransform(K, 0, 0, K, W0 / 2, W0 / 2);
      { // piste des minutes en retrait, compteur de lune azuré
        c.lineWidth = 62; c.strokeStyle = 'rgba(0,0,0,.28)'; c.beginPath(); c.arc(0, 0, w * .468, 0, 7); c.stroke();
        c.lineWidth = 1.5; c.strokeStyle = 'rgba(255,214,196,.5)'; c.beginPath(); c.arc(0, 0, w * .4525, 0, 7); c.stroke();
        const y = w / 2 * .47, q = w / 2 * .335; c.fillStyle = 'rgba(0,0,0,.34)'; c.beginPath(); c.arc(0, y, q, 0, 7); c.fill();
        for (let i = 6; i < q; i += 5) { c.lineWidth = 1.6; c.strokeStyle = i % 2 ? 'rgba(255,220,205,.10)' : 'rgba(255,220,205,.06)'; c.beginPath(); c.arc(0, y, i, 0, 7); c.stroke(); }
        c.fillStyle = '#fbe3d6'; for (let i = 0; i < 59; i++) { const a = i / 59 * 2 * Math.PI; if (Math.sin(a) < .02) continue; c.beginPath(); c.arc(Math.cos(a) * (q - 22), y + Math.sin(a) * (q - 22), i % 5 ? 2.2 : 4, 0, 7); c.fill(); }
      }
      c.fillStyle = '#fbe3d6'; c.strokeStyle = '#fbe3d6';
      for (let i = 0; i < 240; i++) { c.save(); c.rotate(i / 120 * Math.PI); const M5 = i % 20 === 0, m1 = i % 4 === 0; c.globalAlpha = m1 ? 1 : .6; c.fillRect(-(M5 ? 3 : 1.5), -w * .481, M5 ? 6 : 3, m1 ? 32 : 16); c.restore(); }
      c.textAlign = 'center';
      c.font = '500 92px Bodoni, Didot, serif'; c.letterSpacing = '9px'; c.fillText(BRAND, 4, -360);
      c.font = '500 34px Instrument, sans-serif'; c.letterSpacing = '5px'; c.fillText('Automatique', 2, -306);
            c.font = 'italic 500 40px Bodoni, serif'; c.letterSpacing = '1px'; c.fillText('Phase de lune', 0, w / 2 * .47 + 100);
      c.font = '500 30px Instrument, sans-serif'; c.fillText('29 ½', 0, w / 2 * .47 + 152);
    });
    t.colorSpace = THREE.SRGBColorSpace; return t;
  })();
}
const perl = cv(1024, 1024, (c, w) => {
  c.fillStyle = '#808080'; c.fillRect(0, 0, w, w); const d = 34;
  for (let y = -1; y < 38; y++) for (let x = -1; x < 32; x++) { const X = x * d + (y & 1) * d / 2, Y = y * d * .82; c.fillStyle = '#7c7c7c'; c.beginPath(); c.arc(X, Y, 21, 0, 7); c.fill(); for (let q = 2; q < 21; q += 2.4) { const g = 95 + rnd() * 80 | 0; c.strokeStyle = `rgb(${g},${g},${g})`; c.lineWidth = 1.3; c.beginPath(); c.arc(X, Y, q, 0, 7); c.stroke(); } }
});
const aniso = cv(512, 512, (c, w) => {
  const d = c.createImageData(w, w);
  for (let y = 0; y < w; y++) for (let x = 0; x < w; x++) { const a = Math.atan2(w / 2 - y, x - w / 2), i = (y * w + x) * 4; d.data.set([Math.cos(a) * 127 + 128, Math.sin(a) * 127 + 128, 255, 255], i); }
  c.putImageData(d, 0, 0);
});
const dialMat = new THREE.MeshPhysicalMaterial({ metalness: .85, roughness: .46, anisotropy: .8, anisotropyMap: aniso, envMapIntensity: 1.1 });
const DR = .87, my = -.47 * DR;
dialMat.bumpMap = cv(1024, 1024, (c, w) => {
  c.fillStyle = '#808080'; c.fillRect(0, 0, w, w); const y = w / 2 + w / 2 * .47;
  c.lineWidth = 2; for (let i = 3; i < w * .1675; i += 5) { c.strokeStyle = '#b8b8b8'; c.beginPath(); c.arc(w / 2, y, i, 0, 7); c.stroke(); c.strokeStyle = '#484848'; c.beginPath(); c.arc(w / 2, y, i + 2, 0, 7); c.stroke(); }
}); dialMat.bumpScale = .7;
{
  const s = new THREE.Shape().absarc(0, 0, DR, 0, Math.PI * 2), o = new THREE.Path(), r = .255;
  o.moveTo(-r, my); o.absarc(0, my, r, Math.PI, 0, true); o.absarc(r - .095, my, .095, 0, Math.PI, false); o.lineTo(-r + .19, my); o.absarc(-r + .095, my, .095, 0, Math.PI, false);
  s.holes.push(o);
  const face = mesh(flatUV(new THREE.ShapeGeometry(s, 96), DR), dialMat, false); face.position.z = .06; L.dial.add(face);
  const body = extr(s, .025, [metal('#cdb7a4', .32, { bumpMap: wrap(perl.clone(), .6, .6), bumpScale: .25 }), M.brass], 0); body.position.z = .034; L.dial.add(body);
  // cerclages rapportés : guichet de lune et compteur
  const pts = o.getPoints(40).map(p => new THREE.Vector3(p.x, p.y, .063));
  L.dial.add(mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true, 'catmullrom', .1), 400, .0055, 10, true), goldP));
  const rg = lathe([[.285, .058], [.286, .068], [.2895, .071], [.2935, .068], [.2945, .058]], goldP, 160); rg.position.y = my; L.dial.add(rg);
  // croissant appliqué
  const cr = extr(crescentShape(.036), .008, [goldS, goldP], .004); cr.position.set(0, .435, .062); L.dial.add(cr);
  // index facettés : dessus satiné, chanfreins polis, pastille sombre
  const q = new THREE.Shape(); q.moveTo(-.0205, .085); q.lineTo(.0205, .085); q.lineTo(.0145, -.085); q.lineTo(-.0145, -.085); q.closePath();
  const ink = new THREE.MeshPhysicalMaterial({ color: '#120306', roughness: .15, clearcoat: 1 });
  for (let i = 0; i < 12; i++) {
    if (i === 6) continue;
    for (const dx of i === 0 ? [-.027, .027] : [0]) {
      const h = new THREE.Group(), b = extr(q, .02, [goldS, goldP], .0085, 1, .1), k = mesh(new THREE.PlaneGeometry(.006, .11), ink, false);
      b.position.set(dx, .7, .0685); k.position.set(dx, .7, .0975); h.add(b, k); h.rotation.z = -i / 6 * Math.PI; L.dial.add(h);
    }
  }
}

function gear(r, teeth, spokes, hole = .03, depth = .02, m = M.brass) {
  const s = new THREE.Shape(), h = r * .1;
  for (let i = 0; i < teeth; i++) for (const [f, q] of [[0, r - h], [.3, r - h * .6], [.42, r], [.62, r], [.75, r - h * .6]]) { const a = (i + f) / teeth * 2 * Math.PI; s[i || f ? 'lineTo' : 'moveTo'](Math.cos(a) * q, Math.sin(a) * q); }
  s.closePath(); s.holes.push(new THREE.Path().absarc(0, 0, hole, 0, 2 * Math.PI, false));
  if (spokes) for (let i = 0; i < spokes; i++) {
    const a = i / spokes * 2 * Math.PI, w = Math.PI / spokes, p = new THREE.Path();
    p.absarc(0, 0, r * .74, a - w * .78, a + w * .78, false); p.absarc(0, 0, r * .3, a + w * .45, a - w * .45, true); p.closePath(); s.holes.push(p);
  }
  return extr(s, depth, m, .003);
}

const moonTex = cv(1024, 1024, (c, w) => {
  const g0 = c.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2); g0.addColorStop(0, '#22306b'); g0.addColorStop(1, '#0a1030'); c.fillStyle = g0; c.fillRect(0, 0, w, w); c.fillStyle = '#f9d3b4';
  for (let i = 0; i < 150; i++) { const x = rnd() * w, y = rnd() * w, r = 1 + rnd() * 2.4; c.globalAlpha = .45 + rnd() * .55; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); if (i % 9 === 0) { c.fillRect(x - 11, y - .8, 22, 1.6); c.fillRect(x - .8, y - 11, 1.6, 22); } }
  c.globalAlpha = 1;
});
const moonFace = cv(256, 256, (c, w) => {
  const g = c.createRadialGradient(90, 80, 10, 128, 128, 140); g.addColorStop(0, '#fff6e8'); g.addColorStop(.7, '#f0c9a6'); g.addColorStop(1, '#c98f68'); c.fillStyle = g; c.fillRect(0, 0, w, w);
  for (let i = 0; i < 46; i++) { const x = rnd() * w, y = rnd() * w, r = 3 + Math.pow(rnd(), 3) * 30, k = c.createRadialGradient(x, y, 0, x, y, r); k.addColorStop(0, 'rgba(150,98,70,.42)'); k.addColorStop(.8, 'rgba(160,108,78,.3)'); k.addColorStop(.9, 'rgba(255,246,230,.4)'); k.addColorStop(1, 'rgba(255,246,230,0)'); c.fillStyle = k; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); }
});
moonFace.colorSpace = THREE.SRGBColorSpace;
moonTex.colorSpace = THREE.SRGBColorSpace;
const moon = new THREE.Group(); moon.position.set(0, my, .01); L.moon.add(moon);
moon.add(gear(.36, 59, 0, .02, .012, M.rose));
{ const f = mesh(new THREE.CircleGeometry(.315, 64), new THREE.MeshStandardMaterial({ map: moonTex, roughness: .35, metalness: .2, emissiveMap: moonTex, emissive: '#fff', emissiveIntensity: .25 }), false); f.position.z = .017; moon.add(f);
  for (const s of [-1, 1]) { const g = new THREE.SphereGeometry(.069, 40, 20, 0, Math.PI * 2, 0, Math.PI / 2).rotateX(Math.PI / 2); flatUV(g, .069); g.scale(1, 1, .09); const m = mesh(g, new THREE.MeshStandardMaterial({ map: moonFace, bumpMap: moonFace, bumpScale: 1, roughness: .38, metalness: .35, emissive: '#fff', emissiveMap: moonFace, emissiveIntensity: .22 }), false); m.position.set(0, s * .148, .017); moon.add(m); } }
const mg = [[0, .1, .3, 40, 5], [.42, .28, .2, 28, 4], [-.44, .2, .22, 30, 4]].map(([x, y, r, t, s]) => { const o = gear(r, t, s); o.position.set(x, y, -.026); L.moon.add(o); return o; });

// Mouvement : platine perlée, ponts, rouages, balancier
const stripes = wrap(cv(512, 512, (c, w) => { for (let i = 0; i < 8; i++) for (let x = 0; x < 64; x++) { const g = 70 + x * 2.1 + rnd() * 14 | 0; c.fillStyle = `rgb(${g},${g},${g})`; c.fillRect(i * 64 + x, 0, 1, w); } }));
const plateM = metal('#d9d2ce', .3, { bumpMap: perl, bumpScale: .9, roughnessMap: null }), geneva = metal('#dedad8', .22, { bumpMap: stripes, bumpScale: 1.3 });
{
  const p = lathe([[0, -.055], [.82, -.055], [.84, -.05], [.84, -.03], [.832, -.025], [0, -.025]], M.satin); L.move.add(p);
  const f = mesh(flatUV(new THREE.CircleGeometry(.825, 96), .84), plateM); f.position.z = -.0245; L.move.add(f);
  // ponts côté fond : côtes de Genève, anglages polis
  const bk = new THREE.Group(); bk.rotation.y = Math.PI; bk.position.z = -.055; L.move.add(bk);
  const sec = (r0, r1, a, b) => { const s = new THREE.Shape(); s.absarc(0, 0, r1, a, b, false); s.absarc(0, 0, r0, b, a, true); s.closePath(); return s; };
  for (const [r0, r1, a, b] of [[.05, .8, .12, 2.0], [.05, .8, 2.08, 3.95], [.3, .8, 4.03, 5.0]]) { const o = extr(sec(r0, r1, a, b), .009, [geneva, M.polish], .008, 3); flatUV(o.geometry, .8); o.position.z = .008; bk.add(o); }
  for (const [r, a] of [[.45, .55], [.3, 1.4], [.55, 2.6], [.4, 3.4], [.55, 4.5]]) { const j = jewel(.042); j.position.set(Math.cos(a) * r, Math.sin(a) * r, .024); bk.add(j); }
  for (const [r, a] of [[.72, .25], [.72, 1.85], [.72, 2.25], [.72, 3.8], [.72, 4.2], [.72, 4.85], [.16, 1.0], [.16, 3.0]]) { const j = screw(.034); j.position.set(Math.cos(a) * r, Math.sin(a) * r, .022); bk.add(j); }
}
const wheels = [[-.1, .42, .3, 44, 5, .4], [.36, .2, .24, 36, 4, -.5], [-.46, -.02, .27, 40, 5, -.45], [.03, -.08, .2, 30, 4, .7]].map(([x, y, r, t, s, v], i) => {
  const o = gear(r, t, s, .02, .018, i % 2 ? M.rose : M.brass); o.position.set(x, y, -.01 + i * .008); o.userData.v = v; L.move.add(o);
  const j = jewel(.036), pv = disc(.018, .03, M.polish, 24); pv.position.set(x, y, .012 + i * .008); L.move.add(pv); j.position.set(x, y, .024 + i * .008); L.move.add(j); return o;
});
const balance = new THREE.Group(); balance.position.set(.3, -.42, .02); L.move.add(balance);
{
  balance.add(mesh(new THREE.TorusGeometry(.24, .017, 10, 72), M.rose), mesh(new THREE.BoxGeometry(.47, .03, .014), M.rose));
  for (let i = 0; i < 10; i++) { const s = disc(.014, .03, M.brass, 12); const a = i / 5 * Math.PI; s.position.set(Math.cos(a) * .262, Math.sin(a) * .262, 0); balance.add(s); }
  const pts = []; for (let i = 0; i < 260; i++) { const a = i / 260 * Math.PI * 12, r = .03 + i / 260 * .13; pts.push(new THREE.Vector3(Math.cos(a) * r, Math.sin(a) * r, .015)); }
  balance.add(mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 500, .0028, 4), M.blue));
  const j = jewel(.034); j.position.z = .018; balance.add(j);
}
for (const [x, y] of [[-.62, .42], [.7, .1], [-.3, -.68], [.1, .74], [-.7, -.3], [.64, .48]]) { const s = screw(.036); s.position.set(x, y, -.024); L.move.add(s); }

// Boîte, cornes, couronne
L.body.add(lathe([[.86, .05], [.985, .054], [1.0, .05]], M.polish, 200), lathe([[1.0, .05], [1.018, .042], [1.03, .03]], M.polish, 200), lathe([[1.03, .03], [1.043, 0], [1.046, -.05], [1.04, -.1]], M.satin, 200), lathe([[1.04, -.1], [1.022, -.128], [.99, -.15], [.88, -.17], [.86, -.165], [.86, .05]], M.polish, 200));
{
  const s = new THREE.Shape(); s.moveTo(.74, .035); s.bezierCurveTo(.95, .05, 1.16, .035, 1.29, -.17); s.bezierCurveTo(1.31, -.215, 1.27, -.245, 1.225, -.235); s.bezierCurveTo(1.1, -.18, .95, -.15, .74, -.14); s.closePath();
  const sg = extr(s, .06, null, .02, 5, .9).geometry;
  // extrudeGeometry : groupe 0 = flancs, groupe 1 = dessus + chanfreins
  for (const x of [-1, 1]) for (const y of [-1, 1]) {
    const g = sg.clone(), p = g.attributes.position, n = g.attributes.normal, flip = y < 0;
    for (let i = 0; i < p.count; i++) { const Y = p.getX(i), Z = p.getY(i), t = clamp((Y - .8) / .5), X = (p.getZ(i) - .05) * (1.18 - .3 * t) - x * t * .012; p.setXYZ(i, X, Y * y, Z); n.setXYZ(i, n.getZ(i), n.getX(i) * y, n.getY(i)); }
    if (flip) for (const a of Object.values(g.attributes)) for (let i = 0; i < a.count; i += 3) for (let k = 0; k < a.itemSize; k++) { const v = a.getComponent(i, k); a.setComponent(i, k, a.getComponent(i + 1, k)); a.setComponent(i + 1, k, v); }
    const l = mesh(g, M.polish); l.position.x = x * .592; L.body.add(l);
  }
  const crown = new THREE.Group(); crown.rotation.y = Math.PI / 2; crown.position.set(1.04, 0, -.05); L.body.add(crown);
  const cs = new THREE.Shape(); for (let i = 0; i < 36 * 6; i++) { const a = i / 108 * Math.PI, q = .108 - .009 * Math.pow(Math.abs(Math.sin(i / 6 * Math.PI)), .8); cs[i ? 'lineTo' : 'moveTo'](Math.cos(a) * q, Math.sin(a) * q); } cs.closePath();
  const cg = extr(cs, .085, M.rose, .01, 3, .3); cg.position.z = .055; crown.add(cg, lathe([[.05, 0], [.055, .05], [.075, .052], [.078, .04]], M.polish, 48), lathe([[.088, .148], [.084, .156], [.06, .162], [0, .164]], M.rose, 48));
  const cc = extr(crescentShape(.045), .003, goldS, .002); cc.position.z = .161; cc.rotation.z = Math.PI / 2; crown.add(cc);
}

// Fond et masse oscillante
L.back.add(lathe([[.7, -.15], [.7, -.2], [.706, -.207], [.72, -.208]].reverse(), M.polish, 160), lathe([[.7, -.15], [.92, -.14], [.93, -.165], [.915, -.186], [.9, -.193]], M.polish, 160));
{ // couronne du fond, gravée
  const t = cv(2048, 2048, (c, w) => {
    c.fillStyle = '#fff'; c.fillRect(0, 0, w, w); c.translate(w / 2, w / 2); c.fillStyle = '#3a3436'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = '600 58px Instrument, sans-serif';
    const str = 'VALOMBRE   ·   AUTOMATIQUE   ·   ACIER   ·   VERRE SAPHIR   ·   '.replace('VALOMBRE', BRAND);
    [...str].forEach((ch, i) => { c.save(); c.rotate(i / str.length * 2 * Math.PI); c.fillText(ch, 0, -w / 2 * .9); c.restore(); });
  }); t.colorSpace = THREE.SRGBColorSpace;
  const g = flatUV(new THREE.RingGeometry(.72, .9, 160, 1), .9), o = mesh(g, metal('#d2d0d2', .26, { map: t, bumpMap: t, bumpScale: 1.5 })); o.rotation.y = Math.PI; o.position.z = -.2005; L.back.add(o);
  const inn = mesh(new THREE.RingGeometry(.7, .92, 160, 1), M.satin); inn.position.z = -.142; L.back.add(inn);
  for (let i = 0; i < 6; i++) { const s = screw(.026, M.satin); s.rotation.set(0, Math.PI, 0); const a = (i + .5) / 3 * Math.PI; s.position.set(Math.cos(a) * .752, Math.sin(a) * .752, -.198); L.back.add(s); }
}
{ const g = disc(.7, .012, M.glass); g.castShadow = false; g.position.z = -.195; g.renderOrder = 8; L.back.add(g); }
const rotor = new THREE.Group(); rotor.position.z = -.147; L.back.add(rotor);
{
  // masse squelettée en or rose, gravée et guillochée
  const back = new THREE.Group(); back.rotation.y = Math.PI; rotor.add(back);
  const s1 = new THREE.Shape(); s1.absarc(0, 0, .665, Math.PI, Math.PI * 2, false); s1.absarc(0, 0, .5, Math.PI * 2, Math.PI, true); s1.closePath();
  const t = cv(2048, 2048, (c, w) => {
    c.fillStyle = '#fff'; c.fillRect(0, 0, w, w); c.translate(w / 2, w / 2);
    for (let i = 0; i < 700; i++) { c.lineWidth = 1; c.strokeStyle = `rgba(90,50,30,${rnd() * .16})`; c.beginPath(); c.arc(0, 0, w * (.36 + .14 * i / 700), 0, 7); c.stroke(); }
    c.fillStyle = '#5a2e1c'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = '600 92px Bodoni, serif';
    const str = BRAND + ' · AUTOMATIQUE'; [...str].forEach((ch, i) => { const a = (i - (str.length - 1) / 2) / str.length * 2.5; c.save(); c.rotate(-a); c.fillText(ch, 0, w / 2 * .875); c.restore(); });
  }); t.colorSpace = THREE.SRGBColorSpace;
  const rim = extr(s1, .016, [metal('#e2a183', .24, { map: t, bumpMap: t, bumpScale: 1.2 }), M.rose], .008, 4); flatUV(rim.geometry, .665); rim.position.z = -.004; back.add(rim);
  const s2 = new THREE.Shape(); s2.absarc(0, 0, .515, Math.PI * 1.02, Math.PI * 1.98, false); s2.absarc(0, 0, .11, Math.PI * 1.98, Math.PI * 1.02, true); s2.closePath();
  for (let i = 0; i < 5; i++) { const a = Math.PI * (1.075 + i * .175), b = a + Math.PI * .15, h = new THREE.Path(); h.absarc(0, 0, .475, a, b, false); h.absarc(0, 0, .17, b - .1, a + .1, true); h.closePath(); s2.holes.push(h); }
  const web = extr(s2, .006, [M.roseSatin, M.rose], .005, 3); web.position.z = 0; back.add(web, lathe([[.125, 0], [.125, .018], [.115, .024], [.07, .024], [.064, .02]], M.rose, 64));
  const j = jewel(.055); j.position.z = .016; back.add(j);
}

// Bracelet trois rangs, instancié le long d'une boucle
const straps = [1, -1].map(sg => {
  const g = new THREE.Group(); watch.add(g);
  const c = new THREE.CatmullRomCurve3([[1.21, -.13], [1.41, -.4], [1.45, -.95], [1.18, -1.55], [.62, -1.93], [0, -2.02]].map(([y, z]) => new THREE.Vector3(0, y * sg, z)));
  const n = 15, step = c.getLength() / n, m = new THREE.Matrix4(), X = new THREE.Vector3(1, 0, 0);
  const mk = (w, mat, xs, off) => {
    const im = new THREE.InstancedMesh(new RoundedBoxGeometry(w, step * .955, .115, 4, .021), mat, n * xs.length); im.castShadow = im.receiveShadow = true;
    for (let i = 0, k = 0; i < n; i++) {
      const u = clamp((i + .5 + off) / n), p = c.getPointAt(u), t = c.getTangentAt(u), nn = new THREE.Vector3().crossVectors(X, t).multiplyScalar(sg), sc = 1 - .2 * u;
      for (const x of xs) { m.makeBasis(X.clone().multiplyScalar(sc), t.clone().multiplyScalar(sg), nn.clone()); m.setPosition(x * sc, p.y, p.z); im.setMatrixAt(k++, m); }
    }
    im.frustumCulled = false; g.add(im);
  };
  mk(.35, M.polish, [0], 0); mk(.325, M.link, [-.3415, .3415], 0);
  { // maillon d'attache galbé, ajusté contre la boîte
    const e = new THREE.Shape(), q = 1.0, a = Math.acos(.515 / q); e.absarc(0, 0, q, a, Math.PI - a, false); e.lineTo(-.515, 1.17); e.lineTo(.515, 1.17); e.closePath();
    for (const [x0, x1, m] of [[-.515, -.179, M.link], [-.175, .175, M.polish], [.179, .515, M.link]]) {
      const h = new THREE.Shape(), y = x => Math.sqrt(q * q - x * x); h.moveTo(x0, 1.205); for (let i = 0; i <= 16; i++) { const x = x0 + (x1 - x0) * i / 16; h.lineTo(x, y(x)); } h.lineTo(x1, 1.205); h.closePath();
      const o = extr(h, .07, m, .014, 4); o.position.z = -.11; if (sg < 0) o.rotation.z = Math.PI; g.add(o);
    }
  }
  g.userData.s = sg; return g;
});


const noms = { glass: "Verre saphir", bezel: "Lunette or rose", hands: "Aiguilles dauphine", dial: "Cadran soleil", moon: "Phase de lune", move: "Mouvement", body: "Boîte acier", back: "Fond et masse" };
for (const k in L) L[k].userData.label = noms[k];
return {
  root, layers: Object.values(L), ground: false, width: 2.4,
  setMaterial({ color }) { dialMat.map = dialMap(color); dialMat.needsUpdate = true; },
  // l'éclaté se fait dans l'axe de la montre, couchée pour empiler les couches à la verticale
  pose(boom, t, p) {
    root.rotation.set(-boom * 1.12, 0.0, 0); root.position.y = Math.sin(t * 0.9) * 0.03 * (1 - boom);
    for (const k in L) L[k].position.z = L[k].userData.z * boom * 0.62 - (k === "move" ? 0.045 : 0);
    for (const s of straps) { s.position.set(0, s.userData.s * boom * boom * 9, L.body.position.z); s.visible = boom < 0.6; }
    sh.rotation.z = -((35 + t) / 60) * 2 * Math.PI; moon.rotation.z = -0.5 - p * 0.9;
    mg.forEach((o, i) => (o.rotation.z = t * 0.25 * (i ? -1.4 : 1))); wheels.forEach((o) => (o.rotation.z = t * o.userData.v));
    balance.rotation.z = Math.sin(t * 9) * 1.6; rotor.rotation.z = Math.sin(t * 0.7) * 0.5 + p * 9;
    M.glass.envMapIntensity = 0.7 * (1 - boom * 0.5);
  },
  views: {
    hero: { az: -0.42, el: 0.12, w: 2.9, h: 3.4, t: [0, 0, -0.5] },
    macro: { az: 0.28, el: 0.2, w: 1.7, h: 1.6, t: [0, -0.1, 0] },
    explode: { az: 0.35, el: 0.1, w: 3.0, h: 6.6, t: [0, 0, 0] },
    config: { az: 0.36, el: 0.06, w: 2.9, h: 3.3, t: [0, 0, -0.5] },
  },
  anchors: {
    cadran: { at: [-0.35, 0.35, 0.12], az: 0.1, el: 0.12, w: 2.0, h: 1.8 }, lune: { at: [0.12, -0.36, 0.1], az: 0, el: 0.05, w: 0.95, h: 0.85 },
    lunette: { at: [0.66, 0.66, 0.16], az: 0.55, el: 0.35, w: 1.2, h: 1.0 }, couronne: { at: [1.16, 0, -0.05], az: 0.95, el: 0.12, w: 1.1, h: 0.9 }, bracelet: { at: [0.1, -1.38, -0.35], az: 0.25, el: -0.35, w: 1.5, h: 1.2 },
  },
};
}
