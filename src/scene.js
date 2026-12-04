// BLOCKWARS AI — voxel rendering helpers & builders
import * as THREE from 'three';

// ---------- textured materials ----------
import { blockTex, classify, waterNormal, cloudPuff } from './textures.js';
import { DEFAULT_PARTS } from './state.js';
const GEO = new THREE.BoxGeometry(1, 1, 1);
const geoCache = new Map();
// box geometry whose UVs repeat once per world unit, so textures never stretch
function geo(w, h, d) {
  // bevelled box at real size; UVs repeat once per world unit so textures never stretch
  const k = [w, h, d].map(v => Math.round(v * 40)).join(); let g = geoCache.get(k); if (g) return g;
  const r = Math.min(0.09, Math.min(w, h, d) * 0.2), sg = r > 0.012 ? 2 : 1;
  g = new THREE.BoxGeometry(w, h, d, sg, sg, sg);
  if (sg > 1) { const p = g.attributes.position, v = new THREE.Vector3(), c = new THREE.Vector3(), hx = w / 2 - r, hy = h / 2 - r, hz = d / 2 - r, cl = (x, a) => Math.max(-a, Math.min(a, x));
    for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); c.set(cl(v.x, hx), cl(v.y, hy), cl(v.z, hz)); const n = v.clone().sub(c); if (n.lengthSq() > 1e-9) v.copy(c).addScaledVector(n.normalize(), r); p.setXYZ(i, v.x, v.y, v.z); }
    g.computeVertexNormals(); }
  const uv = g.attributes.uv, dims = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]], per = (sg + 1) * (sg + 1);
  for (let f = 0; f < 6; f++) for (let j = 0; j < per; j++) { const i = f * per + j; uv.setXY(i, uv.getX(i) * Math.max(0.25, dims[f][0]), uv.getY(i) * Math.max(0.25, dims[f][1])); }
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
  const m = new THREE.Mesh(geo(w, h, d), mat(c, o)); m.position.set(x, y, z);
  m.castShadow = m.receiveShadow = !(o && o.transparent); p.add(m); return m;
}
const glow = (c, i = 1.6) => ({ emissive: c, emissiveIntensity: i });
// cylinder helper: axis 'x' | 'y' | 'z'
export function cyl(p, rt, rb, len, x, y, z, c, o, axis = 'y', seg = 20) {
  const g = new THREE.CylinderGeometry(rt, rb, len, seg); if (axis === 'x') g.rotateZ(Math.PI / 2); if (axis === 'z') g.rotateX(Math.PI / 2);
  const m = new THREE.Mesh(g, mat(c, o)); m.position.set(x, y, z); m.castShadow = m.receiveShadow = !(o && o.transparent); p.add(m); return m;
}
// engine nozzle pointing along -x (mothership) or -z (craft)
function nozzle(p, r, x, y, z, axis, glowC = 0x3ac0ff) {
  const sgn = -1, L = r * 1.6, ax = axis;
  const o = ax === 'x' ? [x, y, z] : [x, y, z];
  cyl(p, r * 0.92, r * 1.08, L, o[0], o[1], o[2], 0x3a3f46, { tex: 'metal' }, ax, 24);
  const off = (L / 2 + 0.02) * sgn, gp = ax === 'x' ? [x + off, y, z] : [x, y, z + off];
  cyl(p, r * 0.78, r * 0.78, 0.06, gp[0], gp[1], gp[2], 0x9fe8ff, { ...glow(glowC, 3.5), noTex: true }, ax, 24);
  const rp = ax === 'x' ? [x + off * 0.6, y, z] : [x, y, z + off * 0.6];
  cyl(p, r * 1.1, r * 1.1, L * 0.18, rp[0], rp[1], rp[2], 0x2a2f36, { tex: 'metal' }, ax, 24);
}
export { nozzle };
const G = () => new THREE.Group();

// ---------- environment ----------
export function makeSky(top, bottom, sunDir) {
  const m = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { t: { value: new THREE.Color(top) }, b: { value: new THREE.Color(bottom) }, s: { value: sunDir.clone().normalize() } },
    vertexShader: 'varying vec3 vP;void main(){vP=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: 'uniform vec3 t,b,s;varying vec3 vP;void main(){float h=clamp(vP.y*1.3+.12,0.,1.);vec3 c=mix(b,t,pow(h,.75));float sd=max(dot(vP,s),0.);c+=vec3(1.,.86,.62)*(pow(sd,90.)*2.+pow(sd,8.)*.22);c+=vec3(.9,.95,1.)*pow(1.-abs(vP.y),8.)*.18;c=mix(c,b*vec3(.78,.86,.96),clamp(-vP.y*2.5,0.,1.));gl_FragColor=vec4(c,1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}',
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(500, 32, 16), m); sky.renderOrder = -1; sky.frustumCulled = false; return sky;
}

export function makeWorld(opts = {}) {
  const { top = 0x2a64b0, bottom = 0xc4d8e8, fogNear = 60, fogFar = 320, shadow = 40, sea = false, seaY = 0, seaColor = 0x2a78b8 } = opts;
  const scene = new THREE.Scene();
  const sun = new THREE.Vector3(0.55, 0.7, 0.35);
  const sky = makeSky(top, bottom, sun); scene.add(sky);
  scene.fog = new THREE.Fog(bottom, fogNear, fogFar);
  const hemi = new THREE.HemisphereLight(0xdcefff, 0x4d5a3a, 1.05); scene.add(hemi);
  // stars + moon for night
  const sp = new Float32Array(1500 * 3); for (let i = 0; i < 1500; i++) { const u = Math.random() * 2 - 1, a = Math.random() * Math.PI * 2, r = Math.sqrt(1 - u * u); sp.set([Math.cos(a) * r * 470, Math.abs(u) * 470 - 40, Math.sin(a) * r * 470], i * 3); }
  const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(sp, 3));
  const stars = new THREE.Points(sg, new THREE.PointsMaterial({ color: 0xffffff, size: 1.6, sizeAttenuation: false, transparent: true, opacity: 0, fog: false, depthWrite: false })); stars.frustumCulled = false; scene.add(stars);
  const mc = document.createElement('canvas'); mc.width = mc.height = 64; const mg = mc.getContext('2d'), grd = mg.createRadialGradient(32, 32, 4, 32, 32, 32); grd.addColorStop(0, 'rgba(240,244,255,1)'); grd.addColorStop(0.45, 'rgba(225,232,255,.95)'); grd.addColorStop(0.55, 'rgba(180,200,255,.25)'); grd.addColorStop(1, 'rgba(180,200,255,0)'); mg.fillStyle = grd; mg.fillRect(0, 0, 64, 64);
  const mt = new THREE.CanvasTexture(mc); mt.colorSpace = THREE.SRGBColorSpace; const moon = new THREE.Sprite(new THREE.SpriteMaterial({ map: mt, transparent: true, fog: false, depthWrite: false })); moon.scale.setScalar(36); scene.add(moon);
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
  const clouds = G(), pm = new THREE.SpriteMaterial({ map: cloudPuff(), transparent: true, depthWrite: false, opacity: 0.6, fog: true });
  for (let i = 0; i < 46; i++) {
    const low = i >= 18, c = G(), n = low ? 10 : 6 + Math.floor(Math.random() * 6), sc = low ? 2.2 : 1;
    for (let j = 0; j < n; j++) { const sp = new THREE.Sprite(pm); const s2 = (14 + Math.random() * 18) * sc; sp.scale.set(s2 * 1.5, s2, 1); sp.position.set((Math.random() - 0.5) * 30 * sc, (Math.random() - 0.5) * 5 * sc, (Math.random() - 0.5) * 18 * sc); c.add(sp); }
    { let x, z; do { x = Math.random() * 600 - 300; z = Math.random() * 600 - 300; } while (!low && Math.hypot(x, z) < 90); c.position.set(x, low ? -55 - Math.random() * 35 : 55 + Math.random() * 60, z); } c.userData.v = 1 + Math.random() * 2; clouds.add(c);
  }
  scene.add(clouds); scene.userData.cloudMat = pm;
  upd.push((t, dt) => clouds.children.forEach(c => { c.position.x += c.userData.v * dt; const F = scene.userData.focus, fx = F ? F.x : 0, fz = F ? F.z : 0; if (c.position.x - fx > 300) c.position.x -= 600; else if (c.position.x - fx < -300) c.position.x += 600; if (c.position.z - fz > 300) c.position.z -= 600; else if (c.position.z - fz < -300) c.position.z += 600; }));
  scene.userData.update = (t, dt) => upd.forEach(f => f(t, dt));
  scene.userData.sunLight = dl; Object.assign(scene.userData, { sky, hemi, stars, moon, baseIntensity: 2.6 });
  return scene;
}

