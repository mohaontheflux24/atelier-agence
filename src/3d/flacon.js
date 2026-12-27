// Flacon : verre épais, parfum, pompe, bague dorée et bouchon.
import * as THREE from "three";
import { cv, wrap, metal, mesh, extr, roundRect, rnd } from "./outils.js";

export function build({ env, brand }) {
  const root = new THREE.Group(), L = {};
  const couche = (k, y, label) => { const g = new THREE.Group(); g.userData = { y, label }; root.add(g); return (L[k] = g); };
  couche("verre", 0, "Verre épais"); couche("jus", 1.25, "Parfum"); couche("tube", 2.35, "Tube plongeur"); couche("pompe", 2.62, "Vaporisateur"); couche("bague", 2.86, "Bague dorée"); couche("bouchon", 3.12, "Bouchon poli");
  const or = metal("#e0b27c", 0.12), orS = metal("#dcae7a", 0.28);
  // Verre : clair de face, plus dense sur les bords, reflets toujours visibles (la vraie transmission ne marche pas sur un fond de page transparent)
  const verre = new THREE.MeshPhysicalMaterial({ color: "#a9b8b4", roughness: 0.03, transparent: true, depthWrite: false, envMap: env, envMapIntensity: 1.5 });
  verre.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace("#include <opaque_fragment>", `
    float bord = pow(1. - clamp(dot(normalize(normal), normalize(vViewPosition)), 0., 1.), 2.5), eclat = clamp(max(max(reflectedLight.indirectSpecular.r, reflectedLight.directSpecular.r) * 1.6, 0.), 0., .7);
    diffuseColor.a = clamp(.13 + .6 * bord + eclat, 0., .92);
    #include <opaque_fragment>`); };
  const jus = new THREE.MeshPhysicalMaterial({ roughness: 0.04, transparent: true, opacity: 0.86, clearcoat: 1, envMap: env, envMapIntensity: 0.6 });
  const laque = new THREE.MeshPhysicalMaterial({ roughness: 0.16, clearcoat: 1, clearcoatRoughness: 0.04 });
  const bloc = (w, h, d, r, m, b, seg = 6) => { const o = extr(roundRect(w, d, r), h - 2 * b, m, b, seg, 1.2); o.geometry.translate(0, 0, b); o.geometry.rotateX(-Math.PI / 2); return o; };
  const pose = (g, o, y) => { o.position.y = y; g.add(o); return o; };
  const tour = (pts, m) => mesh(new THREE.LatheGeometry(pts.map((p) => new THREE.Vector2(...p)), 96), m);

  const v = pose(L.verre, bloc(1.0, 1.22, 0.46, 0.09, verre, 0.045), 0); v.castShadow = true; v.renderOrder = 2;
  { const dos = new THREE.Mesh(v.geometry, verre.clone()); dos.material.onBeforeCompile = verre.onBeforeCompile; dos.material.side = THREE.BackSide; dos.renderOrder = 0; L.verre.add(dos); }
  pose(L.verre, tour([[0.13, 0], [0.15, 0.01], [0.15, 0.07], [0.13, 0.08]], verre), 1.21);
  // étiquette gravée à chaud
  const tx = cv(1024, 1024, (c, w) => {
    c.fillStyle = "#000"; c.fillRect(0, 0, w, w); c.fillStyle = c.strokeStyle = "#fff"; c.textAlign = "center"; c.lineWidth = 5; c.strokeRect(70, 150, w - 140, w - 300); c.lineWidth = 2; c.strokeRect(88, 168, w - 176, w - 336);
    let f = 150; do { c.font = `500 ${f}px Georgia, 'Times New Roman', serif`; f -= 6; } while (c.measureText(brand).width > w - 260); c.fillText(brand, w / 2, 540); c.font = "500 46px Georgia, serif"; c.letterSpacing = "6px"; c.fillText("eau de parfum", w / 2, 630); c.fillText("50 ml", w / 2, 790);
  });
  const et = mesh(new THREE.PlaneGeometry(0.72, 0.72), new THREE.MeshStandardMaterial({ color: "#fffaf0", roughness: 0.6, alphaMap: tx, transparent: true, depthWrite: false }), false); et.position.set(0, 0.6, 0.234); et.renderOrder = 4; L.verre.add(et);
  const j = pose(L.jus, bloc(0.84, 0.86, 0.3, 0.06, jus, 0.03), 0.15); j.renderOrder = 1;
  pose(L.tube, mesh(new THREE.CylinderGeometry(0.018, 0.018, 1.02, 24), new THREE.MeshPhysicalMaterial({ color: "#fff", transparent: true, opacity: 0.55, roughness: 0.1, envMap: env })), 0.72);
  pose(L.pompe, tour([[0, 0], [0.09, 0], [0.095, 0.01], [0.095, 0.1], [0.06, 0.115], [0.06, 0.2], [0.055, 0.21], [0, 0.21]], orS), 1.26); pose(L.pompe, tour([[0, 0], [0.1, 0], [0.104, 0.006], [0.104, 0.075], [0.096, 0.085], [0, 0.085]], or), 1.45);
  pose(L.bague, tour([[0.15, 0], [0.19, 0], [0.198, 0.008], [0.198, 0.085], [0.19, 0.095], [0.15, 0.095], [0.15, 0]], or), 1.24);
  for (const y of [0.03, 0.06]) pose(L.bague, mesh(new THREE.TorusGeometry(0.199, 0.004, 8, 96).rotateX(Math.PI / 2), orS), 1.24 + y);
  pose(L.bouchon, bloc(0.5, 0.46, 0.4, 0.07, laque, 0.03), 1.33); pose(L.bouchon, bloc(0.512, 0.035, 0.412, 0.075, or, 0.008, 3), 1.33);
  const br = wrap(cv(256, 256, (c, w) => { for (let i = 0; i < w; i++) { const g = 100 + rnd() * 60 | 0; c.fillStyle = `rgb(${g},${g},${g})`; c.fillRect(0, i, w, 1); } })); orS.bumpMap = br; orS.bumpScale = 0.4;
  return {
    root, layers: Object.values(L), ground: true, width: 1,
    setMaterial({ color }) { jus.color.set(color); const h = {}; jus.color.getHSL(h); laque.color.setHSL(h.h, h.s * 0.7, Math.max(0.045, h.l * 0.28)); },
    pose() {},
    views: {
      hero: { az: -0.45, el: 0.12, w: 1.5, h: 2.2, t: [0, 0.88, 0] }, macro: { az: 0.45, el: 0.32, w: 1.0, h: 0.95, t: [0.02, 1.32, 0] },
      explode: { az: 0.42, el: 0.14, w: 1.9, h: 5.2, t: [0, 2.42, 0] }, config: { az: 0.4, el: 0.1, w: 1.5, h: 2.15, t: [0, 0.88, 0] },
    },
    anchors: {
      bouchon: { at: [0.12, 1.66, 0.2], az: 0.4, el: 0.4, w: 0.95, h: 0.85 }, bague: { at: [-0.12, 1.29, 0.2], az: -0.3, el: 0.12, w: 0.8, h: 0.7 },
      etiquette: { at: [-0.2, 0.86, 0.24], az: 0.05, el: 0.05, w: 1.1, h: 1.0 }, parfum: { at: [0.3, 0.42, 0.24], az: 0.55, el: 0.1, w: 1.1, h: 1.0 },
    },
  };
}
