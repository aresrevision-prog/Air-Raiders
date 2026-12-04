// Air Raiders — realistic crew characters (rigged human + idle/walk/run from the Frontlines model)
// styled as an arena jumpsuit (any colour) with tactical gear on top.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone as skClone } from 'three/examples/jsm/utils/SkeletonUtils.js';

let BASE = null; const CLIPS = {};
export const crewReady = () => !!BASE;
export function loadCrew() {
  const L = new GLTFLoader();
  return Promise.all([L.loadAsync('/models/crew.glb'), L.loadAsync('/models/anims.glb')]).then(([g, a]) => { BASE = g; retarget(g, a); });
}
function retarget(rpm, anim) {
  rpm.scene.updateMatrixWorld(true); const bones = {}; rpm.scene.traverse(o => { if (o.isBone) bones[o.name] = o; }); anim.scene.updateMatrixWorld(true);
  const sh = anim.scene.getObjectByName('mixamorigHips');
  const fix = bones.Hips.parent.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(sh.parent.getWorldQuaternion(new THREE.Quaternion()));
  for (const clip of anim.animations) {
    const c = clip.clone();
    c.tracks = c.tracks.filter(t => t.name.endsWith('.quaternion')).map(t => { t = t.clone(); t.name = t.name.replace('mixamorig', '');
      if (t.name === 'Hips.quaternion') { const v = t.values, q = new THREE.Quaternion(); for (let i = 0; i < v.length; i += 4) { q.fromArray(v, i); q.premultiply(fix); q.toArray(v, i); } }
      return t; }).filter(t => bones[t.name.split('.')[0]]);
    CLIPS[c.name] = c;
  }
}
function rbox(w, h, d, r = 0.02, seg = 3) {
  const g = new THREE.BoxGeometry(w, h, d, seg, seg, seg), p = g.attributes.position, hx = w / 2 - r, hy = h / 2 - r, hz = d / 2 - r, v = new THREE.Vector3(), c = new THREE.Vector3();
  const cl = (x, a) => Math.max(-a, Math.min(a, x));
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); c.set(cl(v.x, hx), cl(v.y, hy), cl(v.z, hz)); const n = v.clone().sub(c); if (n.lengthSq() > 1e-9) v.copy(c).addScaledVector(n.normalize(), r); p.setXYZ(i, v.x, v.y, v.z); }
  g.computeVertexNormals(); return g;
}
const M = o => new THREE.MeshStandardMaterial(o);
const GEAR = M({ color: 0x2a2f38, roughness: 0.6, metalness: 0.35 }), DARK = M({ color: 0x15181d, roughness: 0.8 }), BOOT = M({ color: 0x1c1f24, roughness: 0.7 }), GLOVE = M({ color: 0x23262b, roughness: 0.85 });
const GLOWM = M({ color: 0x9fe8ff, emissive: 0x3ad0ff, emissiveIntensity: 2.2 });
const SKINS = [0xf2dccb, 0xdcbda2, 0xbd9272, 0x93694a, 0x6f4c34, 0xe8c9b0];