// ---------- day / night ----------
const _c1 = new THREE.Color(), _c2 = new THREE.Color(), DAYT = new THREE.Color(0x2a64b0), DAYB = new THREE.Color(0xc4d8e8), NIGHTT = new THREE.Color(0x040814), NIGHTB = new THREE.Color(0x0c1830), DUSK = new THREE.Color(0xf0864a);
// tod: 0 = midnight, 0.25 = sunrise, 0.5 = noon, 0.75 = sunset. Returns daylight 0..1.
export function applyTime(scene, tod, camPos, focus) {
  const u = scene.userData; if (!u.sky) return 1;
  const ang = (tod - 0.25) * Math.PI * 2, el = Math.sin(ang), dir = new THREE.Vector3(Math.cos(ang) * 0.75, el, 0.45).normalize();
  const day = THREE.MathUtils.smoothstep(el, -0.12, 0.28), dusk = Math.exp(-Math.pow(el / 0.2, 2));
  _c1.copy(NIGHTT).lerp(DAYT, day).lerp(DUSK, dusk * 0.18); _c2.copy(NIGHTB).lerp(DAYB, day).lerp(DUSK, dusk * 0.55);
  u.sky.material.uniforms.t.value.copy(_c1); u.sky.material.uniforms.b.value.copy(_c2); u.sky.material.uniforms.s.value.copy(el > -0.1 ? dir : dir.clone().negate());
  if (scene.fog) scene.fog.color.copy(_c2);
  const dl = u.sunLight, moonDir = dir.clone().negate();
  const F = focus || scene.userData.focus; if (el > -0.05) { dl.position.copy(dir).multiplyScalar(80); dl.color.setHSL(0.09 - dusk * 0.04, 0.35 + dusk * 0.5, 0.86 - dusk * 0.12); dl.intensity = u.baseIntensity * (0.25 + 0.75 * day) + dusk * 1.1; }
  else { dl.position.copy(moonDir).multiplyScalar(80); dl.color.set(0x9ab4ff); dl.intensity = 0.85; }
  if (F) { dl.position.add(F); dl.target.position.copy(F); dl.target.updateMatrixWorld(); }
  u.hemi.intensity = 0.38 + 0.7 * day + dusk * 0.2; u.hemi.color.copy(_c2).lerp(new THREE.Color(0xdcefff), day * 0.6); u.hemi.groundColor.set(day > 0.5 ? 0x4d5a3a : 0x101624);
  u.stars.material.opacity = Math.max(0, 1 - day * 1.6) * 0.95;
  if (u.cloudMat) u.cloudMat.color.copy(_c2).lerp(new THREE.Color(0xffffff), 0.35 + day * 0.65).lerp(DUSK, dusk * 0.25); u.moon.visible = el < 0.15;
  u.moon.position.copy(moonDir).multiplyScalar(420); if (camPos) { u.moon.position.add(camPos); u.stars.position.copy(camPos); u.sky.position.copy(camPos); }
  if (scene.environment) scene.environmentIntensity = 0.1 + 0.45 * day;
  return day;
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
export function island(R, pal, seed = 1, floating = false, flat = 1) {
  // smooth natural floating island: grassy/sandy top surface + rocky underside
  const Hf = (x, z) => { const wob = 1 + n2(x * 0.6, z * 0.6, seed) * 0.12, d = Math.hypot(x, z) / (R * wob);
    if (d > 1) return -1 - (d - 1) * 40; return Math.max(0.2, (1 - d * d) * pal.h * 2 * flat + n2(x, z, seed) * pal.h * 0.6 * flat + 1 + n2(x * 2.3, z * 2.3, seed + 3) * 0.15); };
  // polar grid so the top surface ends cleanly at the island rim
  const rings = Math.max(12, Math.round(R * 0.9)), segs = Math.min(200, Math.max(48, Math.round(R * 5))), vtx = [], idx = [];
  vtx.push(0, 0, 0); for (let r = 1; r <= rings; r++) for (let k = 0; k < segs; k++) { const a = k / segs * Math.PI * 2, rr = r / rings * R * 1.04; vtx.push(Math.cos(a) * rr, 0, Math.sin(a) * rr); }
  for (let k = 0; k < segs; k++) idx.push(0, 1 + ((k + 1) % segs), 1 + k);
  for (let r = 1; r < rings; r++) for (let k = 0; k < segs; k++) { const a0 = 1 + (r - 1) * segs + k, a1 = 1 + (r - 1) * segs + (k + 1) % segs, b0 = a0 + segs, b1 = a1 + segs; idx.push(a0, a1, b1, a0, b1, b0); }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(vtx, 3)); geo.setIndex(idx);
  const uvs = new Float32Array(vtx.length / 3 * 2); for (let i = 0; i < vtx.length / 3; i++) { uvs[i * 2] = vtx[i * 3] * 0.35; uvs[i * 2 + 1] = vtx[i * 3 + 2] * 0.35; } geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  const pos = geo.attributes.position, col = new Float32Array(pos.count * 3), top = new THREE.Color(pal.top), edge = new THREE.Color(pal.edge), rock = new THREE.Color(pal.side), c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) { const x = pos.getX(i), z = pos.getZ(i), y = Hf(x, z), wob = 1 + n2(x * 0.6, z * 0.6, seed) * 0.12, d = Math.hypot(x, z) / (R * wob);
    pos.setY(i, Math.max(y, -1.5)); c.copy(d > 0.9 ? edge : top).lerp(rock, d > 1 ? 1 : 0).offsetHSL(0, 0, n2(x * 1.7, z * 1.7, seed + 9) * 0.04); col.set([c.r, c.g, c.b], i * 3); }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3)); geo.computeVertexNormals();
  const tt = blockTex(pal.tt || 'grass'), surf = new THREE.MeshStandardMaterial({ vertexColors: true, map: tt.map, normalMap: tt.normalMap, normalScale: new THREE.Vector2(0.8, 0.8), roughness: 0.95 });
  const sm = new THREE.Mesh(geo, surf); sm.castShadow = sm.receiveShadow = true; sm.userData.tile = 0.35;
  const g = G(); g.add(sm);
  // rocky underside
  const ug = new THREE.SphereGeometry(1, 48, 24, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), up = ug.attributes.position;
  const ucol = new Float32Array(up.count * 3), rc = new THREE.Color();
  for (let i = 0; i < up.count; i++) { const x = up.getX(i), y = up.getY(i), z = up.getZ(i), k = 0.985 + -y * (n2(x * 4 + seed, z * 4, seed) * 0.18 + Math.abs(n2(x * 13, z * 13, seed + 5)) * 0.1);
    const spike = Math.pow(Math.abs(n2(x * 9 + 1, z * 9, seed + 7)), 3) * 0.9, depthK = (floating ? R * 0.7 : 4) * (1 + n2(x * 6, z * 6, seed + 2) * 0.35 + spike);
    up.setXYZ(i, x * R * 1.02 * k, y * depthK, z * R * 1.02 * k); rc.set(pal.side).offsetHSL(0, -0.05, -0.12 * -y + n2(x * 8, z * 8, seed) * 0.05); if (y > -0.12) rc.lerp(new THREE.Color(0x5a4630), 0.35); ucol.set([rc.r, rc.g, rc.b], i * 3); }
  ug.setAttribute('color', new THREE.BufferAttribute(ucol, 3)); ug.computeVertexNormals(); const st = blockTex(pal.st === 'sand' ? 'sand' : 'stone');
  const um = new THREE.Mesh(ug, new THREE.MeshStandardMaterial({ vertexColors: true, map: st.map, normalMap: st.normalMap, normalScale: new THREE.Vector2(1.4, 1.4), roughness: 1, flatShading: true })); um.position.y = 0.2; um.castShadow = um.receiveShadow = true;
  ug.attributes.uv.array.forEach((v, i, a) => { a[i] = v * 12; });
  g.add(um);
  g.userData.heightAt = (x, z) => Math.max(0, Hf(x, z));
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

