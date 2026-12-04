// BLOCKWARS AI — voxel rendering helpers & builders
import * as THREE from 'three';

// ---------- textured materials ----------
import { blockTex, classify, waterNormal } from './textures.js';
const GEO = new THREE.BoxGeometry(1, 1, 1);
const geoCache = new Map();
// box geometry whose UVs repeat once per world unit, so textures never stretch
function geo(w, h, d) {
  const k = [w, h, d].map(v => Math.round(v * 20)).join(); let g = geoCache.get(k); if (g) return g;
  g = new THREE.BoxGeometry(1, 1, 1); const uv = g.attributes.uv, dims = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
  for (let f = 0; f < 6; f++) for (let j = 0; j < 4; j++) { const i = f * 4 + j; uv.setXY(i, uv.getX(i) * Math.max(0.25, dims[f][0]), uv.getY(i) * Math.max(0.25, dims[f][1])); }
  geoCache.set(k, g); return g;
}
const mats = new Map();
export function mat(c, o = {}) {
  const k = c + JSON.stringify(o);
  if (!mats.has(k)) {
    const { noTex, tex, ...rest } = o, kind = noTex ? null : (tex || classify(c)), t = kind && blockTex(kind);
    const m = new THREE.MeshStandardMaterial({ color: c, roughness: kind === 'metal' ? 0.45 : 0.9, metalness: kind === 'metal' ? 0.35 : 0.02, ...rest });
    if (t) { m.map = t.map; m.normalMap = t.normalMap; m.normalScale = new THREE.Vector2(1.1, 1.1); }
    mats.set(k, m);
  }
  return mats.get(k);
}
export function box(p, w, h, d, x, y, z, c, o) {
  const m = new THREE.Mesh(o && o.noTex ? GEO : geo(w, h, d), mat(c, o)); m.scale.set(w, h, d); m.position.set(x, y, z);
  m.castShadow = m.receiveShadow = !(o && o.transparent); p.add(m); return m;
}
const glow = (c, i = 1.6) => ({ emissive: c, emissiveIntensity: i });
const G = () => new THREE.Group();

// ---------- environment ----------
export function makeSky(top, bottom, sunDir) {
  const m = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { t: { value: new THREE.Color(top) }, b: { value: new THREE.Color(bottom) }, s: { value: sunDir.clone().normalize() } },
    vertexShader: 'varying vec3 vP;void main(){vP=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: 'uniform vec3 t,b,s;varying vec3 vP;void main(){float h=clamp(vP.y*1.3+.12,0.,1.);vec3 c=mix(b,t,pow(h,.75));float sd=max(dot(vP,s),0.);c+=vec3(1.,.86,.62)*(pow(sd,90.)*2.+pow(sd,8.)*.22);gl_FragColor=vec4(c,1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}',
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(500, 32, 16), m); sky.renderOrder = -1; sky.frustumCulled = false; return sky;
}

