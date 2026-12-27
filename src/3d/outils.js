// Outils communs aux modèles 3D : textures dessinées au canvas, géométries, matières.
import * as THREE from "three";
import { toCreasedNormals } from "three/examples/jsm/utils/BufferGeometryUtils.js";

export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const ease = (x) => x * x * (3 - 2 * x);
let R = 7;
export const rnd = () => (R = (R * 16807) % 2147483647) / 2147483647;

export function cv(w, h, draw, srgb = false) {
  const c = document.createElement("canvas"); c.width = w; c.height = h; draw(c.getContext("2d"), w, h);
  const t = new THREE.CanvasTexture(c); t.anisotropy = 8; if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t;
}
export const wrap = (t, x = 1, y = 1) => { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(x, y); return t; };
export const metal = (color, roughness, o = {}) => new THREE.MeshStandardMaterial({ color, roughness, metalness: 1, ...o });
export const mesh = (g, m, cast = true) => { const o = new THREE.Mesh(g, m); o.castShadow = cast; o.receiveShadow = true; return o; };
export const lathe = (pts, m, seg = 160) => { const g = new THREE.LatheGeometry(pts.map((p) => new THREE.Vector2(...p)), seg); g.rotateX(Math.PI / 2); return mesh(g, m); };
export const disc = (r, h, m, seg = 96) => { const g = new THREE.CylinderGeometry(r, r, h, seg); g.rotateX(Math.PI / 2); return mesh(g, m); };
export const flatUV = (g, r) => { const p = g.attributes.position, u = g.attributes.uv; for (let i = 0; i < p.count; i++) u.setXY(i, p.getX(i) / r / 2 + 0.5, p.getY(i) / r / 2 + 0.5); return g; };
export const extr = (s, d, m, b = 0.008, seg = 3, crease = 0.6) => {
  let g = new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: b > 0, bevelSize: b, bevelThickness: b, bevelOffset: -b, bevelSegments: seg, curveSegments: 40 });
  if (b > 0) {
    g = toCreasedNormals(g, crease); // chanfreins lissés, faces parfaitement planes
    const f = g.groups[0], n = g.attributes.normal, p = g.attributes.position;
    for (let i = f.start; i < f.start + f.count; i++) n.setXYZ(i, 0, 0, p.getZ(i) > d / 2 ? 1 : -1);
  }
  return mesh(g, m);
};
export const roundRect = (w, h, r, P = THREE.Shape) => {
  const s = new P(), x = w / 2, y = h / 2;
  s.moveTo(-x + r, -y); s.lineTo(x - r, -y); s.absarc(x - r, -y + r, r, -Math.PI / 2, 0, false); s.lineTo(x, y - r); s.absarc(x - r, y - r, r, 0, Math.PI / 2, false);
  s.lineTo(-x + r, y); s.absarc(-x + r, y - r, r, Math.PI / 2, Math.PI, false); s.lineTo(-x, -y + r); s.absarc(-x + r, -y + r, r, Math.PI, Math.PI * 1.5, false);
  return s;
};

// Normales continues même là où la géométrie est découpée (arêtes d'une boîte)
export function smooth(g) {
  g.computeVertexNormals();
  const p = g.attributes.position, n = g.attributes.normal, m = new Map(), k = (i) => `${Math.round(p.getX(i) * 2e3)},${Math.round(p.getY(i) * 2e3)},${Math.round(p.getZ(i) * 2e3)}`;
  for (let i = 0; i < p.count; i++) { const e = m.get(k(i)) ?? m.set(k(i), new THREE.Vector3()).get(k(i)); e.x += n.getX(i); e.y += n.getY(i); e.z += n.getZ(i); }
  const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) { v.copy(m.get(k(i))).normalize(); n.setXYZ(i, v.x, v.y, v.z); }
  return g;
}

// Studio virtuel : boîtes à lumière douces que les matières reflètent
export function studio(gl) {
  const s = new THREE.Scene();
  s.add(new THREE.Mesh(new THREE.SphereGeometry(30, 64, 32), new THREE.ShaderMaterial({
    side: 1, vertexShader: "varying vec3 d;void main(){d=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}",
    fragmentShader: `varying vec3 d;
    float bx(vec3 v,vec3 c,float w,float h,float e){c=normalize(c);vec3 x=normalize(cross(vec3(0,1,.001),c)),y=cross(c,x);float k=dot(v,c);if(k<=0.)return 0.;
      vec2 p=vec2(dot(v,x),dot(v,y))/k;return smoothstep(w+e,w-e,abs(p.x))*smoothstep(h+e,h-e,abs(p.y))*(.72+.28*p.y/h);}
    void main(){vec3 v=normalize(d);
      vec3 c=mix(vec3(.34,.30,.27),vec3(.10,.11,.12),smoothstep(-.02,.6,v.y));c=mix(c,vec3(.10,.085,.075),smoothstep(.02,-.4,v.y));
      c+=vec3(1.,.96,.91)*4.*bx(v,vec3(.1,1.,.35),.75,.5,.12);
      c+=vec3(1.,.97,.94)*3.6*bx(v,vec3(-.95,.30,.62),.24,.62,.07);
      c+=vec3(1.,.90,.82)*2.4*bx(v,vec3(1.,.18,.42),.13,.7,.05);
      c+=vec3(.97,.95,.93)*1.1*bx(v,vec3(.18,.42,1.),.5,.26,.16);
      c+=vec3(1.,.93,.86)*1.6*bx(v,vec3(-.7,.35,-1.),.3,.5,.1);
      c+=vec3(.90,.95,1.)*1.6*bx(v,vec3(.8,.4,-1.),.25,.55,.1);
      gl_FragColor=vec4(c,1.);}` })));
  const pm = new THREE.PMREMGenerator(gl), t = pm.fromScene(s, 0, 0.1, 100, { size: 512 }).texture;
  pm.dispose(); return t;
}

// Grain de cuir (cellules de Worley raccordables)
export const leather = (n = 34) => cv(512, 512, (c, w) => {
  const P = [], im = c.getImageData(0, 0, w, w); for (let i = 0; i < n * n; i++) P.push(rnd(), rnd());
  for (let y = 0; y < w; y++) for (let x = 0; x < w; x++) {
    const X = (x / w) * n, Y = (y / w) * n, i = Math.floor(X), j = Math.floor(Y); let a = 9, b = 9;
    for (let v = -1; v < 2; v++) for (let u = -1; u < 2; u++) { const k = (((j + v + n) % n) * n + ((i + u + n) % n)) * 2, D = Math.hypot(i + u + P[k] - X, j + v + P[k + 1] - Y); if (D < a) { b = a; a = D; } else if (D < b) b = D; }
    const g = 70 + 170 * Math.min(1, (b - a) * 2.6); im.data.set([g, g, g, 255], (y * w + x) * 4);
  }
  c.putImageData(im, 0, 0);
});