// ---------- flying craft (built from parts) ----------
export function craftMesh(a, paint) {
  const spec = typeof a === 'string' ? { parts: { ...DEFAULT_PARTS[a] }, partLv: { hull: 1, engine: 1, wings: 1, module: 1 }, paint } : a;
  const P = spec.parts, L = spec.partLv || { hull: 1, engine: 1, wings: 1, module: 1 }, col = spec.paint;
  const g = G(), body = G(); g.add(body); const spin = [], upd = [];
  const glass = { transparent: true, opacity: 0.85, roughness: 0.1, metalness: 0.3, emissive: 0x2a6a8a, emissiveIntensity: 0.4, noTex: true };
  const prop = (x, y, z, s = 1.6, axis = 'z') => { const p = G(); p.position.set(x, y, z); box(p, s, 0.18, 0.12, 0, 0, 0, 0x2a2a2a); box(p, 0.18, s, 0.12, 0, 0, 0, 0x2a2a2a); if (axis === 'y') p.rotation.x = Math.PI / 2; p.userData.axis = axis; spin.push(p); body.add(p); };
  const jet = (x, y, z, c = 0x6ad8ff, s = 0.45) => { const ng = G(); ng.position.set(x, y, z + 0.2); ng.rotation.y = Math.PI; nozzle(ng, s * 0.62, 0, 0, 0, 'z', c); body.add(ng); };
  // hull
  let len = 2.8, wid = 1.1, ht = 0.8, cz = 0.5, cy = 0.5;
  if (P.hull === 'light') { box(body, 0.7, 0.55, 2.6, 0, 0, 0, col); len = 2.6; wid = 0.7; ht = 0.55; }
  else if (P.hull === 'standard') { box(body, 1.1, 0.8, 2.8, 0, 0, 0, col); box(body, 1.12, 0.2, 2.82, 0, -0.3, 0, 0xe8eef4); }
  else if (P.hull === 'heavy') { box(body, 1.6, 1.1, 3.2, 0, 0, 0, col); box(body, 1.7, 0.4, 3.3, 0, 0.6, 0, 0x5a5f66); len = 3.2; wid = 1.6; ht = 1.1; }
  else if (P.hull === 'armoured') { box(body, 1.9, 1.3, 3.4, 0, 0, 0, 0x5a5f66); box(body, 1.7, 1.36, 3.0, 0, 0, 0, col); [-1, 1].forEach(x => box(body, 0.15, 1, 2.6, x, 0, 0, 0x3a3f46)); len = 3.4; wid = 1.9; ht = 1.3; }
  else if (P.hull === 'pod') { const dk = new THREE.Color(col).multiplyScalar(0.65).getHex(), gr = new THREE.Color(col).lerp(new THREE.Color(0x8a9098), 0.65).getHex();
    box(body, 1.8, 0.9, 2.4, 0, 0, -0.2, gr); box(body, 1.5, 0.55, 1.1, 0, -0.18, 1.45, gr); box(body, 1.82, 0.12, 0.5, 0, -0.1, 0.6, col); box(body, 1.92, 0.14, 2.5, 0, 0.5, -0.35, dk);
    const cn = box(body, 1.45, 0.75, 1.5, 0, 0.42, 0.95, 0x8fc8ff, glass); cn.rotation.x = 0.5;
    [-1, 1].forEach(sg => { box(body, 0.45, 0.62, 2.7, sg * 1.08, -0.1, -0.35, 0x5a6068); box(body, 0.06, 0.32, 1.9, sg * 1.32, -0.1, -0.55, 0x4ad8ff, glow(0x3ad0ff, 3)); box(body, 0.28, 0.14, 0.1, sg * 0.85, -0.22, 2.02, 0xffd24a, glow(0xffc020, 2.5)); jet(sg * 0.55, 0.02, -1.75, 0x6ad8ff, 0.55); });
    for (let i = 0; i < 7; i++) { const f = box(body, 0.95, 0.05, 0.42, 0, 0.98 + i * 0.1, -0.85 - i * 0.13, 0xd8dce2); f.rotation.x = -0.6; }
    len = 2.8; wid = 1.8; ht = 0.9; }
  else if (P.hull === 'airship') { const gr = new THREE.Color(col).lerp(new THREE.Color(0x8a9098), 0.6).getHex(); box(body, 2.2, 1.6, 4.4, 0, 1.6, 0, gr, { tex: 'metal' }); box(body, 2.3, 0.3, 4.5, 0, 1.6, 0, 0x3a4250, { tex: 'metal' }); [-1, 1].forEach(sg => box(body, 0.06, 0.25, 3.6, sg * 1.13, 1.6, 0, 0x4ad8ff, glow(0x3ad0ff, 2.5))); box(body, 0.2, 1, 1, 0, 1.6, -2.6, col); box(body, 1.4, 0.8, 2, 0, 0, 0, 0x4a5058, { tex: 'metal' }); [-0.6, 0.6].forEach(x => box(body, 0.1, 0.8, 0.1, x, 0.8, 0.8, 0x333333)); len = 2; wid = 1.4; ht = 0.8; cz = 0.3; cy = 0.2; }
  if (P.hull !== 'pod') box(body, wid * 0.6, 0.45, 0.8, 0, ht / 2 + 0.15 - (P.hull === 'airship' ? 0.35 : 0), len / 2 - 0.6 + cz - 0.5, 0x9fe8ff, glass);
  if (P.hull !== 'airship' && P.hull !== 'pod') box(body, 0.1, 0.6, 0.5, 0, ht / 2 + 0.25, -len / 2 + 0.25, col);
  // wings
  const wc = 0xe8eef4;
  if (P.wings === 'short') box(body, wid + 1.4, 0.14, 0.7, 0, 0, -0.2, wc);
  else if (P.wings === 'standard') { box(body, wid + 3, 0.12, 0.8, 0, 0, -0.1, wc); box(body, 1.6, 0.1, 0.5, 0, 0.1, -len / 2 + 0.2, wc); }
  else if (P.wings === 'long') { box(body, wid + 4.6, 0.1, 0.7, 0, 0, -0.1, wc); [-1, 1].forEach(sg => box(body, 0.1, 0.5, 0.6, sg * (wid / 2 + 2.3), 0.2, -0.1, col)); }
  else if (P.wings === 'delta') [-1, 1].forEach(sg => { const m = box(body, 2.2, 0.12, 1.5, sg * (wid / 2 + 0.85), 0, -0.4, col); m.rotation.y = sg * 0.45; box(body, 0.08, 0.05, 1.2, sg * (wid / 2 + 1.6), 0.08, -0.7, 0x9a7bff, glow(0x9a7bff, 2)); });
  [-1, 1].forEach(sg => box(body, 0.15, 0.15, 0.15, sg * (wid / 2 + (P.wings === 'long' ? 2.3 : P.wings === 'standard' ? 1.5 : 0.7)), 0.1, -0.1, sg < 0 ? 0xff3a3a : 0x3aff6a, glow(sg < 0 ? 0xff3a3a : 0x3aff6a, 3)));
  // engines
  if (P.engine === 'prop') { if (P.hull === 'airship') [-1.2, 1.2].forEach(x => prop(x, 0, -1.1, 1.2)); else prop(0, 0, len / 2 + 0.1, 1.4); }
  else if (P.engine === 'jet') jet(0, 0, -len / 2 - 0.1, 0x6ad8ff, 0.5 + 0.1 * L.engine);
  else if (P.engine === 'twin') [-1, 1].forEach(sg => jet(sg * (wid / 2 - 0.05), -0.05, -len / 2 - 0.1, 0xff9a4a, 0.4 + 0.08 * L.engine));
  else if (P.engine === 'ion') { const r = G(); r.position.set(0, 0, -len / 2 - 0.4); box(r, 0.5, 0.5, 0.5, 0, 0, 0, 0x6ac8ff, glow(0x3aa8ff, 4)); for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2; box(r, 0.2, 0.2, 0.2, Math.cos(a) * 0.6, Math.sin(a) * 0.6, 0, 0xbfe8ff, glow(0x6ac8ff, 3)); } body.add(r); upd.push((t, dt) => r.rotation.z += dt * 4); }
  // module
  const M = P.module;
  if (M === 'cargo') { box(body, wid * 0.85, 0.7, 1.5, 0, -ht / 2 - 0.4, 0, 0x8a6a3a); box(body, wid * 0.9, 0.1, 0.12, 0, -ht / 2 - 0.4, 0.4, 0x3a2a1a); box(body, wid * 0.9, 0.1, 0.12, 0, -ht / 2 - 0.4, -0.4, 0x3a2a1a); }
  else if (M === 'cannon') [-1, 1].forEach(sg => { box(body, 0.4, 0.4, 0.8, sg * (wid / 2 + 0.2), -0.1, 0.4, 0x3a3f46); box(body, 0.2, 0.2, 1.2 + 0.2 * L.module, sg * (wid / 2 + 0.2), -0.1, 1.2, 0x1a1a1a); });
  else if (M === 'repair') { const d = G(); box(d, 0.45, 0.45, 0.45, 0, 0, 0, 0x6dffa0, glow(0x3aff8a, 2)); body.add(d); upd.push(t => d.position.set(Math.cos(t * 2) * (wid + 0.8), 0.6, Math.sin(t * 2) * 1.5)); }
  else if (M === 'scanner') { const d = G(); d.position.set(0, ht / 2 + 0.5, -0.3); box(d, 0.15, 0.5, 0.15, 0, -0.2, 0, 0x888888); const dish = box(d, 1 + 0.2 * L.module, 0.1, 1 + 0.2 * L.module, 0, 0.1, 0, 0xe8e8e8); dish.rotation.x = 0.5; box(d, 0.15, 0.3, 0.15, 0, 0.3, 0, 0xff4a3a, glow(0xff3a2a, 2)); body.add(d); upd.push((t, dt) => d.rotation.y += dt * 2); }
  else if (M === 'cloak') [-1, 1].forEach(sg => { const f = box(body, 0.08, 0.7, 1, sg * 0.35, ht / 2 + 0.3, -len / 2 + 0.6, 0xc8a8ff, { ...glow(0x9a6aff, 2), transparent: true, opacity: 0.8 }); f.rotation.z = sg * 0.3; });
  else if (M === 'plates') [-1, 1].forEach(sg => box(body, 0.15, ht * 0.9, len * 0.75, sg * (wid / 2 + 0.08), 0, 0, 0x7a7f88));
  // prestige trim at high part levels
  if (Object.values(L).reduce((x, y) => x + y, 0) >= 9) box(body, wid + 0.04, 0.1, 0.3, 0, ht / 2 - 0.05, 0.3, 0xffd24a, glow(0xffb000, 1));
  g.userData.update = (t, dt) => { spin.forEach(p => { if (p.userData.axis === 'y') p.rotation.y += dt * 25; else p.rotation.z += dt * 30; }); upd.forEach(f => f(t, dt)); body.position.y = Math.sin(t * 2 + g.id) * 0.12; };
  return g;
}