// suit: jumpsuit colour. seed: picks skin tone / hair so each crew member looks different.
export function makeCrew(suit = 0xff6a2a, seed = 1) {
  const root = new THREE.Group(), m = skClone(BASE.scene); root.add(m);
  const bones = {}, sc = new THREE.Color(suit), skin = new THREE.Color(SKINS[Math.abs(seed) % SKINS.length]);
  const hairC = new THREE.Color([0x2a1d14, 0x14100d, 0x6b3a1e, 0x7a5a32, 0xc89a5a][Math.abs(seed * 7) % 5]);
  m.traverse(o => {
    if (o.isBone) bones[o.name] = o; if (!o.isMesh) return;
    o.castShadow = true; o.receiveShadow = true; o.frustumCulled = false; o.material = o.material.clone(); const n = o.name;
    if (/Outfit_Top|Outfit_Bottom/.test(n)) { o.material.map = null; o.material.color.copy(sc).multiplyScalar(/Bottom/.test(n) ? 0.85 : 1); o.material.roughness = 0.62; o.material.metalness = 0.05; }
    else if (/Footwear/.test(n)) { o.material.map = null; o.material.color.set(0x1c1f24); }
    else if (/Wolf3D_(Head|Body)$/.test(n)) { o.material.color.copy(skin); o.material.roughness = 0.58; }
    else if (/Beard/.test(n)) o.visible = false;
    else if (n === 'Mesh' || /Hair|Headwear/.test(n)) o.visible = false;
  });
  m.updateMatrixWorld(true);
  const W = new THREE.Vector3(), at = (geo, mat, x, y, z, bone, rx = 0, ry = 0, rz = 0) => { if (!bones[bone]) return null; const o = new THREE.Mesh(geo, mat); o.position.set(x, y, z); o.rotation.set(rx, ry, rz); o.castShadow = true; root.add(o); o.updateMatrixWorld(true); bones[bone].attach(o); return o; };
  const bp = n => bones[n] ? bones[n].getWorldPosition(new THREE.Vector3()) : W.set(0, 1, 0).clone();
  // tactical chest rig + back plate (Frontlines) over the jumpsuit (arena)
  const sp = bp('Spine2'), fz = sp.z + 0.17, bz = sp.z - 0.14;
  at(rbox(0.32, 0.34, 0.05, 0.02, 4), GEAR, sp.x, sp.y, fz, 'Spine2', 0.08); at(rbox(0.3, 0.32, 0.05, 0.02, 4), GEAR, sp.x, sp.y, bz, 'Spine2', -0.06);
  for (let i = 0; i < 3; i++) at(rbox(0.07, 0.09, 0.045, 0.012), DARK, sp.x + (i - 1) * 0.085, sp.y - 0.09, fz + 0.04, 'Spine2', 0.08);
  at(rbox(0.12, 0.015, 0.01, 0.004), GLOWM, sp.x, sp.y + 0.1, fz + 0.03, 'Spine2', 0.08);
  at(rbox(0.07, 0.07, 0.012, 0.01), M({ color: sc.clone().multiplyScalar(0.6), roughness: 0.7 }), sp.x - 0.09, sp.y + 0.09, fz + 0.03, 'Spine2', 0.08);
  for (const sd of [-1, 1]) at(rbox(0.06, 0.03, 0.24, 0.01), DARK, sp.x + sd * 0.1, sp.y + 0.16, sp.z + 0.01, 'Spine2', 0, 0, sd * 0.25);
  // compact jetpack
  const pk = at(rbox(0.24, 0.3, 0.1, 0.03, 4), GEAR, sp.x, sp.y - 0.02, bz - 0.06, 'Spine2');
  for (const sd of [-1, 1]) { at(new THREE.CylinderGeometry(0.035, 0.045, 0.2, 10), DARK, sp.x + sd * 0.08, sp.y - 0.15, bz - 0.08, 'Spine2'); at(new THREE.CylinderGeometry(0.03, 0.03, 0.02, 10), GLOWM, sp.x + sd * 0.08, sp.y - 0.26, bz - 0.08, 'Spine2'); }
  // belt, holster
  const hp = bp('Hips'), belt = new THREE.TorusGeometry(0.155, 0.018, 6, 22); belt.rotateX(Math.PI / 2); belt.scale(1, 1, 0.85);
  at(belt, DARK, hp.x, hp.y + 0.07, hp.z, 'Hips'); at(rbox(0.06, 0.035, 0.015, 0.005), GLOWM, hp.x, hp.y + 0.07, hp.z + 0.135, 'Hips'); at(rbox(0.07, 0.1, 0.05, 0.014), DARK, hp.x - 0.16, hp.y, hp.z, 'Hips');
  // shoulder pads, wrist comm, gloves, knee pads, boots
  for (const s of ['Left', 'Right']) {
    const a = bp(s + 'Arm'); at(rbox(0.11, 0.05, 0.12, 0.02), GEAR, a.x, a.y + 0.04, a.z, s + 'Arm');
    const f = bp(s + 'ForeArm'), h = bp(s + 'Hand'), w = f.clone().lerp(h, 0.8); at(new THREE.CylinderGeometry(0.04, 0.04, 0.06, 10), s === 'Left' ? GLOWM : DARK, w.x, w.y, w.z, s + 'ForeArm', 0, 0, Math.PI / 2);
    at(rbox(0.08, 0.09, 0.035, 0.014), GLOVE, h.x, h.y - 0.04, h.z, s + 'Hand');
    const k = bp(s + 'Leg'); at(rbox(0.085, 0.1, 0.035, 0.015), GEAR, k.x, k.y, k.z + 0.07, s + 'Leg');
    const ft = bp(s + 'Foot'); at(new THREE.CylinderGeometry(0.058, 0.054, 0.16, 14), BOOT, ft.x, ft.y + 0.03, ft.z, s + 'Foot');
  }
  // short arena-style hair (cap over the scalp)
  let hb = null; m.traverse(o => { if (o.isMesh && /Wolf3D_Head$/.test(o.name)) { o.geometry.computeBoundingBox(); hb = o.geometry.boundingBox.clone().applyMatrix4(o.matrixWorld); } });
  if (hb) { const c = hb.getCenter(new THREE.Vector3()), sz = hb.getSize(new THREE.Vector3()), cap = new THREE.SphereGeometry(1, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.55);
    cap.scale(sz.x * 0.54, sz.y * 0.5, sz.z * 0.58); at(cap, M({ color: hairC, roughness: 0.9 }), c.x, c.y + sz.y * 0.12, c.z - sz.z * 0.04, 'Head', -0.18); }
  // comms headset
  const hd = bp('Head'); at(rbox(0.03, 0.06, 0.05, 0.01), DARK, hd.x + 0.085, hd.y + 0.06, hd.z, 'Head'); at(rbox(0.06, 0.008, 0.008, 0.003), GLOWM, hd.x + 0.07, hd.y + 0.03, hd.z + 0.06, 'Head');
  const mixer = new THREE.AnimationMixer(m), acts = {}; for (const k of ['Idle', 'Walk', 'Run']) if (CLIPS[k]) acts[k] = mixer.clipAction(CLIPS[k]);
  let cur = 'Idle'; acts.Idle && acts.Idle.play();
  if (acts.Walk) acts.Walk.timeScale = 1.25; if (acts.Run) acts.Run.timeScale = 1.0;
  const play = n => { if (n === cur || !acts[n]) return; acts[n].reset().play(); acts[n].crossFadeFrom(acts[cur], 0.25, true); cur = n; };
  root.scale.setScalar(1.9); root.userData = { crew: true, mixer, play, anim: (t, dt = 1 / 60, run = false) => { play(t ? (run ? 'Run' : 'Walk') : 'Idle'); mixer.update(dt); } };
  return root;
}