export function makeWorld(opts = {}) {
  const { top = 0x3f86d8, bottom = 0xcbe6ff, fogNear = 60, fogFar = 320, shadow = 40, sea = true, seaY = 0, seaColor = 0x2a78b8 } = opts;
  const scene = new THREE.Scene();
  const sun = new THREE.Vector3(0.55, 0.7, 0.35);
  scene.add(makeSky(top, bottom, sun));
  scene.fog = new THREE.Fog(bottom, fogNear, fogFar);
  scene.add(new THREE.HemisphereLight(0xdcefff, 0x4d5a3a, 1.05));
  const dl = new THREE.DirectionalLight(0xfff0d8, 2.6); dl.position.copy(sun).multiplyScalar(80); dl.castShadow = true;
  dl.shadow.mapSize.set(2048, 2048); Object.assign(dl.shadow.camera, { left: -shadow, right: shadow, top: shadow, bottom: -shadow, near: 1, far: 260 });
  dl.shadow.bias = -0.0004; dl.shadow.normalBias = 0.03; scene.add(dl, dl.target);
  const upd = [];
  if (sea) {
    const g = new THREE.PlaneGeometry(900, 900, 90, 90); g.rotateX(-Math.PI / 2);
    const wn = waterNormal(), water = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: seaColor, roughness: 0.18, metalness: 0.2, flatShading: true, normalMap: wn, normalScale: new THREE.Vector2(0.6, 0.6) }));
    upd.push(t => { wn.offset.set(t * 0.012, t * 0.007); });
    water.position.y = seaY; water.receiveShadow = true; scene.add(water);
    const pos = g.attributes.position, base = Float32Array.from(pos.array);
    upd.push(t => { for (let i = 0; i < pos.count; i++) { const x = base[i * 3], z = base[i * 3 + 2]; pos.array[i * 3 + 1] = Math.sin(x * 0.09 + t * 1.3) * 0.35 + Math.cos(z * 0.11 + t) * 0.3; } pos.needsUpdate = true; });
  }
  const clouds = G();
  for (let i = 0; i < 26; i++) {
    const c = G(); const n = 3 + Math.floor(Math.random() * 4);
    for (let j = 0; j < n; j++) { const s = 4 + Math.random() * 6; const b = box(c, s * 1.6, s * 0.6, s, (j - n / 2) * 4, Math.random() * 1.5, Math.random() * 4 - 2, 0xffffff, { noTex: true, roughness: 1, transparent: true, opacity: 0.9 }); b.castShadow = true; }
    c.position.set(Math.random() * 500 - 250, 40 + Math.random() * 50, Math.random() * 500 - 250); c.userData.v = 1 + Math.random() * 2; clouds.add(c);
  }
  scene.add(clouds);
  upd.push((t, dt) => clouds.children.forEach(c => { c.position.x += c.userData.v * dt; if (c.position.x > 260) c.position.x = -260; }));
  scene.userData.update = (t, dt) => upd.forEach(f => f(t, dt));
  scene.userData.sunLight = dl;
  return scene;
}

// ---------- terrain island (instanced voxels) ----------
const n2 = (x, z, s) => Math.sin(x * 0.31 + z * 0.17 + s) * 0.5 + Math.sin(x * 0.13 - z * 0.27 + 1.7 + s) * 0.35 + Math.sin((x + z) * 0.07 + s * 2) * 0.6;
export const PALETTES = {
  frost: { top: 0xf2f7ff, side: 0x8a98a8, edge: 0xd8e4ee, h: 2.2, tt: 'snow', st: 'stone' },
  mist: { top: 0x5fae58, side: 0x7a5a3c, edge: 0xd9cf95, h: 2.4, tt: 'grass', st: 'dirt' },
  red: { top: 0x8fc94a, side: 0x86603e, edge: 0xe0d394, h: 1.2, tt: 'grass', st: 'dirt' },
  isles: { top: 0xead9a0, side: 0xc7b07a, edge: 0xf3e6b8, h: 0.9, tt: 'sand', st: 'sand' },
  ash: { top: 0x5c5650, side: 0x3b3431, edge: 0x6e665e, h: 2.0, tt: 'stone', st: 'stone' },
  glim: { top: 0x4aa868, side: 0x5e4a3a, edge: 0xcfd59a, h: 1.8, tt: 'grass', st: 'dirt' },
  base: { top: 0x6ab04c, side: 0x7b5a3d, edge: 0x9a8a6a, h: 1, tt: 'grass', st: 'dirt' },
};
export function island(R, pal, seed = 1, floating = false) {
  const cells = [];
  for (let x = -R; x <= R; x++) for (let z = -R; z <= R; z++) {
    const wob = 1 + n2(x * 0.6, z * 0.6, seed) * 0.12; const d = Math.hypot(x, z) / (R * wob);
    if (d > 1) continue;
    const h = Math.max(1, Math.round((1 - d * d) * pal.h * 2 + n2(x, z, seed) * pal.h * 0.6 + 1));
    cells.push({ x, z, h, d });
  }
  const LAY = 3, topM = new THREE.InstancedMesh(GEO, mat(0xffffff, { tex: pal.tt || 'grass' }), cells.length);
  const sideM = new THREE.InstancedMesh(GEO, mat(0xfffffe, { tex: pal.st || 'dirt' }), cells.length * (LAY + 1));
  let si = 0;
  const m4 = new THREE.Matrix4(), col = new THREE.Color();
  cells.forEach((c, i) => {
    m4.makeScale(1, 1, 1).setPosition(c.x, c.h - 0.5, c.z); topM.setMatrixAt(i, m4);
    col.set(c.d > 0.86 ? pal.edge : pal.top).offsetHSL(0, 0, (Math.random() - 0.5) * 0.05); topM.setColorAt(i, col);
    const bottom = floating ? -2 - (1 - c.d) * 14 : -3; let topY = c.h - 1;
    for (let l = 0; l < LAY && topY - 1 >= bottom; l++) { m4.makeScale(1, 1, 1).setPosition(c.x, topY - 0.5, c.z); sideM.setMatrixAt(si, m4); col.set(pal.side).offsetHSL(0, 0, (Math.random() - 0.5) * 0.07 - l * 0.03); sideM.setColorAt(si++, col); topY--; }
    const hh = topY - bottom; if (hh > 0.01) { m4.makeScale(1, hh, 1).setPosition(c.x, bottom + hh / 2, c.z); sideM.setMatrixAt(si, m4); col.set(pal.side).offsetHSL(0, 0, -0.1); sideM.setColorAt(si++, col); }
  });
  sideM.count = si; [topM, sideM].forEach(m => { m.castShadow = m.receiveShadow = true; });
  const g = G(); g.add(topM, sideM);
  const hm = new Map(cells.map(c => [c.x * 1000 + c.z, c.h]));
  g.userData.heightAt = (x, z) => hm.get(Math.round(x) * 1000 + Math.round(z)) || 0;
  return g;
}