// ---------- interiors ----------
const DECOR_B = {
  plant: g => { box(g, 0.9, 0.8, 0.9, 0, 0.4, 0, 0xb0603a); box(g, 1.3, 1, 1.3, 0, 1.4, 0, 0x2f8a3a); box(g, 0.8, 0.8, 0.8, 0.2, 2.2, 0.1, 0x3aa048); },
  lamp: g => { box(g, 0.2, 2.6, 0.2, 0, 1.3, 0, 0x3a3a3a); box(g, 0.7, 0.7, 0.7, 0, 2.9, 0, 0xffe0a0, glow(0xffb040, 2.5)); },
  rug: g => { box(g, 4, 0.06, 2.6, 0, 0.04, 0, 0xa83a3a); box(g, 3.4, 0.07, 2, 0, 0.05, 0, 0xd8a040); },
  crates: g => { box(g, 1.2, 1.2, 1.2, 0, 0.6, 0, 0x9a6a3a); box(g, 1, 1, 1, 1.2, 0.5, 0.2, 0x8a5a2a); box(g, 0.9, 0.9, 0.9, 0.4, 1.65, 0.1, 0xa87a4a); },
  arcade: g => { box(g, 1.2, 2.4, 1, 0, 1.2, 0, 0x2a2a6a); box(g, 0.9, 0.7, 0.1, 0, 1.8, 0.51, 0x6affff, glow(0x3affff, 2)); box(g, 1, 0.2, 0.5, 0, 1.2, 0.6, 0x1a1a3a); box(g, 0.15, 0.15, 0.15, -0.2, 1.35, 0.7, 0xff3a3a, glow(0xff3a3a, 2)); },
  aquarium: g => { box(g, 2.4, 0.7, 1, 0, 0.35, 0, 0x4a3a2a); box(g, 2.3, 1.3, 0.9, 0, 1.35, 0, 0x6ad0ff, { transparent: true, opacity: 0.45, emissive: 0x1a6aa0, emissiveIntensity: 0.6, noTex: true }); [[-0.6, 1.3], [0.4, 1.6], [0.7, 1.1]].forEach(([x, y]) => box(g, 0.3, 0.15, 0.1, x, y, 0, 0xff8a2a, glow(0xff6a00, 1))); },
  trophy: g => { box(g, 2, 2.6, 0.8, 0, 1.3, 0, 0x5a3a24); box(g, 1.8, 2.2, 0.1, 0, 1.4, 0.41, 0xbfe8ff, { transparent: true, opacity: 0.3, noTex: true }); [0.7, 1.5, 2.2].forEach((y, i) => box(g, 0.4, 0.5, 0.3, -0.5 + i * 0.5, y, 0, 0xffd24a, glow(0xffb000, 0.8))); },
  banner: g => { box(g, 0.15, 4, 0.15, 0, 2, 0, 0x6a4a2a); box(g, 1.8, 2.4, 0.08, 0.95, 2.6, 0, 0x2a8a3a); box(g, 0.8, 0.8, 0.1, 0.95, 2.8, 0.03, 0x9ef06c, glow(0x9ef06c, 1)); },
  maptable: g => { box(g, 2.6, 0.2, 1.8, 0, 1.1, 0, 0x7a5a3a); [[-1.1, -0.7], [1.1, -0.7], [-1.1, 0.7], [1.1, 0.7]].forEach(([x, z]) => box(g, 0.2, 1, 0.2, x, 0.5, z, 0x5a3a24)); box(g, 2.2, 0.05, 1.4, 0, 1.23, 0, 0x8ad8b0, glow(0x3aa880, 0.8)); },
  bunk: g => { [0.5, 1.9].forEach(y => { box(g, 1.4, 0.3, 3, 0, y, 0, 0x7a5a3a); box(g, 1.3, 0.25, 2.8, 0, y + 0.25, 0, 0x4a6ab0); box(g, 1, 0.2, 0.6, 0, y + 0.45, -1.1, 0xf0f0f0); }); [[-0.65, -1.45], [0.65, -1.45], [-0.65, 1.45], [0.65, 1.45]].forEach(([x, z]) => box(g, 0.15, 2.6, 0.15, x, 1.3, z, 0x5a3a24)); },
  globe: g => { box(g, 0.8, 0.2, 0.8, 0, 0.1, 0, 0x5a3a24); box(g, 0.15, 1.2, 0.15, 0, 0.7, 0, 0x8a6a3a); const s = new THREE.Mesh(new THREE.IcosahedronGeometry(0.8, 1), new THREE.MeshStandardMaterial({ color: 0x3a8ad8, flatShading: true, roughness: 0.6 })); s.position.y = 1.9; s.userData.spinY = 0.5; s.castShadow = true; g.add(s); },
};
function turbine(g, x, z, lvl) { const t = G(); t.position.set(x, 2.4, z); box(t, 2.6, 2.6, 1.2, 0, 0, 0, 0x5a5f66); const f = G(); for (let i = 0; i < 4; i++) { const b = G(); b.rotation.z = i * Math.PI / 2; box(b, 0.4, 1.1, 0.1, 0, 0.6, 0, 0xc0c4c8); f.add(b); } f.position.z = 0.65; f.userData.spinZ = 6 + lvl * 2; t.add(f); box(t, 0.6, 0.6, 0.6, 0, 0, 0.7, 0x6ad8ff, glow(0x3ac0ff, 3)); g.add(t); }
export function roomScene(room, lvl, decor, extra = {}) {
  const scene = new THREE.Scene(); scene.background = new THREE.Color(0x070b13);
  scene.add(new THREE.HemisphereLight(0xffeedd, 0x332a22, 0.9));
  const dl = new THREE.DirectionalLight(0xbfe0ff, 1.6); dl.position.set(-4, 10, -12); dl.castShadow = true; dl.shadow.mapSize.set(1024, 1024); Object.assign(dl.shadow.camera, { left: -10, right: 10, top: 10, bottom: -10 }); scene.add(dl);
  const pl = new THREE.PointLight(0xd8ecff, 40, 30, 1.6); pl.position.set(0, 6.2, 1); scene.add(pl);
  const g = G(); scene.add(g);
  const wall = room === 'engine' ? 0x4a5260 : room === 'vault' ? 0x7a808a : 0x8a93a2;
  box(g, 16, 0.4, 14, 0, -0.2, 0, 0x3a4250, { tex: 'metal' }); [-5, 5].forEach(x => box(g, 0.12, 0.05, 13.6, x, 0.02, 0, 0x4ad8ff, glow(0x4ad8ff, 2))); box(g, 16, 8, 0.4, 0, 4, -7, wall); box(g, 0.4, 8, 14, -8, 4, 0, wall); box(g, 0.4, 8, 14, 8, 4, 0, wall);
  for (let x = -6; x <= 6; x += 4) box(g, 0.5, 8, 0.6, x, 4, -6.8, 0x5a5f66);
  [[-4, 4.5], [4, 4.5]].forEach(([x, y]) => { box(g, 2.6, 2, 0.1, x, y, -6.75, 0x9fd8ff, { emissive: 0x6ab8ff, emissiveIntensity: 1.2, noTex: true }); box(g, 2.8, 0.2, 0.3, x, y - 1.05, -6.7, 0x4a4f56); });
  box(g, 16, 0.4, 0.6, 0, 7.8, -6.7, 0x4a4f56); box(g, 15.6, 0.08, 0.1, 0, 7.55, -6.35, 0x4ad8ff, glow(0x4ad8ff, 2)); [-7.75, 7.75].forEach(x => box(g, 0.1, 0.08, 13.4, x, 7.55, 0, 0x4ad8ff, glow(0x4ad8ff, 2)));
  // machinery: grows with the room's upgrade level
  const L = Math.max(0, lvl);
  if (room === 'bridge') { box(g, 4, 1.2, 1.4, 0, 0.6, -4.2, 0x4a4f56); box(g, 3.6, 0.1, 1, 0, 1.25, -4.1, 0x6affd0, glow(0x3affb0, 1.2)); const w = G(); w.position.set(0, 1.9, -3.3); for (let i = 0; i < 4; i++) { const sp = G(); sp.rotation.z = i * Math.PI / 4; box(sp, 0.1, 1.4, 0.1, 0, 0, 0, 0x8a5a3a); w.add(sp); } w.userData.spinZ = 0.3; g.add(w); for (let i = 0; i <= L; i++) box(g, 1.6, 1, 0.1, -3 + i * 2, 3, -6.75, 0x6ad8ff, glow(0x3a9aff, 1.5)); }
  if (room === 'hangarbay') { box(g, 6, 0.1, 5, 0, 0.02, 0, 0x3a3f46); box(g, 5.6, 0.12, 0.2, 0, 0.05, -2.3, 0xffd24a); box(g, 5.6, 0.12, 0.2, 0, 0.05, 2.3, 0xffd24a); for (let i = 0; i < L + 1; i++) box(g, 0.3, 0.3, 0.3, -7.5, 1 + i * 1.5, -6, 0xffb020, glow(0xffa000, 2)); }
  if (room === 'workshop') { box(g, 4, 1.1, 1.6, -5, 0.55, -5, 0x6a4a2a); box(g, 3.6, 2, 0.2, -5, 2.5, -6.7, 0x5a3a24); for (let i = 0; i < 5; i++) box(g, 0.15, 0.7, 0.1, -6.4 + i * 0.7, 2.6, -6.55, 0x9aa0a8); box(g, 0.4, 0.4, 13, 5, 7.3, 0, 0xe0a020); box(g, 0.1, 3, 0.1, 5, 5.6, 1, 0x333333); if (L >= 2) { box(g, 2, 1.4, 1.2, 5, 0.7, -4.5, 0x4a5a6a); box(g, 0.3, 0.3, 0.3, 5, 1.6, -4.5, 0xff8a2a, glow(0xff6a00, 3)); } }
  if (room === 'engine') { for (let i = 0; i <= L; i++) turbine(g, -5 + i * 3.4, -5.6, L); const core = box(g, 1.6, 3, 1.6, 0, 1.5, 0, 0x8ff0ff, { ...glow(0x3ad0ff, 2.5), transparent: true, opacity: 0.85 }); core.userData.pulse = true; }
  if (room === 'quarters') { for (let i = 0; i <= L; i++) { const b = G(); DECOR_B.bunk(b); b.position.set(-6.6, 0, -4.5 + i * 3.3); g.add(b); } for (let i = 0; i < 3; i++) box(g, 0.9, 2.6, 0.8, 7.4, 1.3, -5 + i * 1, 0x5a7a9a); }
  if (room === 'vault') { box(g, 4.4, 5, 0.6, 0, 2.5, -6.6, 0x5a5f66); box(g, 2, 2, 0.2, 0, 2.6, -6.25, 0xffd24a, glow(0xffb000, 1.2)); for (let i = 0; i < L + 1; i++) for (let j = 0; j < 3 + i; j++) box(g, 0.8, 0.4, 0.5, -4 + i * 2.6 + (j % 2) * 0.4, 0.2 + Math.floor(j / 2) * 0.4, -3.5 + (j % 3) * 0.3, 0xffd24a, glow(0xffa000, 0.6)); }
  if (room === 'armoury') { for (let i = 0; i < 3; i++) { box(g, 0.3, 3, 1.2, -7.4, 1.5, -4 + i * 2.2, 0x4a4f56); for (let j = 0; j < 4; j++) box(g, 0.4, 0.25, 0.25, -7, 0.6 + j * 0.7, -4 + i * 2.2, 0xd8b04a); } if (L) { const sh = new THREE.Mesh(new THREE.IcosahedronGeometry(0.9 + 0.35 * L, 1), new THREE.MeshStandardMaterial({ color: 0x6ad8ff, emissive: 0x2a8aff, emissiveIntensity: 1.4, transparent: true, opacity: 0.6, flatShading: true })); sh.position.set(0, 2.2, -3); sh.userData.spinY = 0.4; g.add(sh); box(g, 1.6, 0.8, 1.6, 0, 0.4, -3, 0x4a4f56); } }
  // decor slots
  const SLOTP = [[-4.5, 3.6], [4.5, 3.6], [-3.2, -1.2]];
  (decor || []).forEach((k, i) => { if (!k || !DECOR_B[k]) return; const d = G(); DECOR_B[k](d); d.position.set(SLOTP[i][0], 0, SLOTP[i][1]); g.add(d); });
  if (extra.center) { const pad = G(); box(pad, 4.2, 0.3, 4.2, 0, 0.15, 0, 0x3a3f46); box(pad, 3.8, 0.32, 0.15, 0, 0.17, 0, 0xffd24a); pad.position.set(0, 0, 0.5); g.add(pad); extra.center.position.set(0, 2.2, 0.5); g.add(extra.center); pad.userData.turn = extra.center; }
  scene.userData.update = (t, dt) => { if (extra.center) { extra.center.rotation.y += dt * 0.5; extra.center.userData.update && extra.center.userData.update(t, dt); } };
  return scene;
}
// ---------- the main flying base ----------
export function flyingBase(S, CT) {
  const g = G(), u = S.upg, upd = [];
  // custom-built mothership hull (bow points to -x, thrusters at +x)
  const ms = S.mship || { hull: 'cruiser', paint: 0x4a5058, trim: 0x6ad8ff }, pc = ms.paint, tc = ms.trim;
  const W = ms.hull === 'carrier' ? 20 : ms.hull === 'fortress' ? 19 : 17, depth = ms.hull === 'fortress' ? 5 : ms.hull === 'carrier' ? 3 : 4;
  const dark = new THREE.Color(pc).multiplyScalar(0.7).getHex(), lite = new THREE.Color(pc).lerp(new THREE.Color(0xffffff), 0.2).getHex(), win = 0xe8f0a0;
  // dreadnought hull: layered armour slabs tapering downward
  for (let i = 0; i < depth; i++) box(g, 30 - i * 1.8, 1.1, W - i * 2.2, 1 + i * 0.4, -0.55 - i * 1.1, 0, i % 2 ? dark : pc, { tex: 'metal' });
  [-1, 1].forEach(sg => { box(g, 28, 1.6, 0.6, 0.5, -0.9, sg * (W / 2 + 0.2), lite, { tex: 'metal' }); for (let x = -12; x <= 12; x += 3) box(g, 2.2, 0.9, 0.2, x, -1.6, sg * (W / 2 + 0.55), dark, { tex: 'metal' }); });
  // twin forward prongs at the bow (-x)
  const pz = W / 2 - 2.6;
  [-1, 1].forEach(sg => { const z = sg * pz; box(g, 16, 2.6, 4.2, -21, -1.2, z, pc, { tex: 'metal' }); box(g, 14, 1, 3.4, -21.5, 0.5, z, lite, { tex: 'metal' }); box(g, 3, 1.8, 3.2, -29.5, -1.4, z, dark, { tex: 'metal' });
    for (let x = -27; x <= -15; x += 2.4) box(g, 0.9, 0.35, 0.3, x, -0.6, z + sg * 2.15, win, glow(0xe0e890, 1.6));
    for (let x = -27; x <= -16; x += 3.5) box(g, 1.2, 0.5, 1.2, x, 1.25, z + (x % 2 ? 0.8 : -0.8), dark, { tex: 'metal' });
    box(g, 0.5, 0.5, 0.5, -31.1, -1.4, z, tc, glow(tc, 2.5)); });
  box(g, 6, 1.6, Math.max(1, 2 * pz - 4.2), -14.5, -1.2, 0, dark, { tex: 'metal' });
  // greebles along the upper hull edges
  for (let i = 0; i < 26; i++) { const x = -13 + (i * 7.3) % 27, z = (i % 2 ? 1 : -1) * (W / 2 - 0.4); box(g, 0.6 + (i % 3) * 0.4, 0.4 + (i % 2) * 0.3, 0.6, x, -0.1, z * 1.03, i % 4 ? dark : lite, { tex: 'metal' }); }
  // lit window rows + trim light
  for (let x = -12; x <= 12; x += 1.6) [-1, 1].forEach(sg => box(g, 0.7, 0.3, 0.1, x, -0.4, sg * (W / 2 + 0.52), win, glow(0xe0e890, 1.4)));
  [-1, 1].forEach(sg => box(g, 28, 0.15, 0.1, 0.5, 0.15, sg * (W / 2 + 0.52), tc, glow(tc, 0.8)));
  // stern engines
  (ms.hull === 'carrier' ? [-W / 3, 0, W / 3] : [-W / 4, W / 4]).forEach(z => { box(g, 3.6, 3.6, 4, 15.4, -1.4, z, dark, { tex: 'metal' }); box(g, 0.6, 4, 4.4, 13.6, -1.4, z, lite, { tex: 'metal' });
    const ng = G(); ng.position.set(18.6, -1.4, z); ng.rotation.z = Math.PI; nozzle(ng, 1.45, 0, 0, 0, 'x'); g.add(ng); [-1, 1].forEach(sg => { const sm = G(); sm.position.set(17.6, -1.4 + sg * 2.2, z); sm.rotation.z = Math.PI; nozzle(sm, 0.45, 0, 0, 0, 'x'); g.add(sm); }); });
  // sensor masts + comm arrays on the bow prongs
  [-1, 1].forEach(sg => { const z = sg * (W / 2 - 2.6); cyl(g, 0.08, 0.12, 3.2, -24, 2.2, z, 0x9aa0a8, { tex: 'metal' }); cyl(g, 0.5, 0.5, 0.12, -24, 3.6, z, 0xd8dce2, { tex: 'metal' }, 'z'); box(g, 0.25, 0.25, 0.25, -24, 3.95, z, 0xff3a3a, glow(0xff2a1a, 3)); });
  if (ms.hull === 'fortress') [[-8, -8], [8, -8], [-8, 8], [8, 8]].forEach(([x, z]) => { box(g, 2.4, 4, 2.4, x, 2.5, z * 1.08, pc, { tex: 'metal' }); box(g, 2.8, 0.6, 2.8, x, 4.7, z * 1.08, tc); });
  if (ms.hull === 'carrier') { box(g, 30, 0.3, 4, -1, 1.05, 0, 0x2a2f36, { tex: 'metal' }); for (let x = -14; x <= 12; x += 3) box(g, 1.4, 0.32, 0.25, x, 1.07, 0, 0xffffff); }
  box(g, 26, 1, 17, 0, 0.5, 0, dark, { tex: 'metal' }); box(g, 26, 1.02, 4, 0, 0.5, 2.5, 0x2a303a, { tex: 'metal' }); [0.6, 4.4].forEach(z => box(g, 25, 0.06, 0.12, 0, 1.03, z, tc, glow(tc, 2)));
  // command tower
  box(g, 4, 6, 4, -9, 4, -4.5, lite, { tex: 'metal' }); box(g, 5, 2.4, 5, -9, 2.2, -4.5, pc, { tex: 'metal' }); for (let y = 3.6; y <= 6.2; y += 1.3) [-1, 1].forEach(sg => box(g, 3, 0.3, 0.1, -9, y, -4.5 + sg * 2.03, win, glow(0xe0e890, 1.5))); box(g, 0.15, 4, 0.15, -10.4, 10.5, -5.6, 0x9aa0a8); box(g, 0.12, 2.6, 0.12, -7.8, 10, -3.4, 0x9aa0a8); box(g, 4.05, 0.15, 4.05, -9, 2.2, -4.5, tc, glow(tc, 1.5)); box(g, 4.4, 1.4, 4.4, -9, 7.6, -4.5, 0x9fe8ff, { transparent: true, opacity: 0.8, emissive: 0x3a9ac0, emissiveIntensity: 0.6 }); box(g, 4.8, 0.5, 4.8, -9, 8.55, -4.5, 0x4a4f56);
  const beacon = box(g, 0.6, 0.6, 0.6, -9, 9.5, -4.5, 0x7dffb0, glow(0x3aff8a, 3)); upd.push(t => beacon.material.emissiveIntensity = 2 + Math.sin(t * 4) * 1.5);
  // hangar bays
  for (let i = 0; i < 1 + u.hangar; i++) { const x = -4.6 + i * 4.4; box(g, 4, 4, 5, x, 3, -5.8, 0x6a7280); box(g, 3.2, 3, 0.2, x, 2.5, -3.25, 0x2a2f36); box(g, 3.2, 0.2, 0.22, x, 3.9, -3.25, 0xffc94a, glow(0xffb020, 1.4)); }
  // engines & lift
  const engPos = [[-13.8, -5], [-13.8, 5], [13.8, -5], [13.8, 5], [0, -9.5], [0, 9.5]].slice(0, 2 * u.engines);
  engPos.forEach(([x, z]) => { const e = G(); e.position.set(x + Math.sign(x) * 1.2, 1.5, z); box(e, 2, 2, 3, 0, 0, 0, 0x5a5f66); box(e, 1.4, 1.4, 0.3, 0, 0, -1.6, 0x6ad8ff, glow(0x3ac0ff, 3)); const p = G(); p.position.z = 1.7; box(p, 3.6, 0.3, 0.15, 0, 0, 0, 0x2a2a2a); box(p, 0.3, 3.6, 0.15, 0, 0, 0, 0x2a2a2a); e.add(p); upd.push((t, dt) => p.rotation.z += dt * 18); g.add(e); });
  for (let i = 0; i < u.engines + 1; i++) { const c = box(g, 1.6, 2.4, 1.6, -6 + i * 4, -depth - 2.2, 0, 0x8ff0ff, { ...glow(0x3ad0ff, 1.8), transparent: true, opacity: 0.9 }); upd.push(t => { c.rotation.y = t * 0.8 + i; c.position.y = -depth - 2.2 + Math.sin(t * 1.5 + i) * 0.3; }); }
  // installed defences in deck slots
  // defence hardpoints sit on the hull flanks, off the walkable deck
  const DEFP = [[-10, -1], [-10, 1], [10, -1], [10, 1], [-3.5, -1], [-3.5, 1], [3.5, -1], [3.5, 1]].map(([x, sg]) => [x, sg * (W / 2 + 1.1)]);
  (S.defs || []).forEach((k, i) => { if (!k || i >= Math.min(8, 2 + 2 * u.defences)) return; const [x, z] = DEFP[i], t0 = G(); t0.position.set(x, -0.2, z); box(t0, 1.6, 0.5, 1.2, 0, 0.1, -Math.sign(z) * 0.5, 0x3a4250, { tex: 'metal' }); box(t0, 1.5, 0.6, 1.5, 0, 0.3, 0, 0x3a4250, { tex: 'metal' }); const hd = G(); hd.position.y = 1.1; t0.add(hd);
    if (k === 'flak') { box(hd, 1, 0.8, 1, 0, 0, 0, 0x6a7078); [-0.25, 0.25].forEach(o => box(hd, 0.18, 0.18, 1.5, o, 0.1, 0.9, 0x1a1a1a)); }
    else if (k === 'laser') { box(hd, 0.9, 0.7, 1.2, 0, 0, 0, 0xd8dce2); box(hd, 0.2, 0.2, 1.6, 0, 0.1, 1, 0x6ad8ff, glow(0x3ac0ff, 3)); }
    else if (k === 'missile') { box(hd, 1.3, 0.9, 1, 0, 0, 0, 0x5a6270); for (let m = 0; m < 4; m++) box(hd, 0.25, 0.25, 0.3, -0.35 + (m % 2) * 0.7, 0.15 - Math.floor(m / 2) * 0.35, 0.55, 0xff5a3a, glow(0xff3a1a, 1.5)); }
    else if (k === 'pdrone') { const dr = G(); box(dr, 0.5, 0.25, 0.5, 0, 0, 0, 0x6ad8ff, glow(0x3ac0ff, 2)); hd.add(dr); upd.push(t => dr.position.set(Math.cos(t * 2 + i) * 1.2, 1 + Math.sin(t * 3 + i) * 0.3, Math.sin(t * 2 + i) * 1.2)); }
    else if (k === 'shieldgen') { const sh = new THREE.Mesh(new THREE.IcosahedronGeometry(0.6, 1), new THREE.MeshStandardMaterial({ color: 0x6ad8ff, emissive: 0x2a8aff, emissiveIntensity: 1.6, transparent: true, opacity: 0.75, flatShading: true })); sh.position.y = 0.4; hd.add(sh); }
    if (k !== 'pdrone' && k !== 'shieldgen') upd.push(t => hd.rotation.y = Math.sin(t * 0.7 + x) * 1.2); else upd.push((t, dt) => hd.rotation.y += dt);
    g.add(t0); });
  // workshop crane
  if (u.workshop) { box(g, 0.8, 5 + u.workshop, 0.8, 12.2, 3.5 + u.workshop / 2, -5.5, 0xe0a020); const arm = G(); arm.position.set(12.2, 6 + u.workshop, -5.5); box(arm, 0.6, 0.6, 6, 0, 0, 2.4, 0xe0a020); box(arm, 0.08, 2.5, 0.08, 0, -1.3, 5, 0x333333); g.add(arm); upd.push(t => arm.rotation.y = Math.sin(t * 0.3) * 0.6); }
  // vault
  if (u.vault) { const s = 1.6 + u.vault * 0.6; box(g, s, s, s, 11.2, 1 + s / 2, 6.2, 0x5a5f66); box(g, s * 0.6, s * 0.6, 0.1, 11.2, 1 + s / 2, 6.2 - s / 2 - 0.05, 0xffd24a, glow(0xffb000, 1.2)); }
  // nav dishes
  for (let i = 0; i < u.nav; i++) { const d = G(); d.position.set(-11 + i * 0, 9 + i * 1.2, -4.5); box(d, 0.2, 1.5, 0.2, 2 + i * 0.6, 0, 0, 0x888888); const dish = G(); dish.position.set(2 + i * 0.6, 0.8, 0); box(dish, 1.8, 0.15, 1.8, 0, 0, 0, 0xe8e8e8); box(dish, 0.2, 0.6, 0.2, 0, 0.35, 0, 0xff5a4a, glow(0xff3a2a, 2)); dish.rotation.x = 0.5; d.add(dish); upd.push((t, dt) => d.rotation.y += dt * (0.8 + i)); g.add(d); }
  // crew quarters cabins
  for (let i = 0; i < u.quarters; i++) { box(g, 3, 2.4, 2.8, -10.6 + i * 3.2, 2.2, 5.8, 0xdfe3e8, { tex: 'metal' }); box(g, 3.3, 0.4, 3.1, -10.6 + i * 3.2, 3.55, 5.8, 0x3a4250, { tex: 'metal' }); box(g, 1.6, 0.6, 0.1, -10.6 + i * 3.2, 2.4, 4.35, 0x9fe8ff, glow(0x4ad8ff, 1.6)); }
  // landing pads + parked fleet
  const pads = [[-0.2, 2.0], [4.2, 2.0], [8.6, 2.0], [2.0, 5.9], [6.4, 5.9]];
  S.fleet.forEach((c, i) => { const [x, z] = pads[i] || [0, 0]; box(g, 3.6, 0.1, 3.6, x, 1.05, z, 0x3a3f46); box(g, 3.2, 0.12, 0.12, x, 1.1, z, 0xffd24a); const m = craftMesh(c); m.position.set(x, 1.9, z); m.rotation.y = Math.PI; m.userData.craftId = c.id; if (c.hp <= 0) m.rotation.z = 0.25; g.add(m); upd.push(m.userData.update); });
  // walkable-deck collision boxes [x, z, halfW, halfD] (local to the ship)
  const solids = [[-9, -4.5, 2.3, 2.3], [12.2, -5.5, 0.7, 0.7]];
  for (let i = 0; i < u.quarters; i++) solids.push([-10.6 + i * 3.2, 5.8, 1.6, 1.5]);
  for (let i = 0; i < 1 + u.hangar; i++) solids.push([-4.6 + i * 4.4, -5.8, 2.1, 2.6]);
  if (u.vault) { const sv = (1.6 + u.vault * 0.6) / 2 + 0.2; solids.push([11.2, 6.2, sv, sv]); }
  S.fleet.forEach((c, i) => { const [x, z] = pads[i] || [0, 0]; solids.push([x, z, 1.5, 1.5]); });
  if (ms.hull === 'fortress') [[-8, -8], [8, -8], [-8, 8], [8, 8]].forEach(([x, z]) => solids.push([x, z * 1.08, 1.3, 1.3]));
  g.userData.solids = solids;
  g.userData.bob = true;
  g.userData.update = (t, dt) => { upd.forEach(f => f(t, dt)); if (g.userData.bob) { g.position.y = Math.sin(t * 0.6) * 0.5; g.rotation.z = Math.sin(t * 0.4) * 0.01; } };
  return g;
}

// ---------- crashed ship (salvage site) ----------
export function crashedShip(scale = 1) {
  const g = G(), hull = G(); g.add(hull); hull.rotation.set(0.12, 0.3, -0.22);
  for (let i = 0; i < 4; i++) box(hull, 16 - i * 2.6, 1, 7 - i * 1.3, i * 0.6, -i, 0, i % 2 ? 0x6a707a : 0x5a6068, { tex: 'metal' });
  for (let k = 1; k <= 3; k++) box(hull, 1.3, 1.6 - k * 0.2, Math.max(1.2, 7 - k * 2), -8 - k * 1.2, 0.2 - k * 0.4, 0, 0x6a707a, { tex: 'metal' });
  for (let r = 0; r < 5; r++) box(hull, 0.3, 3.2, 0.3, 3 + r * 1.3, 1.4, 2.6, 0x3a3f46); for (let r = 0; r < 5; r++) box(hull, 0.3, 3.2, 0.3, 3 + r * 1.3, 1.4, -2.6, 0x3a3f46);
  box(hull, 6, 0.3, 5.6, 5.6, 3, 0, 0x4a4f56, { tex: 'metal' });
  box(hull, 4, 3, 3, -3, 2, 0, 0x8a8f98, { tex: 'metal' }); box(hull, 3.4, 0.8, 3.2, -3, 3.4, 0, 0x2a2f36);
  const wing = box(hull, 7, 0.25, 2.2, 1, -0.4, 5.2, 0x7a8088, { tex: 'metal' }); wing.rotation.set(0.35, 0, 0.5);
  box(hull, 2, 2, 2.4, 8.4, -0.6, -1.6, 0x3a3f46); 
  [[2, 1.8, 1], [6, 2.6, -1.5], [-4, 3.6, 0.5]].forEach(([x, y, z]) => { const f = box(hull, 0.9, 0.9, 0.9, x, y, z, 0xff7a2a, glow(0xff5a00, 3)); f.userData.pulse = true; });
  const smoke = []; for (let i = 0; i < 14; i++) { const p = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ color: 0x3a3a3e, transparent: true, opacity: 0.55, roughness: 1 })); p.userData.ph = i / 14; g.add(p); smoke.push(p); }
  g.userData.update = (t) => smoke.forEach(p => { const ph = (t * 0.25 + p.userData.ph) % 1; p.position.set(2 + Math.sin(ph * 9) * 0.8, 3 + ph * 14, 1 + Math.cos(ph * 7) * 0.8); p.scale.setScalar(0.6 + ph * 3.2); p.material.opacity = 0.55 * (1 - ph); });
  g.scale.setScalar(scale); return g;
}