// ---------- characters ----------
export function blockPerson(color, skin = 0xf0c8a0) {
  const g = G();
  box(g, 0.8, 0.8, 0.8, 0, 2.6, 0, skin); box(g, 0.82, 0.25, 0.82, 0, 3.0, 0, 0x3a2a1a);
  box(g, 0.9, 1.1, 0.5, 0, 1.65, 0, color);
  const la = box(g, 0.3, 1, 0.3, -0.6, 1.65, 0, color), ra = box(g, 0.3, 1, 0.3, 0.6, 1.65, 0, color);
  const ll = box(g, 0.35, 1, 0.35, -0.22, 0.5, 0, 0x34405a), rl = box(g, 0.35, 1, 0.35, 0.22, 0.5, 0, 0x34405a);
  g.userData.anim = t => { la.rotation.x = Math.sin(t * 6) * 0.9; ra.rotation.x = -Math.sin(t * 6) * 0.9; ll.rotation.x = Math.sin(t * 6) * 0.3; rl.rotation.x = -Math.sin(t * 6) * 0.3; };
  return g;
}

// ---------- landmarks ----------
function tree(g, x, z, h = 3, leaf = 0x2f7a3a) { box(g, 0.6, h, 0.6, x, h / 2, z, 0x6b4a2b); box(g, 2.4, 2, 2.4, x, h + 0.6, z, leaf); box(g, 1.4, 1, 1.4, x, h + 2, z, leaf); }
function pine(g, x, z) { box(g, 0.5, 2, 0.5, x, 1, z, 0x5a3d22); [2.6, 1.9, 1.2].forEach((s, i) => box(g, s, 1.1, s, x, 2.2 + i * 1.05, z, 0x1f5a34)); box(g, 0.7, 0.3, 0.7, x, 5.3, z, 0xf4f8ff); }
export const LANDMARKS = {
  twinpeaks: g => { [[-5, 9], [5, 12]].forEach(([x, h]) => { for (let i = 0; i < h; i++) { const s = Math.max(1, 9 - i * 0.75); box(g, s, 1, s, x, i + 0.5, 0, i > h - 4 ? 0xf6faff : 0x7d8794); } }); },
  cave: g => { for (let i = 0; i < 5; i++) box(g, 9 - i * 1.6, 1.2, 7 - i, 0, i * 1.2 + 0.6, 0, 0x6f6a66); box(g, 2.4, 2.4, 1, 0, 1.2, 3.1, 0x0b0a0a, { noTex: true }); box(g, 3.2, 0.5, 1.2, 0, 2.6, 3.1, 0x55504c); },
  pines: g => { for (let i = 0; i < 6; i++) pine(g, (i - 2.5) * 2.6, (i % 2) * 1.5); },
  waterfall: g => { box(g, 7, 11, 4, 0, 5.5, -1, 0x707a80); box(g, 2.2, 10, 0.6, 0, 5.4, 1.3, 0x8fe0ff, { transparent: true, opacity: 0.85, emissive: 0x2a8fc0, emissiveIntensity: 0.5 }); box(g, 6, 0.4, 4, 0, 0.3, 3, 0x3a9ad8, { roughness: 0.2 }); box(g, 7.2, 0.6, 4.2, 0, 11.2, -1, 0x5fae58); },
  riverbend: g => { box(g, 2.5, 0.3, 12, -3, 0.2, 0, 0x3a8fd8, { roughness: 0.2 }); box(g, 9, 0.3, 2.5, 0.25, 0.2, 4.75, 0x3a8fd8, { roughness: 0.2 }); box(g, 1, 0.5, 1, -1.2, 0.3, 3, 0x8a8a8a); },
  bridge: g => { [-5, 5].forEach(x => { box(g, 3, 6, 3, x, 3, 0, 0x7a6a5a); box(g, 0.3, 2, 0.3, x * 0.7, 7, -0.8, 0x6b4a2b); box(g, 0.3, 2, 0.3, x * 0.7, 7, 0.8, 0x6b4a2b); }); for (let i = -3; i <= 3; i++) box(g, 1, 0.2, 1.6, i, 6.1 - (9 - i * i) * 0.06, 0, 0xa87a4a); },
  redbarn: g => { box(g, 6, 4, 8, 0, 2, 0, 0xc0392b); for (let i = 0; i < 4; i++) box(g, 6.4 - i * 1.6, 0.8, 8.4, 0, 4.4 + i * 0.8, 0, 0x5a2a20); box(g, 2.2, 2.8, 0.2, 0, 1.4, 4.05, 0xf4f0e8); box(g, 1.8, 2.4, 0.25, 0, 1.4, 4.1, 0x8a2318); },
  windmill: g => { for (let i = 0; i < 9; i++) box(g, 3 - i * 0.18, 1, 3 - i * 0.18, 0, i + 0.5, 0, 0xe8e0d0); box(g, 2, 1.4, 2, 0, 9.6, 0, 0x8a4a30); const b = G(); b.position.set(0, 9.5, 1.3); for (let i = 0; i < 4; i++) { const a = G(); a.rotation.z = i * Math.PI / 2; box(a, 0.6, 4.5, 0.15, 0, 2.5, 0, 0xf4efe6); b.add(a); } b.userData.spinZ = 1.2; g.add(b); },
  seaarch: g => { box(g, 2.5, 9, 3, -4, 4.5, 0, 0x9a8a78); box(g, 2.5, 9, 3, 4, 4.5, 0, 0x9a8a78); box(g, 11, 2.5, 3, 0, 9.8, 0, 0x8a7a68); box(g, 9, 0.6, 3.2, 0, 11.2, 0, 0x6aa850); },
  lighthouse: g => { for (let i = 0; i < 11; i++) box(g, 2.4 - i * 0.08, 1, 2.4 - i * 0.08, 0, i + 0.5, 0, i % 3 === 2 ? 0xd23a2a : 0xf4f4f0); box(g, 2.6, 0.4, 2.6, 0, 11.2, 0, 0x333333); const l = box(g, 1.6, 1.4, 1.6, 0, 12.1, 0, 0xfff3a0, glow(0xffd84a, 2.5)); l.userData.pulse = true; box(g, 2, 0.6, 2, 0, 13.1, 0, 0xd23a2a); },
  palms: g => { for (let i = 0; i < 3; i++) { const x = (i - 1) * 3.2, h = 4 + i; for (let j = 0; j < h; j++) box(g, 0.5, 1, 0.5, x + j * 0.12, j + 0.5, 0, 0x8a6a40); [[1.8, 0], [-1.8, 0], [0, 1.8], [0, -1.8]].forEach(([a, b]) => box(g, a ? 2.6 : 0.6, 0.3, b ? 2.6 : 0.6, x + h * 0.12 + a / 2, h + 0.2, b / 2, 0x2f9a3a)); } },
  ruintower: g => { for (let y = 0; y < 10; y++) for (let a = 0; a < 8; a++) { if (y > 5 && (a + y) % 3 === 0) continue; if (y > 8 && a > 3) continue; const ang = a / 8 * Math.PI * 2; box(g, 1.6, 1, 1.6, Math.cos(ang) * 2.4, y + 0.5, Math.sin(ang) * 2.4, (a + y) % 4 ? 0x8a8a84 : 0x6a7a5a); } },
  lavavent: g => { for (let i = 0; i < 5; i++) box(g, 9 - i * 1.7, 1.2, 9 - i * 1.7, 0, i * 1.2 + 0.6, 0, 0x2a2422); const l = box(g, 2.2, 0.6, 2.2, 0, 6.2, 0, 0xff7a1a, glow(0xff5a00, 3)); l.userData.pulse = true; },
  mushroom: g => { box(g, 1.6, 6, 1.6, 0, 3, 0, 0xf0ead8); box(g, 7, 1.5, 7, 0, 6.6, 0, 0xd8322a); box(g, 5, 1, 5, 0, 7.8, 0, 0xd8322a); [[-2, 1], [2, -1.5], [0.5, 2.6], [-1.5, -2.5]].forEach(([x, z]) => box(g, 0.9, 0.2, 0.9, x, 8.35, z, 0xffffff)); },
  crystaltree: g => { box(g, 0.8, 5, 0.8, 0, 2.5, 0, 0x6a3a8a); [[0, 6, 0, 1.6], [-1.5, 5, 0.5, 1.1], [1.4, 5.4, -0.6, 1.2], [0.4, 4.4, 1.4, 0.9]].forEach(([x, y, z, s]) => { const c = box(g, s, s * 2, s, x, y, z, 0x8ff0ff, { ...glow(0x3ad0ff, 1.4), transparent: true, opacity: 0.9 }); c.rotation.set(0.4, 0.6, 0.3); }); },
};
export function landmark(key) { const g = G(); LANDMARKS[key](g); g.userData.mark = key; return g; }
export function decoy(i) { const g = G(); if (i % 2) { tree(g, 0, 0, 3); tree(g, 2.5, 1.5, 2.5); } else { box(g, 3, 2, 2.6, 0, 1, 0, 0x8a8580); box(g, 1.6, 1, 1.4, 0.6, 2.3, 0.2, 0x7a7570); } g.userData.decoy = true; return g; }