// ---------- sky market platforms (legal bazaar / hidden black market) ----------
export function marketIsland(black) {
  const g = G(), isl = island(15, black ? PALETTES.ash : PALETTES.glim, black ? 21 : 13, true); g.add(isl); const H = isl.userData.heightAt;
  const n = black ? 4 : 6, roofs = [0xd23a2a, 0x2a8ad8, 0xf2b84b];
  for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2, x = Math.cos(a) * 8, z = Math.sin(a) * 8, st = G(); st.position.set(x, H(x, z), z); st.rotation.y = -a;
    box(st, 3, 2, 2.4, 0, 1, 0, black ? 0x3a2a2a : 0xe8e0d0); box(st, 3.6, 0.3, 3, 0, 2.3, 0, black ? 0x5a1a1a : roofs[i % 3]);
    box(st, 0.5, 0.5, 0.5, 1.2, 2.8, 1.2, black ? 0xff3a2a : 0xffe0a0, glow(black ? 0xff2a1a : 0xffc040, 2.5)); g.add(st); }
  const h0 = H(0, 0); box(g, 2, 8, 2, 0, h0 + 4, 0, black ? 0x2a2a30 : 0xd8dce2, { tex: 'metal' });
  const b = box(g, 1.4, 1.4, 1.4, 0, h0 + 8.8, 0, black ? 0xff3a2a : 0x6ad8ff, glow(black ? 0xff2a1a : 0x3ac0ff, 3)); b.userData.pulse = true;
  return g;
}

// ---------- streamer base (raid target) ----------
export function streamerHouse(color, def) {
  // rival crew sky outpost: layered habitat, lit windows, accent trim, comms dish, floodlights, cargo and a landing pad
  const g = G(), wall = 0xc4c9d0, trimG = glow(color, 0.9), win = { ...glow(0x6ac8ff, 1.6), noTex: true };
  cyl(g, 5.6, 6.1, 0.6, 0, 0.3, 0, 0x6a6e74, { tex: 'stone' }, 'y', 10);
  box(g, 7, 3.6, 6, 0, 2.4, 0, wall, { tex: 'metal' }); box(g, 7.12, 0.22, 6.12, 0, 4.1, 0, color, trimG); box(g, 7.2, 0.35, 6.2, 0, 4.4, 0, 0x3a4048, { tex: 'metal' });
  for (let i = 0; i < 4; i++) { box(g, 1.1, 0.8, 0.08, -2.4 + i * 1.6 + (i > 1 ? 0.6 : 0), 2.9, 3.03, 0xbfe8ff, win); box(g, 1.1, 0.8, 0.08, -2.4 + i * 1.6, 2.9, -3.03, 0xbfe8ff, win); }
  [-1, 1].forEach(sg => { for (let i = 0; i < 3; i++) box(g, 0.08, 0.8, 1, sg * 3.53, 2.9, -1.8 + i * 1.8, 0xbfe8ff, win); });
  box(g, 1.6, 2.5, 0.16, -0.4, 1.85, 3.04, 0x2a2f36, { tex: 'metal' }); box(g, 1.9, 0.12, 0.2, -0.4, 3.15, 3.05, color, trimG);
  box(g, 4.4, 2.4, 3.8, -0.9, 5.8, -0.5, 0xb4bac2, { tex: 'metal' }); box(g, 4.52, 0.18, 3.92, -0.9, 7.0, -0.5, color, trimG); box(g, 4.6, 0.3, 4.0, -0.9, 7.25, -0.5, 0x3a4048, { tex: 'metal' });
  for (let i = 0; i < 3; i++) box(g, 0.9, 0.6, 0.08, -2.3 + i * 1.4, 6, 1.43, 0xbfe8ff, win);
  const screen = box(g, 2.2, 1.2, 0.08, 2.1, 6, 1.43, 0x8a2aff, glow(color, 2)); screen.userData.pulse = true;
  // comms dish
  const dish = G(); dish.position.set(2.2, 7.4, -1.6); cyl(dish, 0.12, 0.16, 1.6, 0, 0.8, 0, 0x9aa0a8, { tex: 'metal' }); const d = cyl(dish, 1.1, 0.25, 0.35, 0, 1.8, 0, 0xe0e4ea, { tex: 'metal' }, 'y', 24); d.rotation.x = 0.7; box(dish, 0.18, 0.18, 0.18, 0, 2.2, 0.35, 0xff3a2a, glow(0xff2a1a, 3)); dish.userData.spinY = 0.6; g.add(dish);
  // floodlights
  [[-4.6, 3.6], [4.6, 3.6]].forEach(([x, z]) => { cyl(g, 0.1, 0.14, 3.6, x, 2.1, z, 0x5a5f66, { tex: 'metal' }); box(g, 0.7, 0.4, 0.4, x, 4, z, 0x3a4048); box(g, 0.55, 0.3, 0.08, x, 4, z + 0.22, 0xfff4c0, glow(0xffe080, 3)); });
  // cargo containers + landing pad
  [[3.6, 0.5, 4.3, 0], [4.6, 0.5, 4.3, 0.2], [4.1, 1.5, 4.3, -0.1]].forEach(([x, y, z, r]) => { const c = box(g, 1, 1, 1.6, x, y + 0.6, z, 0x5a6270, { tex: 'metal' }); c.rotation.y = r; box(g, 1.02, 0.12, 1.62, x, y + 0.65, z, color, trimG).rotation.y = r; });
  cyl(g, 2.4, 2.4, 0.12, -4.4, 0.66, -4.2, 0x2a2f36, { tex: 'metal' }, 'y', 24); cyl(g, 1.9, 1.9, 0.13, -4.4, 0.67, -4.2, 0xffd24a, { ...glow(0xffb020, 0.8), noTex: true }, 'y', 24); cyl(g, 1.7, 1.7, 0.14, -4.4, 0.68, -4.2, 0x2a2f36, { tex: 'metal' }, 'y', 24);
  // defensive barrier segments (more with higher defence)
  for (let i = 0; i < def * 2; i++) { const a = i / Math.max(1, def * 2) * Math.PI * 2 + 0.4, b = box(g, 2.2, 1.2 + def * 0.15, 0.5, Math.cos(a) * 7.2, 0.9, Math.sin(a) * 7.2, 0x6a7078, { tex: 'metal' }); b.rotation.y = -a + Math.PI / 2; box(g, 2.22, 0.12, 0.52, Math.cos(a) * 7.2, 1.5 + def * 0.075, Math.sin(a) * 7.2, color, trimG).rotation.y = -a + Math.PI / 2; }
  return g;
}