// ---------- flying craft ----------
export function craftMesh(type, color) {
  const g = G(), body = G(); g.add(body); const spin = [];
  const glass = { transparent: true, opacity: 0.85, roughness: 0.1, metalness: 0.3, emissive: 0x2a6a8a, emissiveIntensity: 0.4 };
  const prop = (x, y, z, s = 1.6, axis = 'z') => { const p = G(); p.position.set(x, y, z); box(p, s, 0.18, 0.12, 0, 0, 0, 0x2a2a2a); box(p, 0.18, s, 0.12, 0, 0, 0, 0x2a2a2a); if (axis === 'y') p.rotation.x = Math.PI / 2; p.userData.axis = axis; spin.push(p); body.add(p); };
  const jet = (x, y, z, c = 0x6ad8ff) => box(body, 0.45, 0.45, 0.3, x, y, z, c, glow(c, 3));
  if (type === 'scout') {
    box(body, 0.7, 0.6, 2.6, 0, 0, 0, color); box(body, 0.6, 0.45, 0.8, 0, 0.42, 0.25, 0x9fe8ff, glass);
    box(body, 4.2, 0.12, 0.8, 0, 0, -0.1, 0xe8eef4); box(body, 1.6, 0.1, 0.5, 0, 0.1, -1.2, 0xe8eef4); box(body, 0.1, 0.6, 0.5, 0, 0.4, -1.2, color); prop(0, 0, 1.4, 1.4); jet(0, 0, -1.35);
  } else if (type === 'cargo') {
    box(body, 2.2, 1.6, 4.4, 0, 1.6, 0, color); box(body, 2.3, 0.3, 4.5, 0, 1.6, 0, 0xa86a2a); box(body, 0.2, 1, 1, 0, 1.6, -2.6, color);
    box(body, 1.4, 0.8, 2, 0, 0, 0, 0x7a5a3a); box(body, 1.2, 0.4, 0.6, 0, 0.2, 1.05, 0x9fe8ff, glass); [-1.2, 1.2].forEach(x => { box(body, 0.1, 0.8, 0.1, x * 0.5, 0.8, 0.8, 0x333333); prop(x, 0, -1.1, 1.2); });
  } else if (type === 'infil') {
    box(body, 0.9, 0.4, 2.8, 0, 0, 0, 0x2a2440); box(body, 3.6, 0.15, 1.4, 0, -0.05, -0.5, 0x332a50); box(body, 2, 0.15, 0.7, 0, -0.05, 0.6, 0x332a50);
    box(body, 0.5, 0.3, 0.9, 0, 0.3, 0.4, 0xc8b8ff, glass); box(body, 3.4, 0.05, 0.1, 0, 0.04, -1.2, color, glow(color, 2.5)); jet(-0.3, 0, -1.45, color); jet(0.3, 0, -1.45, color);
  } else if (type === 'assault') {
    box(body, 1.6, 1.1, 3.2, 0, 0, 0, color); box(body, 1.7, 0.4, 3.3, 0, 0.6, 0, 0x5a5f66); box(body, 0.8, 0.5, 0.9, 0, 0.75, 0.6, 0x9fe8ff, glass);
    [-1.3, 1.3].forEach(x => { box(body, 0.9, 0.9, 1.8, x, -0.1, -0.3, 0x4a4f56); box(body, 0.25, 0.25, 1.4, x, -0.1, 1.1, 0x222222); jet(x, -0.1, -1.25, 0xff9a4a); });
  } else if (type === 'support') {
    box(body, 1.5, 1.2, 2.4, 0, 0, 0, 0xf2f6f2); box(body, 1.52, 0.5, 0.5, 0, 0.1, 0, color, glow(color, 1)); box(body, 0.5, 1.22, 0.5, 0, 0, 0.35, color, glow(color, 1));
    box(body, 1, 0.5, 0.6, 0, 0.1, 1.2, 0x9fe8ff, glass); box(body, 0.4, 0.4, 2, 0, 0.3, -1.9, 0xf2f6f2); box(body, 0.2, 0.6, 0.2, 0, 0.9, 0, 0x333333); prop(0, 1.25, 0, 4, 'y');
  }
  g.userData.update = (t, dt) => { spin.forEach(p => { if (p.userData.axis === 'y') p.rotation.y += dt * 25; else p.rotation.z += dt * 30; }); body.position.y = Math.sin(t * 2 + g.id) * 0.12; };
  return g;
}