// ---------- defence bots ----------
export function turretMesh() {
  const g = G(), head = G();
  cyl(g, 0.95, 1.2, 1.8, 0, 0.9, 0, 0x3a4048, { tex: 'metal' }, 'y', 16); cyl(g, 1.22, 1.22, 0.12, 0, 0.3, 0, 0xff3a2a, { ...glow(0xff2010, 1.2), noTex: true }, 'y', 24); cyl(g, 1.05, 1.05, 0.25, 0, 1.9, 0, 0x5a6270, { tex: 'metal' }, 'y', 24);
  head.position.y = 2.6; const dome = new THREE.Mesh(new THREE.SphereGeometry(0.95, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), mat(0x6a7280, { tex: 'metal' })); dome.castShadow = true; dome.position.y = -0.55; head.add(dome);
  box(head, 1.4, 0.4, 1.2, 0, -0.45, 0, 0x4a5260, { tex: 'metal' });
  [-0.28, 0.28].forEach(x => { cyl(head, 0.1, 0.12, 1.8, x, -0.1, 1.2, 0x1a1c20, { tex: 'metal' }, 'z', 12); cyl(head, 0.15, 0.15, 0.25, x, -0.1, 2.05, 0x2a2d32, { tex: 'metal' }, 'z', 12); });
  const eye = cyl(head, 0.2, 0.2, 0.08, 0, 0.12, 0.9, 0xff3a2a, { emissive: 0xff2010, emissiveIntensity: 2, noTex: true }, 'z', 16);
  g.add(head); return { g, head, eye };
}
export function droneMesh(color = 0xff3a5a) {
  const g = G(), body = G(); g.add(body); const rot = [];
  const core = new THREE.Mesh(new THREE.SphereGeometry(0.55, 24, 16), mat(0x3a4048, { tex: 'metal' })); core.scale.set(1, 0.7, 1.15); core.castShadow = true; body.add(core);
  box(body, 0.9, 0.12, 1.1, 0, 0.32, 0, 0x5a6270, { tex: 'metal' });
  cyl(body, 0.2, 0.2, 0.1, 0, 0.02, 0.62, color, { emissive: color, emissiveIntensity: 3, noTex: true }, 'z', 16);
  for (let i = 0; i < 4; i++) { const a = Math.PI / 4 + i * Math.PI / 2, ax = Math.cos(a) * 0.95, az = Math.sin(a) * 0.95;
    const arm = box(body, 1.1, 0.1, 0.16, ax / 2, 0.1, az / 2, 0x2a2f36, { tex: 'metal' }); arm.rotation.y = -a;
    cyl(body, 0.12, 0.12, 0.25, ax, 0.15, az, 0x2a2f36, { tex: 'metal' }); cyl(body, 0.42, 0.42, 0.02, ax, 0.3, az, 0x9aa0a8, { transparent: true, opacity: 0.25, noTex: true });
    const p = G(); p.position.set(ax, 0.3, az); box(p, 0.8, 0.03, 0.1, 0, 0, 0, 0x1a1a1a); box(p, 0.1, 0.03, 0.8, 0, 0, 0, 0x1a1a1a); body.add(p); rot.push(p);
    box(body, 0.08, 0.08, 0.08, ax * 1.2, 0.12, az * 1.2, i < 2 ? 0x3aff6a : 0xff3a3a, glow(i < 2 ? 0x3aff6a : 0xff3a3a, 3)); }
  cyl(body, 0.12, 0.12, 0.6, 0, -0.42, 0.25, 0x1a1c20, { tex: 'metal' }, 'z', 10);
  g.userData.update = (t, dt) => { rot.forEach(p => p.rotation.y += dt * 40); body.position.y = Math.sin(t * 3 + g.id) * 0.12; };
  g.scale.setScalar(1.3); return g;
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
  if (!root.userData.tagged) { const l = []; root.traverse(o => { if (o.userData.spinZ || o.userData.spinY || o.userData.pulse) l.push(o); }); root.userData.tagged = l; }
  root.userData.tagged.forEach(o => { if (o.userData.spinZ) o.rotation.z += dt * o.userData.spinZ; if (o.userData.spinY) o.rotation.y += dt * o.userData.spinY; if (o.userData.pulse && o.material) o.material.emissiveIntensity = 1.6 + Math.sin(t * 3) * 1.2; });
}