// ---------- the main flying base ----------
export function flyingBase(S, CT) {
  const g = G(), u = S.upg, upd = [];
  const hull = island(13, { top: 0x6ab04c, side: 0x6b5a4a, edge: 0x8a7a60, h: 0.4, tt: 'grass', st: 'stone' }, 7, true); hull.scale.set(1.15, 1, 0.8); hull.position.y = -1.2; g.add(hull);
  box(g, 26, 1, 17, 0, 0.5, 0, 0x8a6a45); for (let i = -12; i <= 12; i += 2) box(g, 0.15, 0.05, 17, i, 1.02, 0, 0x6a4f33);
  const trim = [0x7a7f88, 0x8a929c, 0x9aa3ad, 0xd8b04a][u.armour];
  box(g, 26.6, 0.7 + u.armour * 0.3, 0.6, 0, 1.2, 8.7, trim); box(g, 26.6, 0.7 + u.armour * 0.3, 0.6, 0, 1.2, -8.7, trim); box(g, 0.6, 0.7 + u.armour * 0.3, 17.4, 13.3, 1.2, 0, trim); box(g, 0.6, 0.7 + u.armour * 0.3, 17.4, -13.3, 1.2, 0, trim);
  // command tower
  box(g, 4, 6, 4, -9, 4, -4.5, 0xd8d2c4); box(g, 4.4, 1.4, 4.4, -9, 7.6, -4.5, 0x9fe8ff, { transparent: true, opacity: 0.8, emissive: 0x3a9ac0, emissiveIntensity: 0.6 }); box(g, 4.8, 0.5, 4.8, -9, 8.55, -4.5, 0x4a4f56);
  const beacon = box(g, 0.6, 0.6, 0.6, -9, 9.5, -4.5, 0x7dffb0, glow(0x3aff8a, 3)); upd.push(t => beacon.material.emissiveIntensity = 2 + Math.sin(t * 4) * 1.5);
  // hangar bays
  for (let i = 0; i < 1 + u.hangar; i++) { const x = -3 + i * 4.4; box(g, 4, 4, 5, x, 3, -5.8, 0x6a7280); box(g, 3.2, 3, 0.2, x, 2.5, -3.25, 0x2a2f36); box(g, 3.2, 0.2, 0.22, x, 3.9, -3.25, 0xffc94a, glow(0xffb020, 1.4)); }
  // engines & lift
  const engPos = [[-13.8, -5], [-13.8, 5], [13.8, -5], [13.8, 5], [0, -9.5], [0, 9.5]].slice(0, 2 * u.engines);
  engPos.forEach(([x, z]) => { const e = G(); e.position.set(x + Math.sign(x) * 1.2, 1.5, z); box(e, 2, 2, 3, 0, 0, 0, 0x5a5f66); box(e, 1.4, 1.4, 0.3, 0, 0, -1.6, 0x6ad8ff, glow(0x3ac0ff, 3)); const p = G(); p.position.z = 1.7; box(p, 3.6, 0.3, 0.15, 0, 0, 0, 0x2a2a2a); box(p, 0.3, 3.6, 0.15, 0, 0, 0, 0x2a2a2a); e.add(p); upd.push((t, dt) => p.rotation.z += dt * 18); g.add(e); });
  for (let i = 0; i < u.engines + 1; i++) { const c = box(g, 1.6, 2.4, 1.6, -6 + i * 4, -5.5, 0, 0x8ff0ff, { ...glow(0x3ad0ff, 1.8), transparent: true, opacity: 0.9 }); upd.push(t => { c.rotation.y = t * 0.8 + i; c.position.y = -5.5 + Math.sin(t * 1.5 + i) * 0.3; }); }
  // defences
  [[12, 7.5], [-12, 7.5], [12, -7.5], [-12, -7.5], [5, 7.5], [-5, 7.5]].slice(0, u.defences * 2).forEach(([x, z]) => { const t0 = G(); t0.position.set(x, 1.5, z); box(t0, 1.4, 1, 1.4, 0, 0.5, 0, 0x4a4f56); const hd = G(); hd.position.y = 1.4; box(hd, 1, 0.8, 1, 0, 0, 0, 0x6a7078); box(hd, 0.2, 0.2, 1.4, -0.2, 0, 0.9, 0x222222); box(hd, 0.2, 0.2, 1.4, 0.2, 0, 0.9, 0x222222); t0.add(hd); upd.push(t => hd.rotation.y = Math.sin(t * 0.7 + x) * 1.2); g.add(t0); });
  // workshop crane
  if (u.workshop) { box(g, 0.8, 5 + u.workshop, 0.8, 9.5, 3.5 + u.workshop / 2, -5.5, 0xe0a020); const arm = G(); arm.position.set(9.5, 6 + u.workshop, -5.5); box(arm, 0.6, 0.6, 6, 0, 0, 2.4, 0xe0a020); box(arm, 0.08, 2.5, 0.08, 0, -1.3, 5, 0x333333); g.add(arm); upd.push(t => arm.rotation.y = Math.sin(t * 0.3) * 0.6); }
  // vault
  if (u.vault) { const s = 1.6 + u.vault * 0.6; box(g, s, s, s, 10.5, 1 + s / 2, 4.5, 0x5a5f66); box(g, s * 0.6, s * 0.6, 0.1, 10.5, 1 + s / 2, 4.5 - s / 2 - 0.05, 0xffd24a, glow(0xffb000, 1.2)); }
  // nav dishes
  for (let i = 0; i < u.nav; i++) { const d = G(); d.position.set(-11 + i * 0, 9 + i * 1.2, -4.5); box(d, 0.2, 1.5, 0.2, 2 + i * 0.6, 0, 0, 0x888888); const dish = G(); dish.position.set(2 + i * 0.6, 0.8, 0); box(dish, 1.8, 0.15, 1.8, 0, 0, 0, 0xe8e8e8); box(dish, 0.2, 0.6, 0.2, 0, 0.35, 0, 0xff5a4a, glow(0xff3a2a, 2)); dish.rotation.x = 0.5; d.add(dish); upd.push((t, dt) => d.rotation.y += dt * (0.8 + i)); g.add(d); }
  // crew quarters cabins
  for (let i = 0; i < u.quarters; i++) { box(g, 3, 2.4, 2.8, -9, 2.2, 1.5 + i * 3.1, 0xc9b28a); box(g, 3.3, 0.5, 3.1, -9, 3.6, 1.5 + i * 3.1, 0x8a4a30); box(g, 0.8, 0.8, 0.1, -7.45, 2.4, 1.5 + i * 3.1, 0xffe8a0, glow(0xffc040, 1.2)); }
  // landing pads + parked fleet
  const pads = [[-1, 2.5], [4, 2.5], [9, 0], [1.5, 6.3], [6.5, 6.3]];
  S.fleet.forEach((c, i) => { const [x, z] = pads[i] || [0, 0]; box(g, 3.6, 0.1, 3.6, x, 1.05, z, 0x3a3f46); box(g, 3.2, 0.12, 0.12, x, 1.1, z, 0xffd24a); const m = craftMesh(c.type, CT[c.type].color); m.position.set(x, 1.9, z); m.rotation.y = Math.PI; m.userData.craftId = c.id; if (c.hp <= 0) m.rotation.z = 0.25; g.add(m); upd.push(m.userData.update); });
  g.userData.update = (t, dt) => { upd.forEach(f => f(t, dt)); g.position.y = Math.sin(t * 0.6) * 0.5; g.rotation.z = Math.sin(t * 0.4) * 0.01; };
  return g;
}

// ---------- streamer base (raid target) ----------
export function streamerHouse(color, def) {
  const g = G();
  box(g, 9, 0.6, 9, 0, 0.3, 0, 0x6a6560);
  box(g, 7, 4, 6, 0, 2.6, 0, 0xd8d0c0); box(g, 7.4, 0.6, 6.4, 0, 4.9, 0, color); box(g, 5, 1.6, 4, 0, 6, 0, 0xd8d0c0); box(g, 5.4, 0.5, 4.4, 0, 7, 0, color);
  box(g, 1.6, 2.4, 0.2, 0, 1.8, 3.05, 0x5a3a24);
  const screen = box(g, 2.6, 1.4, 0.1, 2, 3, 3.05, 0x8a2aff, glow(color, 2)); screen.userData.pulse = true;
  for (let i = 0; i < def; i++) { const a = i / Math.max(1, def) * Math.PI * 2; box(g, 1, 1.5 + def * 0.3, 1, Math.cos(a) * 5.5, 1, Math.sin(a) * 5.5, 0x7a7f88); }
  return g;
}

// ---------- particles ----------
export function particles(scene) {
  const pool = [];
  return {
    burst(pos, color, n = 14, spd = 8, size = 0.35, grav = 12, life = 0.6) {
      for (let i = 0; i < n; i++) {
        const m = new THREE.Mesh(GEO, mat(color, { ...glow(color, 2), noTex: true })); m.scale.setScalar(size * (0.5 + Math.random()));
        m.position.copy(pos); m.userData.v = new THREE.Vector3((Math.random() - 0.5) * spd, Math.random() * spd, (Math.random() - 0.5) * spd); m.userData.life = life + Math.random() * life; m.userData.g = grav;
        scene.add(m); pool.push(m);
      }
    },
    update(dt) {
      for (let i = pool.length - 1; i >= 0; i--) { const m = pool[i]; m.userData.life -= dt; m.userData.v.y -= m.userData.g * dt; m.position.addScaledVector(m.userData.v, dt); m.scale.multiplyScalar(0.97); if (m.userData.life <= 0) { scene.remove(m); pool.splice(i, 1); } }
    },
  };
}

export function animateTagged(root, t, dt) {
  if (!root.userData.tagged) { const l = []; root.traverse(o => { if (o.userData.spinZ || o.userData.pulse) l.push(o); }); root.userData.tagged = l; }
  root.userData.tagged.forEach(o => { if (o.userData.spinZ) o.rotation.z += dt * o.userData.spinZ; if (o.userData.pulse && o.material) o.material.emissiveIntensity = 1.6 + Math.sin(t * 3) * 1.2; });
}
