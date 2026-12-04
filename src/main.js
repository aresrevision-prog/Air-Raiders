import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import './style.css';
import * as R from './state.js';
import * as V from './scene.js';

const CT = R.CRAFT_TYPES, M = R.MARKS, KEY = 'blockwars-ai-save-v2';
const $ = s => document.querySelector(s);
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// ---------------- state ----------------
let S = (() => { try { const s = JSON.parse(localStorage.getItem(KEY)); if (s && s.v === 2) return R.migrate(s); } catch (e) { /* ignore */ } const n = R.newState(); R.log(n, 'Welcome aboard, Captain. Watch streams, find a target, then launch your fleet.', 'good'); return n; })();
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { /* storage unavailable */ } };
let tab = 'base', mode = 'base';
const plan = { target: null, crafts: [], approach: 'stealth' };
let mapSel = S.streamers[0].id;

// ---------------- DOM ----------------
$('#app').innerHTML = `
<header class="top">
  <div class="brand"><div class="mark">B</div><div><h1>BLOCKWARS AI</h1><small>SKY RAIDERS · SEASON 01</small></div></div>
  <div class="stats" id="stats"></div>
  <div class="tags"><span class="tag">Local save</span><span class="tag">AI streamers simulated</span><button id="snd" class="ghost"></button><button id="help" class="ghost">?</button><button id="reset" class="ghost">Reset</button></div>
</header>
<div id="view">
  <canvas id="c"></canvas>
  <div id="feed"></div>
  <div id="streamUI" class="hide"></div>
  <div id="raidUI" class="hide"></div>
  <div id="toast"></div>
  <div id="modal" class="hide"></div>
</div>
<aside id="panel"><button id="obj" data-a="tab"></button><nav id="tabs"></nav><div id="tab"></div></aside>`;

const canvas = $('#c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75));
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
renderer.outputColorSpace = THREE.SRGBColorSpace;
const ENV = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;
const withEnv = sc => { sc.environment = ENV; sc.environmentIntensity = 0.35; return sc; };

// tiny synth sound effects (WebAudio, no files)
let AC = null, soundOn = (() => { try { return localStorage.getItem('bw-sound') !== '0'; } catch (e) { return true; } })();
function sfx(kind) {
  if (!soundOn) return; try { AC = AC || new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return; }
  const P = { hit: [140, 60, 0.18, 'sawtooth', 0.2], coin: [880, 1320, 0.25, 'square', 0.08], winch: [300, 520, 0.2, 'triangle', 0.1], alarm: [660, 440, 0.6, 'square', 0.1], launch: [120, 480, 0.9, 'sawtooth', 0.12], click: [520, 600, 0.06, 'triangle', 0.06], fire: [900, 200, 0.12, 'square', 0.06], clue: [660, 990, 0.3, 'sine', 0.15] }[kind]; if (!P) return;
  const o = AC.createOscillator(), g = AC.createGain(), n = AC.currentTime; o.type = P[3]; o.frequency.setValueAtTime(P[0], n); o.frequency.exponentialRampToValueAtTime(P[1], n + P[2]);
  g.gain.setValueAtTime(P[4], n); g.gain.exponentialRampToValueAtTime(0.0001, n + P[2]); o.connect(g).connect(AC.destination); o.start(n); o.stop(n + P[2] + 0.02);
}
function toast(msg, bad) { const t = $('#toast'); t.textContent = msg; t.className = 'show' + (bad ? ' bad' : ''); clearTimeout(toast.h); toast.h = setTimeout(() => t.className = '', 2200); }

// ---------------- base scene ----------------
const base = { scene: withEnv(V.makeWorld({ seaY: -45, fogNear: 90, fogFar: 460, shadow: 24 })), cam: new THREE.PerspectiveCamera(48, 1, 0.5, 1200) };
base.cam.position.set(30, 17, 30);
const controls = new OrbitControls(base.cam, canvas);
Object.assign(controls, { enableDamping: true, autoRotate: true, autoRotateSpeed: 0.45, minDistance: 18, maxDistance: 70, maxPolarAngle: Math.PI * 0.62, enablePan: false });
controls.target.set(0, 2, 0);
[[-70, 8, -90, 'mist'], [85, -6, -60, 'glim'], [-40, -12, 110, 'frost'], [120, 15, 60, 'red']].forEach(([x, y, z, p], i) => { const isl = V.island(7 + i * 2, V.PALETTES[p], i + 3, true); isl.position.set(x, y, z); base.scene.add(isl); });
const icam = new THREE.PerspectiveCamera(50, 1, 0.1, 200); icam.position.set(0, 7, 15);
const icontrols = new OrbitControls(icam, canvas);
Object.assign(icontrols, { enableDamping: true, minDistance: 7, maxDistance: 20, maxPolarAngle: Math.PI * 0.47, minAzimuthAngle: -1.1, maxAzimuthAngle: 1.1, enablePan: false, enabled: false });
icontrols.target.set(0, 2, 0);
let inner = null, innerSig = '', room = 'bridge', buildId = null;
function rebuildInner(force) {
  let sig, make;
  if (mode === 'interior') { sig = JSON.stringify([room, S.upg[R.ROOMS[room].upg], S.decor[room], room === 'hangarbay' && S.fleet[0] && [S.fleet[0].parts, S.fleet[0].paint]]); make = () => V.roomScene(room, S.upg[R.ROOMS[room].upg], S.decor[room], room === 'hangarbay' && S.fleet[0] ? { center: V.craftMesh(S.fleet[0]) } : {}); }
  else if (mode === 'build') { const c = S.fleet.find(f => f.id === buildId); sig = JSON.stringify(['build', c.id, c.parts, c.partLv, c.paint]); make = () => { const m = V.craftMesh(c); m.scale.setScalar(1.6); return V.roomScene('workshop', S.upg.workshop, [], { center: m }); }; }
  else return;
  if (sig === innerSig && !force && inner) return; innerSig = sig;
  if (inner) inner.traverse(o => o.isInstancedMesh && o.dispose());
  inner = make(); inner.environment = ENV; inner.environmentIntensity = 0.3;
}
let baseGroup = null, baseSig = '';
function rebuildBase(force) {
  const sig = JSON.stringify([S.upg, S.mship, S.fleet.map(f => [f.parts, f.partLv, f.paint, f.hp > 0])]);
  if (sig === baseSig && !force) return; baseSig = sig;
  if (baseGroup) { base.scene.remove(baseGroup); baseGroup.traverse(o => o.isInstancedMesh && o.dispose()); }
  baseGroup = V.flyingBase(S, CT); base.scene.add(baseGroup); base.scene.userData.tagged = null;
}
rebuildBase(true);

// ---------------- streams ----------------
const streams = {}; // sid -> {region, scene, cam, clickables, sparks, avatar}
const ACTIVITIES = { pete: ['Building a fence', 'Feeding chickens', 'Speed-mining', 'Decorating'], bandit: ['Counting loot', 'Reorganising chests', 'Crafting gadgets'], grim: ['Patrolling walls', 'Testing traps', 'Reinforcing gates'] };
const hashN = s => [...s].reduce((a, c) => a + c.charCodeAt(0), 0) % 97;
function stream(s) {
  let st = streams[s.id];
  if (st && st.region === s.region) return st;
  const reg = R.region(s.region);
  const fog = { Easy: [45, 150], Medium: [26, 100], Hard: [14, 62] }[s.diff];
  const warm = reg.id === 'ash', cold = reg.id === 'frost';
  const scene = V.makeWorld({ fogNear: fog[0], fogFar: fog[1], shadow: 32, seaY: 0.3, top: warm ? 0x5a4a52 : cold ? 0x8ab8e8 : 0x3f86d8, bottom: warm ? 0xb09080 : cold ? 0xe8f0fa : 0xcbe6ff });
  withEnv(scene); const isl = V.island(24, V.PALETTES[reg.id], hashN(s.id + reg.id), true); scene.add(isl);
  const clickables = [], sparks = [];
  reg.marks.forEach((k, i) => {
    const a = i / 3 * Math.PI * 2 + 0.5, x = Math.cos(a) * 14, z = Math.sin(a) * 14;
    const L = V.landmark(k); L.position.set(x, isl.userData.heightAt(x, z), z); L.rotation.y = -a - Math.PI / 2; scene.add(L); clickables.push(L);
    const sp = V.box(scene, 0.5, 0.5, 0.5, x, L.position.y + 15, z, 0xfff6a0, { emissive: 0xffe040, emissiveIntensity: 3, noTex: true }); sparks.push(sp);
  });
  for (let i = 0; i < 4; i++) { const a = i / 4 * Math.PI * 2 + 1.3, x = Math.cos(a) * 9, z = Math.sin(a) * 9; const d = V.decoy(i); d.position.set(x, isl.userData.heightAt(x, z), z); scene.add(d); clickables.push(d); }
  const avatar = V.blockPerson(s.color); avatar.position.set(0, isl.userData.heightAt(0, 0), 2); scene.add(avatar);
  const hut = V.streamerHouse(s.color, 0); hut.scale.setScalar(0.6); hut.position.set(-1, isl.userData.heightAt(-1, -4), -4); scene.add(hut);
  const cam = new THREE.PerspectiveCamera(55, 1, 0.5, 1200);
  st = streams[s.id] = { region: s.region, scene, cam, clickables, sparks, avatar, isl, thumb: null };
  return st;
}
function placeStreamCam(st, s, t) {
  const hard = s.diff === 'Hard', r = hard ? 21 : s.diff === 'Medium' ? 28 : 34, a = t * (hard ? 0.16 : 0.11);
  st.cam.position.set(Math.cos(a) * r, hard ? 7 : 11, Math.sin(a) * r); st.cam.lookAt(0, 3.5, 0);
}
function thumb(s) {
  const st = stream(s); if (st.thumb) return st.thumb;
  const w = canvas.width, h = canvas.height; if (!w || !h) return '';
  st.cam.aspect = w / h; st.cam.updateProjectionMatrix(); placeStreamCam(st, s, 2 + hashN(s.id)); st.sparks.forEach(x => x.visible = false);
  renderer.render(st.scene, st.cam);
  const c2 = document.createElement('canvas'); c2.width = 320; c2.height = 180; const g = c2.getContext('2d');
  const sw = Math.min(w, h * 16 / 9), sh = sw * 9 / 16; g.drawImage(canvas, (w - sw) / 2, (h - sh) / 2, sw, sh, 0, 0, 320, 180);
  st.thumb = c2.toDataURL('image/jpeg', 0.78); return st.thumb;
}
let watching = null, chatTimer = 0;
const VIEWERS = ['blockfan22', 'xX_sky_Xx', 'moss_moth', 'pingu7', 'craftylad', 'nova_b', 'gg_owl', 'lumen99'];
function chatLine(s) {
  const reg = R.region(s.region), mk = reg.marks.map(k => M[k].toLowerCase()), r = Math.random();
  const vibe = { frost: "it's freezing up here", mist: 'so misty today', red: 'smells like hay out here', isles: 'love the sea breeze', ash: 'way too hot here', glim: 'everything glows at night here' }[reg.id];
  if (r < 0.45) {
    const lines = { pete: [`can't hear chat over the ${mk[1]} lol`, `going fishing by the ${mk[2]} later`, `rate the base — ${mk[0]} for scale`, 'chat be honest is my base cute', 'nobody raid me pls 🙏'],
      bandit: ['nobody will EVER find this place 😎', vibe, 'moving the good stuff around again, don\'t ask', 'clue hunters are coping'],
      grim: ['location questions = ban.', 'stream delay is ON.', '...', 'walls first. always.'] }[s.id];
    return { who: s.name, txt: lines[Math.floor(Math.random() * lines.length)], host: true };
  }
  const allM = Object.values(M), fake = allM[Math.floor(Math.random() * allM.length)].toLowerCase();
  const lines = ['where is this??', 'W base', `is that a ${fake}?? 👀`, 'raid incoming lol', 'first', 'the view tho', `I see a ${mk[Math.floor(Math.random() * 3)]} I think`];
  return { who: VIEWERS[Math.floor(Math.random() * VIEWERS.length)], txt: lines[Math.floor(Math.random() * lines.length)] };
}
function watch(sid) {
  const s = S.streamers.find(x => x.id === sid); watching = { s, st: stream(s), act: ACTIVITIES[s.id][Math.floor(Math.random() * 3)], chat: [] };
  const scout = S.crew.some(m => m.role === 'scout'); watching.st.sparks.forEach(x => x.visible = scout);
  for (let i = 0; i < 4; i++) watching.chat.push(chatLine(s));
  setMode('stream'); renderStreamUI();
}
function renderStreamUI() {
  if (!watching) return; const { s, act, chat } = watching;
  $('#streamUI').innerHTML = `
    <div class="live"><span class="rec">● LIVE</span><b>${esc(s.name)}</b><span>${esc(act)}</span><span class="sim">SIMULATED STREAM</span></div>
    <button class="leave" data-a="leave">✕ Leave stream</button>
    <div class="chat"><div class="chead">Stream chat <i>(simulated)</i></div>${chat.slice(-7).map(c => `<div class="${c.host ? 'host' : ''}"><b>${esc(c.who)}</b> ${esc(c.txt)}</div>`).join('')}</div>
    <div class="cluebar"><span>Click distinctive landmarks in the background to record clues${S.crew.some(m => m.role === 'scout') ? ' · your Scout marks points of interest ✦' : ''}</span>
    <div class="chips">${s.clues.length ? s.clues.map(c => `<span class="chip">✓ ${M[c]}</span>`).join('') : '<span class="chip dim">No clues yet</span>'}</div></div>`;
}

// ---------------- raid ----------------
let raid = null;
const keys = {}, joy = { x: 0, y: 0, id: null };
const FORM = [[0, 0, 0], [-4, 0.5, 3.5], [4, 0.5, 3.5], [-8, 1, 7], [8, 1, 7]];
const targetOf = id => id && id.startsWith('c:') ? R.contractTarget(S, id.slice(2)) : S.streamers.find(x => x.id === id);
function startRaid() {
  const s = targetOf(plan.target), reg = R.region(s.region), mods = R.raidMods(S, plan.crafts, plan.approach);
  const scene = withEnv(V.makeWorld({ shadow: 44, fogNear: 100, fogFar: 420 })), fx = V.particles(scene);
  const isl = V.island(30, V.PALETTES[reg.id], hashN(s.id + reg.id) + 11, true); scene.add(isl); const H = (x, z) => isl.userData.heightAt(x, z);
  (s.contract ? [] : reg.marks).forEach((k, i) => { const a = i / 3 * Math.PI * 2 + 0.9, x = Math.cos(a) * 23, z = Math.sin(a) * 23; const L = V.landmark(k); L.position.set(x, H(x, z), z); L.rotation.y = -a - Math.PI / 2; scene.add(L); });
  const h0 = H(0, 0), house = V.streamerHouse(s.color, s.def); house.position.y = h0; scene.add(house);
  const avatar = V.blockPerson(s.color); avatar.position.set(3, h0 + 0.6, 6); scene.add(avatar);
  const crates = []; for (let i = 0; i < s.crates; i++) { const a = i * 2.39 + 0.4, r = 7 + (i % 3) * 4.5, x = Math.cos(a) * r, z = Math.sin(a) * r; const g = new THREE.Group(); V.box(g, 1.3, 1.1, 1.1, 0, 0.55, 0, 0x9a6a2a); V.box(g, 1.35, 0.25, 1.15, 0, 0.75, 0, 0xffd24a, { emissive: 0xffb000, emissiveIntensity: 1.2 }); g.position.set(x, H(x, z), z); scene.add(g);
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.6, 22, 8, 1, true), new THREE.MeshBasicMaterial({ color: 0xffd24a, transparent: true, opacity: 0.22, depthWrite: false, blending: THREE.AdditiveBlending })); beam.position.set(x, g.position.y + 11, z); scene.add(beam);
    crates.push({ g, beam, taken: false }); }
  const turrets = []; const nT = Math.min(10, s.def * 2);
  for (let i = 0; i < nT; i++) {
    const a = i / nT * Math.PI * 2 + 0.2, r = 11 + (i % 2) * 7, x = Math.cos(a) * r, z = Math.sin(a) * r, g = new THREE.Group();
    V.box(g, 1.6, 2.4, 1.6, 0, 1.2, 0, 0x4a4f56); const head = new THREE.Group(); head.position.y = 2.9; V.box(head, 1.3, 1, 1.3, 0, 0, 0, 0x6a7078); V.box(head, 0.3, 0.3, 1.8, 0, 0, 1, 0x1a1a1a); const eye = V.box(head, 0.5, 0.3, 0.1, 0, 0.2, 0.66, 0xff3a2a, { emissive: 0xff2010, emissiveIntensity: 2, noTex: true }); g.add(head);
    g.position.set(x, H(x, z), z); scene.add(g);
    let ring = null; if (mods.showRange) { ring = new THREE.Mesh(new THREE.RingGeometry(17.6 * mods.detect, 18 * mods.detect, 48), new THREE.MeshBasicMaterial({ color: 0xff5040, transparent: true, opacity: 0.45, side: THREE.DoubleSide, depthWrite: false })); ring.rotation.x = -Math.PI / 2; ring.position.set(x, g.position.y + 0.3, z); scene.add(ring); }
    turrets.push({ g, head, eye, ring, hp: 3 - (plan.approach === 'assault' ? 1 : 0), cd: 1 + Math.random() * 2, alive: true, distracted: mods.distract && i % 2 === 0 });
  }
  const lights = [];
  for (let i = 0; i < Math.max(0, s.def - 1); i++) {
    const a = i * 2.1 + 1, tx = Math.cos(a) * 15, tz = Math.sin(a) * 15, ty = H(tx, tz), tw = new THREE.Group(); V.box(tw, 1.2, 9, 1.2, 0, 4.5, 0, 0x5a5f66); V.box(tw, 1.6, 1, 1.6, 0, 9.4, 0, 0xfff0a0, { emissive: 0xffe060, emissiveIntensity: 3, noTex: true }); tw.position.set(tx, ty, tz); scene.add(tw);
    const cone = new THREE.Mesh(new THREE.ConeGeometry(4.5, 1, 20, 1, true), new THREE.MeshBasicMaterial({ color: 0xfff2a0, transparent: true, opacity: 0.16, depthWrite: false, side: THREE.DoubleSide })); scene.add(cone);
    const spot = new THREE.Mesh(new THREE.CircleGeometry(4.5, 24), new THREE.MeshBasicMaterial({ color: 0xfff2a0, transparent: true, opacity: 0.3, depthWrite: false })); spot.rotation.x = -Math.PI / 2; scene.add(spot);
    lights.push({ lamp: new THREE.Vector3(tx, ty + 9.4, tz), a: Math.random() * 6, cone, spot, p: new THREE.Vector3() });
  }
  const drones = []; for (let i = 0; i < Math.max(0, s.def - 2); i++) { const m = V.craftMesh('infil', 0xff3a5a); m.scale.setScalar(0.8); scene.add(m); drones.push({ m, a: i * 2.2, hp: 2, alive: true, cd: 2, pos: new THREE.Vector3(14, 12, 0) }); }
  const home = V.flyingBase(S, CT); home.scale.setScalar(0.7); home.rotation.y = -Math.PI / 2; home.position.set(0, 30, 175); scene.add(home);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(5.5, 0.35, 10, 40), new THREE.MeshStandardMaterial({ color: 0x7dffb0, emissive: 0x3aff8a, emissiveIntensity: 2 })); ring.position.set(0, 13, 62); scene.add(ring);
  const fleet = plan.crafts.map((id, i) => { const c = S.fleet.find(f => f.id === id), m = V.craftMesh(c.type, CT[c.type].color); scene.add(m); return { c, m, hp: c.hp, max: R.craftMax(c), alive: true, off: new THREE.Vector3(...FORM[i]), pos: new THREE.Vector3(0, 30, 172).add(new THREE.Vector3(...FORM[i])) }; });
  const rope = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]), new THREE.LineBasicMaterial({ color: 0xffe08a })); rope.visible = false; scene.add(rope);
  const cam = new THREE.PerspectiveCamera(58, 1, 0.5, 1200); cam.position.set(14, 40, 200);
  raid = { s, mods, drones, scrap: 0, wander: new THREE.Vector3(3, 0, 6), scene, fx, H, house, avatar, crates, turrets, lights, home, ring, fleet, rope, cam, phase: 'travel', t: 0, time: mods.time, alarm: 0, alarmed: false, carried: 0, winch: 0, bolts: [], lead: new THREE.Vector3(0, 30, 172), vel: new THREE.Vector3(), visited: false, fireCd: 0 };
  setMode('raid'); renderRaidUI(); sfx('launch'); toast(`Fleet launched from the mothership → ${s.name}`);
}
const leadCraft = () => raid.fleet.find(f => f.alive);
function addHanging(f) { const n = raid.hanging = (raid.hanging || 0) + 1; const holder = raid.fleet.filter(x => x.alive).find(x => x.c.type === 'cargo') || f; V.box(holder.m, 0.8, 0.7, 0.7, (n % 2 ? -0.5 : 0.5), -1.2 - Math.floor((n - 1) / 2) * 0.8, 0, 0xffc040, { emissive: 0xffa000, emissiveIntensity: 0.8 }); }
const capacity = () => raid.fleet.filter(f => f.alive).reduce((a, f) => a + R.craftCargo(f.c), 0);
function bolt(from, to, color, mine, spd) {
  const m = V.box(raid.scene, 0.35, 0.35, 0.9, from.x, from.y, from.z, color, { emissive: color, emissiveIntensity: 3, noTex: true }); m.castShadow = false;
  const v = to.clone().sub(from).normalize().multiplyScalar(spd); m.lookAt(to); raid.bolts.push({ m, v, life: 2.5, mine });
}
function hitCraft(f, dmg) {
  raid.shake = 0.35; const fl = $('#flash'); if (fl) { fl.className = ''; void fl.offsetWidth; fl.className = 'on'; } sfx('hit');
  f.hp -= dmg * raid.mods.dmg * raid.mods.craftDmg(f.c.id); raid.fx.burst(f.m.position, 0xffa040, 8, 6, 0.25);
  if (f.hp <= 0 && f.alive) {
    f.alive = false; f.hp = 0; raid.fx.burst(f.m.position, 0xff5020, 26, 12, 0.45); toast(`${CT[f.c.type].name} downed!`, true);
    const cap = capacity(); if (raid.carried > cap) { toast(`Lost ${raid.carried - cap} crate(s) with the downed craft`, true); raid.carried = cap; }
    if (!raid.fleet.some(x => x.alive)) endRaid(false, 'Entire fleet downed');
  }
}
function updRaid(dt) {
  const r = raid; if (!r) return; r.t += dt; const t = T;
  r.scene.userData.update(t, dt); r.fx.update(dt); r.home.userData.update(t, dt); r.avatar.userData.anim(t * (r.alarmed ? 2 : 1));
  r.ring.rotation.y += dt; r.ring.material.emissiveIntensity = 1.5 + Math.sin(t * 4);
  r.crates.forEach((c, i) => { if (!c.taken) c.g.children[1].material.emissiveIntensity = 1 + Math.sin(t * 3 + i) * 0.6; });
  const lead = leadCraft();
  if (r.phase === 'travel') {
    const k = Math.min(1, r.t / 3.8), e = k * k * (3 - 2 * k);
    r.lead.set(0, 30 - 17 * e, 172 - 122 * e); r.vel.set(0, 0, -30);
    r.cam.position.lerp(new THREE.Vector3(Math.sin(k * 2) * 18, r.lead.y + 10, r.lead.z + 22), Math.min(1, dt * 3)); r.cam.lookAt(r.lead.x, r.lead.y - 3, r.lead.z - 30);
    if (k >= 1) { r.phase = 'raid'; r.t = 0; r.vel.set(0, 0, 0); toast('Take control! WASD move · SPACE/SHIFT up/down · E pick up · R dock'); }
  } else if (r.phase === 'raid' && lead) {
    r.time -= dt;
    let ix = (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0) + joy.x, iz = (keys.KeyS || keys.ArrowDown ? 1 : 0) - (keys.KeyW || keys.ArrowUp ? 1 : 0) + joy.y;
    const len = Math.hypot(ix, iz); if (len > 1) { ix /= len; iz /= len; }
    const winching = keys.KeyE || keys.winch, vy = (keys.Space || keys.up ? 1 : 0) - (keys.ShiftLeft || keys.ShiftRight || keys.down ? 1 : 0);
    const spd = 13 * r.mods.speed * (winching ? 0.45 : 1);
    r.vel.lerp(new THREE.Vector3(ix * spd, 0, iz * spd), Math.min(1, dt * 4));
    r.lead.addScaledVector(r.vel, dt);
    const d0 = Math.hypot(r.lead.x, r.lead.z); if (d0 > 80) r.lead.multiplyScalar(80 / d0);
    if (d0 < 32) r.visited = true;
    const gh = Math.max(0, r.H(r.lead.x, r.lead.z));
    r.lead.y = THREE.MathUtils.clamp(r.lead.y + vy * 9 * dt, gh + 2.2, 34);
    // winch loot
    let near = null, nd = 99; r.crates.forEach(c => { if (c.taken) return; const d = Math.hypot(c.g.position.x - r.lead.x, c.g.position.z - r.lead.z); if (d < nd) { nd = d; near = c; } });
    r.rope.visible = false; r.nearCrate = near && nd < 2.8 && r.lead.y < gh + 5 && r.carried < capacity();
    if (winching && near && nd < 2.8 && r.lead.y < gh + 5) {
      if (r.carried >= capacity()) { if (!r.fullWarn) { toast('Cargo full — fly to the green extraction ring', true); r.fullWarn = true; } }
      else {
        r.winch += dt * r.mods.winch / 1.8; r.wsnd = (r.wsnd || 0) - dt; if (r.wsnd <= 0) { r.wsnd = 0.35; sfx('winch'); } r.alarm += dt * 6 * r.mods.alarmGain;
        const p = r.rope.geometry.attributes.position; p.setXYZ(0, lead.m.position.x, lead.m.position.y - 0.5, lead.m.position.z); p.setXYZ(1, near.g.position.x, near.g.position.y + 1, near.g.position.z); p.needsUpdate = true; r.rope.visible = true;
        near.g.position.y += dt * 0.6 * r.mods.winch;
        if (r.winch >= 1) { near.taken = true; r.winch = 0; r.carried++; r.scene.remove(near.g); r.scene.remove(near.beam); addHanging(lead); r.fx.burst(lead.m.position, 0xffd24a, 16, 6, 0.3); toast(`Loot secured! ${r.carried}/${capacity()}`); sfx('coin'); }
      }
    } else r.winch = Math.max(0, r.winch - dt);
    // searchlights
    r.lights.forEach(L => {
      L.a += dt * 0.55; L.p.set(Math.cos(L.a) * 11, 0, Math.sin(L.a) * 11); L.p.x += L.lamp.x * 0.4; L.p.z += L.lamp.z * 0.4; L.p.y = Math.max(0, r.H(L.p.x, L.p.z)) + 0.05;
      const dir = L.lamp.clone().sub(L.p), ln = dir.length(); L.cone.scale.set(1, ln, 1); L.cone.position.copy(L.p).addScaledVector(dir, 0.5); L.cone.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
      L.spot.position.copy(L.p);
      if (Math.hypot(r.lead.x - L.p.x, r.lead.z - L.p.z) < 4.8 && r.lead.y < 17) { r.alarm += dt * 32 * r.mods.alarmGain; L.spot.material.color.set(0xff6040); } else L.spot.material.color.set(0xfff2a0);
    });
    // turrets
    const alive = r.fleet.filter(f => f.alive), assault = alive.find(f => f.c.type === 'assault');
    r.turrets.forEach(tu => {
      if (!tu.alive) return;
      if (tu.distracted && r.t < 20) { tu.head.rotation.y += dt * 2; return; }
      const rad = 18 * r.mods.detect * (r.alarmed ? 1.5 : 1), tp = tu.g.position.clone().setY(tu.g.position.y + 2.9);
      let tgt = null, best = rad; alive.forEach(f => { const d = f.m.position.distanceTo(tp); if (d < best) { best = d; tgt = f; } });
      if (!tgt) { tu.head.rotation.y += dt * 0.6; tu.eye.material.emissiveIntensity = 1; return; }
      if (assault && Math.random() < 0.5) tgt = assault;
      tu.head.lookAt(tgt.m.position); tu.eye.material.emissiveIntensity = 3; r.alarm += dt * 9 * r.mods.alarmGain;
      tu.cd -= dt; if (tu.cd <= 0) { tu.cd = 1.7 / (1 + 0.2 * r.s.def) * (r.alarmed ? 0.55 : 1) * (plan.approach === 'assault' ? 0.8 : 1); bolt(tp, tgt.m.position.clone().addScaledVector(r.vel, 0.35), 0xff4030, false, 30); }
    });
    // guard drones (simulated streamer security)
    r.drones.forEach(d => {
      if (!d.alive) { d.m.position.y = Math.max(-80, d.m.position.y - dt * 14); d.m.rotation.z += dt * 4; return; }
      const dl = d.pos.distanceTo(r.lead), chase = dl < (r.alarmed ? 26 : 15) * r.mods.detect;
      const goal = chase ? r.lead.clone().add(new THREE.Vector3(Math.sin(t + d.a) * 4, 1.5, Math.cos(t + d.a) * 4)) : new THREE.Vector3(Math.cos(t * 0.4 + d.a) * 15, 12, Math.sin(t * 0.4 + d.a) * 15);
      d.pos.lerp(goal, Math.min(1, dt * (chase ? 0.9 : 0.6))); d.m.position.copy(d.pos); d.m.lookAt(chase ? r.lead : goal); d.m.userData.update(t, dt);
      if (chase) { r.alarm += dt * 5 * r.mods.alarmGain; d.cd -= dt; if (d.cd <= 0 && dl < 18) { d.cd = r.alarmed ? 1.1 : 1.8; bolt(d.pos, lead.m.position.clone(), 0xff3a5a, false, 28); } }
    });
    // streamer avatar routine: wanders the yard, runs inside on alarm
    if (r.alarmed) r.wander.set(0, 0, 2.5); else if (Math.random() < dt * 0.4) r.wander.set((Math.random() - 0.5) * 16, 0, (Math.random() - 0.5) * 16);
    { const av = r.avatar, dx = r.wander.x - av.position.x, dz = r.wander.z - av.position.z, dd = Math.hypot(dx, dz); if (dd > 0.3) { const sp = (r.alarmed ? 6 : 2) * dt / dd; av.position.x += dx * sp; av.position.z += dz * sp; av.rotation.y = Math.atan2(dx, dz); } av.position.y = r.H(av.position.x, av.position.z) + 0.02; }
    // player fire
    r.fireCd -= dt;
    if (r.mods.canFire && (keys.KeyF || keys.fire) && r.fireCd <= 0) {
      let tg = null, bd = 28, tp = null; r.turrets.forEach(tu => { if (!tu.alive) return; const d = tu.g.position.distanceTo(lead.m.position); if (d < bd) { bd = d; tg = tu; tp = tu.g.position.clone().setY(tu.g.position.y + 2.9); } });
      r.drones.forEach(d => { if (!d.alive) return; const dd = d.pos.distanceTo(lead.m.position) - 6; if (dd < bd) { bd = dd; tg = d; tp = d.pos.clone(); } });
      if (tg) { bolt(lead.m.position, tp, 0x6ad8ff, true, 45); r.fireCd = 0.3; r.alarm += 2; sfx('fire'); tg.targeted = true; }
    }
    // support regen
    if (r.mods.regen) { const hurt = alive.filter(f => f.hp < f.max).sort((a, b) => a.hp / a.max - b.hp / b.max)[0]; if (hurt) hurt.hp = Math.min(hurt.max, hurt.hp + r.mods.regen * dt); }
    // alarm
    r.alarm = Math.max(0, Math.min(100, r.alarm - dt * 3));
    if (r.alarm >= 100 && !r.alarmed) {
      r.alarmed = true; sfx('alarm'); setTimeout(() => sfx('alarm'), 350); toast(`ALARM! ${r.s.name}'s base is on full alert`, true);
      if (r.s.id === 'bandit') { const c = r.crates.find(x => !x.taken); if (c) { c.taken = true; r.scene.remove(c.g); r.scene.remove(c.beam); toast('ByteBandit hid a loot crate!', true); } }
    }
    r.inRing = r.visited && r.lead.distanceTo(r.ring.position) < 8;
    if (r.inRing && (keys.KeyR || keys.dock)) endRaid(true, 'Docked with the mothership');
    else if (r.time <= 0) endRaid(false, 'Out of time — reinforcements forced a retreat', Math.floor(r.carried / 2));
  }
  // bolts
  for (let i = r.bolts.length - 1; i >= 0; i--) {
    const b = r.bolts[i]; b.life -= dt; b.m.position.addScaledVector(b.v, dt); let hit = false;
    if (b.mine) r.drones.forEach(d => { if (!hit && d.alive && b.m.position.distanceTo(d.pos) < 1.8) { hit = true; d.hp--; r.fx.burst(d.pos, 0x6ad8ff, 8); if (d.hp <= 0) { d.alive = false; r.fx.burst(d.pos, 0xff8a30, 24, 10, 0.4); toast('Guard drone down · +6 scrap'); r.scrap += 6; } } });
    if (b.mine) r.turrets.forEach(tu => { if (!hit && tu.alive && b.m.position.distanceTo(tu.g.position.clone().setY(tu.g.position.y + 2)) < 2) { hit = true; tu.hp--; r.fx.burst(b.m.position, 0x6ad8ff, 8); if (tu.hp <= 0) { tu.alive = false; r.fx.burst(tu.g.position.clone().setY(tu.g.position.y + 2), 0xff8a30, 30, 12, 0.5); tu.g.rotation.z = 1.2; tu.g.position.y -= 1; if (tu.ring) tu.ring.visible = false; toast('Turret destroyed · +4 scrap'); r.scrap += 4; } } });
    else if (r.phase === 'raid') r.fleet.forEach(f => { if (!hit && f.alive && b.m.position.distanceTo(f.m.position) < 1.5) { hit = true; hitCraft(f, 8 + 3 * r.s.def); } });
    if (hit || b.life <= 0) { r.scene.remove(b.m); r.bolts.splice(i, 1); }
  }
  // fleet formation
  const heading = Math.atan2(r.vel.x, r.vel.z) || Math.PI;
  let slot = 0;
  r.fleet.forEach(f => {
    if (!f.alive) { f.m.position.y = Math.max(-80, f.m.position.y - dt * 14); f.m.rotation.z += dt * 3; return; }
    const target = r.lead.clone().add(f.off.clone().set(FORM[slot][0], FORM[slot][1], FORM[slot][2])); slot++;
    f.pos.lerp(target, Math.min(1, dt * (slot === 1 ? 12 : 3))); f.m.position.copy(f.pos);
    if (r.vel.lengthSq() > 1) f.m.rotation.y += (((heading - f.m.rotation.y + Math.PI * 3) % (Math.PI * 2)) - Math.PI) * Math.min(1, dt * 5);
    f.m.rotation.z = THREE.MathUtils.lerp(f.m.rotation.z, -r.vel.x * 0.03, dt * 4);
    f.m.userData.update(t, dt);
    f.trail = (f.trail || 0) - dt; if (f.trail <= 0 && r.phase !== 'done') { f.trail = 0.06; const back = new THREE.Vector3(0, 0, -1.6).applyQuaternion(f.m.quaternion).add(f.m.position); r.fx.burst(back, f.c.paint || CT[f.c.type].color, 1, 0.6, 0.22, -1, 0.35); }
  });
  if (r.phase !== 'travel' && lead) { r.cam.position.lerp(new THREE.Vector3(r.lead.x, r.lead.y + 15, r.lead.z + 19), Math.min(1, dt * 3)); r.cam.lookAt(r.lead.x, r.lead.y - 3, r.lead.z - 7); }
  if (r.shake > 0) { r.shake -= dt; r.cam.position.x += (Math.random() - 0.5) * r.shake * 2; r.cam.position.y += (Math.random() - 0.5) * r.shake * 2; }
  drawRadar();
  if (r.phase !== 'done') renderRaidHUD();
}
function renderRaidUI() {
  const r = raid;
  $('#raidUI').innerHTML = `
    <div class="rtop"><b>RAID · ${esc(r.s.name)}</b><span id="rtime"></span><div class="alarm"><span>ALARM</span><div class="bar"><i id="ralarm"></i></div></div><button data-a="abort" class="ghost">Abort</button></div>
    <div class="rfleet" id="rfleet"></div><canvas id="radar" width="150" height="150"></canvas><div id="flash"></div>
    <div class="rbottom"><span id="rcargo"></span><span id="rprompt"></span><span class="hint">WASD move · <b>SPACE</b> up · <b>SHIFT</b> down · hold <b>E</b> low over a crate to pick up${r.mods.canFire ? ' · <b>F</b> fire' : ''} · <b>R</b> dock in the <b style="color:#7dffb0">green ring</b></span></div>
    <div class="touch"><div id="joy"><div id="knob"></div></div><div class="tbtns"><button id="bUp">UP</button><button id="bDn">DOWN</button><button id="bWinch">PICK UP</button><button id="bDock">DOCK</button>${r.mods.canFire ? '<button id="bFire">FIRE</button>' : ''}</div></div>`;
  bindTouch();
}
function bindTouch() {
  const hold = (id, k) => { const b = $(id); if (!b) return; b.onpointerdown = e => { e.preventDefault(); keys[k] = true; }; b.onpointerup = b.onpointerleave = b.onpointercancel = () => keys[k] = false; };
  hold('#bWinch', 'winch'); hold('#bFire', 'fire'); hold('#bUp', 'up'); hold('#bDn', 'down'); hold('#bDock', 'dock');
  const jz = $('#joy'), knob = $('#knob');
  jz.onpointerdown = e => { joy.id = e.pointerId; jz.setPointerCapture(e.pointerId); mv(e); };
  const mv = e => { if (joy.id !== e.pointerId) return; const b = jz.getBoundingClientRect(); let x = (e.clientX - b.left - b.width / 2) / 45, y = (e.clientY - b.top - b.height / 2) / 45; const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; } joy.x = x; joy.y = y; knob.style.transform = `translate(${x * 34}px,${y * 34}px)`; };
  jz.onpointermove = mv; jz.onpointerup = jz.onpointercancel = () => { joy.id = null; joy.x = joy.y = 0; knob.style.transform = ''; };
}
function drawRadar() {
  const cv = $('#radar'); if (!cv || !raid) return; const g = cv.getContext('2d'), r = raid, k = 150 / 170, P = (x, z) => [75 + x * k, 75 + z * k];
  g.clearRect(0, 0, 150, 150); g.fillStyle = '#04101ccc'; g.beginPath(); g.arc(75, 75, 74, 0, 7); g.fill();
  g.fillStyle = '#3a5a3a'; g.beginPath(); g.arc(75, 75, 30 * k, 0, 7); g.fill();
  r.crates.forEach(c => { if (c.taken) return; const [x, y] = P(c.g.position.x, c.g.position.z); g.fillStyle = '#ffd24a'; g.fillRect(x - 2.5, y - 2.5, 5, 5); });
  r.turrets.forEach(t => { if (!t.alive) return; const [x, y] = P(t.g.position.x, t.g.position.z); g.fillStyle = '#ff4a3a'; g.beginPath(); g.arc(x, y, 2.5, 0, 7); g.fill(); });
  r.lights.forEach(L => { const [x, y] = P(L.p.x, L.p.z); g.strokeStyle = '#fff2a088'; g.beginPath(); g.arc(x, y, 4.8 * k, 0, 7); g.stroke(); });
  r.drones.forEach(d => { if (!d.alive) return; const [x, y] = P(d.pos.x, d.pos.z); g.fillStyle = '#ff3a9a'; g.fillRect(x - 3, y - 1, 6, 2); g.fillRect(x - 1, y - 3, 2, 6); });
  const [rx, ry] = P(r.ring.position.x, r.ring.position.z); g.strokeStyle = '#7dffb0'; g.lineWidth = 2; g.beginPath(); g.arc(rx, ry, 5, 0, 7); g.stroke(); g.lineWidth = 1;
  const [lx, ly] = P(r.lead.x, r.lead.z); g.fillStyle = '#6ad8ff'; g.beginPath(); g.moveTo(lx, ly - 5); g.lineTo(lx - 4, ly + 4); g.lineTo(lx + 4, ly + 4); g.fill();
}
function renderRaidHUD() {
  const r = raid, tm = $('#rtime'); if (!tm) return;
  tm.textContent = r.phase === 'travel' ? 'EN ROUTE…' : `⏱ ${Math.max(0, Math.ceil(r.time))}s`;
  $('#ralarm').style.width = r.alarm + '%'; $('#ralarm').className = r.alarmed ? 'hot' : '';
  const rp = $('#rprompt'); if (rp) rp.innerHTML = r.inRing ? '<b class="prompt">Press R to DOCK</b>' : r.nearCrate ? '<b class="prompt">Hold E to pick up</b>' : '';
  $('#rcargo').textContent = `Loot ${r.carried}/${capacity()} · crates left ${r.crates.filter(c => !c.taken).length}`;
  $('#rfleet').innerHTML = r.fleet.map(f => `<div class="${f.alive ? '' : 'down'}"><span>${CT[f.c.type].name}</span><div class="bar"><i style="width:${f.hp / f.max * 100}%"></i></div></div>`).join('');
}
function endRaid(success, reason, salvage) {
  const r = raid; if (r.phase === 'done') return; r.phase = 'done';
  const res = { success, reason, approach: plan.approach, crates: success ? r.carried : (salvage || 0), crafts: r.fleet.map(f => ({ id: f.c.id, hp: f.hp })), scrap: r.scrap };
  const out = r.s.contract ? R.resolveContract(S, r.s.id, res) : R.resolveRaid(S, r.s.id, res); save();
  plan.crafts = plan.crafts.filter(id => S.fleet.find(f => f.id === id).hp > 0);
  showModal(`<h2 class="${success ? 'ok' : 'bad'}">${success ? 'RAID COMPLETE' : 'RAID FAILED'}</h2><p>${esc(reason)}</p><ul>${out.lines.map(l => `<li>${esc(l)}</li>`).join('')}</ul>
    <p class="dim">Fleet returned to the mothership. Repair damaged craft in the Hangar and spend loot on upgrades.</p><button class="primary" data-a="home">Return to mothership</button>`);
}
function showModal(html) { $('#modal').innerHTML = `<div class="card">${html}</div>`; $('#modal').className = ''; }

// ---------------- helm (fly the mothership, from the Skyfrontier prototype) ----------------
let helm = null;
function startHelm() { helm = { vel: new THREE.Vector3(), yaw: 0 }; setMode('helm'); toast('At the helm: W/S thrust · A/D turn · SPACE/SHIFT up/down · R dock'); $('#raidUI').className = ''; $('#raidUI').innerHTML = `<div class="rtop"><b>HELM · MOTHERSHIP</b><span id="hstat"></span><button data-a="dock" class="ghost">Dock</button></div><div class="touch"><div id="joy"><div id="knob"></div></div><div class="tbtns"><button id="bUp">UP</button><button id="bDn">DOWN</button><button id="bDock">DOCK</button></div></div>`; bindTouch(); }
function stopHelm() { helm = null; baseGroup.position.set(0, 0, 0); baseGroup.rotation.y = 0; base.cam.position.set(30, 17, 30); controls.target.set(0, 2, 0); setMode('base'); }
function updHelm(dt) {
  const ep = 1 + 0.08 * S.upg.engines, max = 14 * ep;
  let ix = (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0) + joy.x, iz = (keys.KeyS || keys.ArrowDown ? 1 : 0) - (keys.KeyW || keys.ArrowUp ? 1 : 0) + joy.y;
  const up = (keys.Space || keys.up ? 1 : 0) - (keys.ShiftLeft || keys.ShiftRight || keys.down ? 1 : 0);
  if (keys.KeyR || keys.dock) { keys.KeyR = keys.dock = false; stopHelm(); return; }
  helm.yaw -= ix * dt * 0.9; const fwd = new THREE.Vector3(-Math.cos(helm.yaw), 0, Math.sin(helm.yaw)); // bow direction
  helm.vel.lerp(fwd.clone().multiplyScalar(-iz * max).setY(up * 6), dt * 1.5);
  const g = baseGroup; g.position.addScaledVector(helm.vel, dt); g.position.y = THREE.MathUtils.clamp(g.position.y, -25, 40); g.rotation.y = helm.yaw; g.rotation.z = THREE.MathUtils.lerp(g.rotation.z, ix * 0.06, dt * 2);
  const behind = fwd.clone().multiplyScalar(-46).add(g.position).setY(g.position.y + 18);
  base.cam.position.lerp(behind, dt * 2.5); base.cam.lookAt(g.position.x, g.position.y + 2, g.position.z);
  const hs = $('#hstat'); if (hs) hs.textContent = `ENGINE ${ep.toFixed(2)}× · SPEED ${helm.vel.length().toFixed(0)} u/s · ALT ${String(Math.round(80 + g.position.y)).padStart(3, '0')}`;
}

// ---------------- modes ----------------
function setMode(m) {
  mode = m; controls.enabled = m === 'base'; icontrols.enabled = m === 'interior' || m === 'build'; if (icontrols.enabled) { rebuildInner(true); icam.position.set(0, 7, 15); icontrols.target.set(0, 2, 0); } if (m === 'raid') $('#modal').className = 'hide';
  $('#streamUI').className = m === 'stream' ? '' : 'hide'; $('#raidUI').className = m === 'raid' || m === 'helm' ? '' : 'hide';
  $('#panel').classList.toggle('dimmed', m === 'raid' || m === 'helm'); $('#feed').classList.toggle('hide', m !== 'base');
  if (m !== 'raid' && raid) { raid.scene.traverse(o => o.isInstancedMesh && o.dispose()); raid = null; }
  resize();
}
const cur = () => (mode === 'interior' || mode === 'build') && inner ? { scene: inner, cam: icam } : mode === 'stream' ? { scene: watching.st.scene, cam: watching.st.cam } : mode === 'raid' ? { scene: raid.scene, cam: raid.cam } : base;

// ---------------- UI panel ----------------
const TABS = [['base', 'Base'], ['inside', 'Inside'], ['hangar', 'Hangar'], ['streams', 'Streams'], ['map', 'Map'], ['crew', 'Crew'], ['raid', 'Raid']];
const pips = (l, m = 3) => `<span class="pips">${Array.from({ length: m }, (_, i) => `<i class="${i < l ? 'on' : ''}"></i>`).join('')}</span>`;
const hpBar = (v, m) => `<div class="bar sm"><i style="width:${Math.max(0, v / m * 100)}%;background:${v / m > 0.5 ? '#9ef06c' : v / m > 0.25 ? '#f2c24b' : '#ff6a4d'}"></i></div>`;
const craftOwner = id => S.crew.filter(m => m.craft === id).map(m => m.name).join(', ');

function objective() {
  const loc = S.streamers.filter(s => s.located), best = S.streamers.reduce((a, s) => s.clues.length > a.clues.length ? s : a);
  if (S.fleet.some(f => f.hp <= 0)) return ['Repair your downed craft in the Hangar', 'hangar'];
  if (!loc.length && best.clues.length < 2) return [`Watch a stream and click ${2 - best.clues.length} more landmark${best.clues.length ? '' : 's'}`, 'streams'];
  if (!loc.length) return [`Pin ${best.name}'s region on the Map`, 'map'];
  if (!S.raids) return ['Plan a raid and launch your fleet', 'raid'];
  if (S.coins >= 150) return ['Spend loot: upgrade the base, fleet or crew', 'base'];
  return ['Locate a bigger target and raid again', 'streams'];
}
function tabInside() {
  const r = R.ROOMS[room], l = S.upg[r.upg], dec = S.decor[room];
  return `<h2>Inside the Mothership</h2><p class="dim">Walk through your HQ. Drag to look around. Rooms gain machinery as you upgrade them; decorate them to raise crew morale (+2% loot per item, now ${R.morale(S)}).</p>
  <div class="chips">${Object.entries(R.ROOMS).map(([k, v]) => `<button class="chipbtn ${k === room ? 'sel' : ''}" data-a="room" data-x="${k}">${v.name}</button>`).join('')}</div>
  <div class="card"><div class="row"><b>${r.name}</b>${pips(l)}</div><small>Linked upgrade: ${R.UPGRADES[r.upg].name}. ${l ? 'Now: ' + R.UPGRADES[r.upg].desc(l) : 'Not built yet'}</small>
  ${l >= R.UPG_MAX ? '<small class="ok">MAX</small>' : `<button data-a="roomUp" ${S.coins < R.upgCost(S, r.upg) ? 'disabled' : ''}>Upgrade room · ${R.upgCost(S, r.upg)}🪙</button>`}</div>
  <h3>Decor slots</h3>${dec.map((k, i) => `<div class="card"><div class="row"><b>Slot ${i + 1}: ${k ? R.DECOR[k].name : 'empty'}</b>${k ? `<button class="ghost" data-a="decor" data-x="${i}:">Remove</button>` : ''}</div>
    <div class="chips">${Object.entries(R.DECOR).map(([dk, d]) => `<button class="chipbtn ${dk === k ? 'sel' : ''}" data-a="decor" data-x="${i}:${dk}" ${S.coins < d.cost && dk !== k ? 'disabled' : ''}>${d.name} · ${d.cost}🪙</button>`).join('')}</div></div>`).join('')}`;
}
function tabBuild() {
  const c = S.fleet.find(f => f.id === buildId); if (!c) { tab = 'hangar'; return tabHangar(); }
  const t = CT[c.type], ab = [...R.craftAbilities(c)].filter(a => a !== c.type).map(a => CT[a] ? CT[a].role : a);
  return `<h2>Shipyard · ${t.name}</h2><p class="dim">Build your own craft: swap parts, level them up with coins + scrap, and paint it. Drag to inspect.</p>
  <div class="card"><div class="kv"><span>Hull</span><b>${R.craftMax(c)}</b></div><div class="kv"><span>Speed</span><b>${R.craftSpeed(c).toFixed(2)}</b></div><div class="kv"><span>Cargo</span><b>${R.craftCargo(c)}</b></div>
  <div class="kv"><span>Role</span><b>${t.role}${ab.length ? ' + ' + ab.join(', ') : ''}</b></div></div>
  ${R.SLOTS.map(sl => { const cur = c.parts[sl], lv = c.partLv[sl], k = R.partUpCost(c, sl); return `<div class="card"><div class="row"><b>${sl[0].toUpperCase() + sl.slice(1)}: ${R.PARTS[sl][cur].name}</b>${cur !== 'none' ? pips(lv) : ''}</div>
    ${cur !== 'none' && lv < 3 ? `<button data-a="partUp" data-x="${sl}" ${S.coins < k.coins || S.scrap < k.scrap ? 'disabled' : ''}>Upgrade part Lv${lv + 1} · ${k.coins}🪙 + ${k.scrap}⚙</button>` : ''}
    <div class="chips">${Object.entries(R.PARTS[sl]).map(([pk, p]) => `<button class="chipbtn ${pk === cur ? 'sel' : ''}" data-a="part" data-x="${sl}:${pk}" ${S.coins < p.cost && pk !== cur ? 'disabled' : ''} title="${partTip(p)}">${p.name}${pk === cur ? '' : ` · ${p.cost}🪙`}</button>`).join('')}</div></div>`; }).join('')}
  <h3>Paint</h3><div class="chips">${R.PAINTS.map(p => `<button class="swatch ${p === c.paint ? 'sel' : ''}" data-a="paint" data-x="${p}" style="background:#${p.toString(16).padStart(6, '0')}"></button>`).join('')}</div>
  <button data-a="tab" data-x="hangar">← Back to hangar</button>`;
}
const partTip = p => [p.hp && `hull ${p.hp > 0 ? '+' : ''}${p.hp}`, p.speed && `speed ${p.speed > 0 ? '+' : ''}${p.speed}`, p.cargo && `cargo +${p.cargo}`, p.ability && `ability: ${CT[p.ability].role}`, p.alarm && 'quieter', p.detect && 'harder to detect'].filter(Boolean).join(', ') || 'no stat change';
function tabBase() {
  const tier = Object.values(S.upg).reduce((a, b) => a + b, 0);
  const ms = S.mship;
  return `<h2>Your Mothership</h2><p class="dim">Your crew's custom-built flying HQ. Every upgrade is built onto the ship you see.</p>
  <div class="card"><b>Ship design</b><div class="chips">${Object.entries(R.MSHIPS).map(([k, m]) => `<button class="chipbtn ${k === ms.hull ? 'sel' : ''}" data-a="ms" data-x="hull:${k}" title="${m.desc}">${m.name}${k === ms.hull ? '' : ` · ${m.cost}🪙`}</button>`).join('')}</div>
    <small>${R.MSHIPS[ms.hull].name}: ${R.MSHIPS[ms.hull].desc}</small>
    <small>Hull paint</small><div class="chips">${R.MS_PAINTS.map(p => `<button class="swatch ${p === ms.paint ? 'sel' : ''}" data-a="ms" data-x="paint:${p}" style="background:#${p.toString(16).padStart(6, '0')}"></button>`).join('')}</div>
    <small>Trim &amp; lights</small><div class="chips">${R.MS_TRIMS.map(p => `<button class="swatch ${p === ms.trim ? 'sel' : ''}" data-a="ms" data-x="trim:${p}" style="background:#${p.toString(16).padStart(6, '0')}"></button>`).join('')}</div></div>
  <div class="kv"><span>Day ${S.day}</span><button data-a="rest">Rest a day ⏭</button></div>
  <p class="dim">Resting recharges the shield, lets streamers restock loot and your engineers patch up the fleet (+${10 + 5 * S.upg.workshop} hull per craft).</p>
  <div class="kv"><span>Base tier</span><b>${tier} / 24</b></div>
  <div class="kv"><span>Hull</span><b>${S.baseHp} / ${R.baseMax(S)}</b></div>${hpBar(S.baseHp, R.baseMax(S))}
  ${S.baseHp < 40 ? '<p class="warn">Hull critical: one fewer launch slot until repaired.</p>' : ''}
  ${S.baseHp < R.baseMax(S) ? `<button data-a="repairBase">Repair hull · ${R.baseRepairCost(S)}🪙</button>` : ''}
  <div class="kv"><span>Shield</span><b>${S.shield} / ${R.shieldMax(S)}</b></div><div class="bar sm"><i style="width:${S.shield / R.shieldMax(S) * 100}%;background:#6ad8ff"></i></div>
  <div class="kv"><span>Scrap</span><b>${S.scrap} ⚙ (used for craft refits)</b></div>
  <div class="kv"><span>Fleet</span><b>${S.fleet.length} / ${R.maxOwned(S)} craft · launch ${R.launchSlots(S)}</b></div>
  <button class="primary" data-a="helm">🛞 Take the helm — fly the mothership</button>
  <h3>Sky contracts</h3>${R.CONTRACTS.map(c => { const done = S.contracts.find(x => x.id === c.id).done; return `<div class="card"><div class="row"><b>📜 ${esc(c.name)}</b>${done ? '<span class="ok">DONE</span>' : `<span class="role">Def ${c.def}</span>`}</div><small>${esc(c.desc)}</small>${done ? '' : `<button data-a="contract" data-x="${c.id}">Plan contract · ${c.coins}🪙 reward</button>`}</div>`; }).join('')}
  <h3>Upgrades</h3>
  <div class="grid">${Object.entries(R.UPGRADES).map(([k, u]) => { const l = S.upg[k], max = l >= R.UPG_MAX; return `<div class="card up">
    <div class="row"><b>${u.name}</b>${pips(l)}</div><small>${l ? 'Now: ' + u.desc(l) : 'Not built'}</small>
    ${max ? '<small class="ok">MAX</small>' : `<small class="next">Next: ${u.desc(l + 1)}</small><button data-a="upg" data-x="${k}" ${S.coins < R.upgCost(S, k) ? 'disabled' : ''}>Upgrade · ${R.upgCost(S, k)}🪙</button>`}</div>`; }).join('')}</div>`;
}
function tabHangar() {
  const owned = new Set(S.fleet.map(f => f.type));
  return `<h2>Fleet Hangar</h2><p class="dim">${S.fleet.length}/${R.maxOwned(S)} craft owned. Workshop Lv ${S.upg.workshop} allows craft up to Lv ${S.upg.workshop + 1}.</p>
  ${S.fleet.map(c => { const t = CT[c.type], mx = R.craftMax(c), rc = R.repairCost(S, c); return `<div class="card craft" style="--c:#${t.color.toString(16).padStart(6, '0')}">
    <div class="row"><b>${t.name}</b><span class="role">${t.role}</span>${pips(c.lvl)}</div>
    <small>${t.desc}</small>
    <div class="kv"><span>Hull ${Math.round(c.hp)}/${mx}${c.hp <= 0 ? ' · DOWNED' : ''}</span><span>Spd ${R.craftSpeed(c).toFixed(2)} · Cargo ${R.craftCargo(c)}</span></div>${hpBar(c.hp, mx)}
    <small>Crew: ${esc(craftOwner(c.id) || 'none')} · Parts: ${R.SLOTS.map(sl => R.PARTS[sl][c.parts[sl]].name).join(', ')}</small>
    <div class="row"><button class="primary" data-a="build" data-x="${c.id}">🔧 Customise</button>${rc ? `<button data-a="repair" data-x="${c.id}" ${S.coins < rc ? 'disabled' : ''}>Repair · ${rc}🪙</button>` : ''}
    ${c.lvl < 3 ? `<button data-a="craftUp" data-x="${c.id}" ${S.coins < R.craftUpCost(c) || S.scrap < R.craftUpScrap(c) || c.lvl > S.upg.workshop ? 'disabled' : ''}>Refit Lv${c.lvl + 1} · ${R.craftUpCost(c)}🪙 + ${R.craftUpScrap(c)}⚙</button>` : ''}</div></div>`; }).join('')}
  <h3>Shipyard</h3>${Object.entries(CT).filter(([k]) => !owned.has(k)).map(([k, t]) => `<div class="card craft" style="--c:#${t.color.toString(16).padStart(6, '0')}"><div class="row"><b>${t.name}</b><span class="role">${t.role}</span></div><small>${t.desc} · Hull ${t.hp} · Cargo ${t.cargo}</small>
    <button data-a="buyCraft" data-x="${k}" ${S.coins < t.cost || S.fleet.length >= R.maxOwned(S) ? 'disabled' : ''}>${S.fleet.length >= R.maxOwned(S) ? 'Hangar full' : `Build · ${t.cost}🪙`}</button></div>`).join('') || '<p class="dim">Every craft type owned.</p>'}`;
}
function tabStreams() {
  return `<h2>Live Streams</h2><p class="dim">Fictional AI streamers broadcast from their bases. Study the backgrounds for landmarks.</p>
  ${S.streamers.map(s => `<div class="card stream"><div class="thumb" style="background-image:url(${thumb(s)})"><span class="rec">● LIVE</span><span class="sim">SIM</span></div>
    <div class="row"><b>${esc(s.name)}</b><span class="role">${s.diff}</span>${s.located ? '<span class="ok">LOCATED</span>' : ''}</div>
    <small>${esc(s.pers)}</small><small>Clues: ${s.clues.length ? s.clues.map(c => M[c]).join(', ') : 'none'}</small>
    <button class="primary" data-a="watch" data-x="${s.id}">▶ Watch stream</button></div>`).join('')}`;
}
function tabMap() {
  const s = S.streamers.find(x => x.id === mapSel), cand = R.candidates(s), nav2 = S.upg.nav >= 2;
  return `<h2>Investigation Map</h2>
  <div class="chips">${S.streamers.map(x => `<button class="chipbtn ${x.id === mapSel ? 'sel' : ''}" data-a="mapSel" data-x="${x.id}">${esc(x.name)}${x.located ? ' ✓' : ''}</button>`).join('')}</div>
  <p class="dim">Clues for ${esc(s.name)}: ${s.clues.length ? s.clues.map(c => `<b>${M[c]}</b>`).join(', ') : 'none — watch their stream'}</p>
  <svg viewBox="0 0 340 250" class="map"><rect width="340" height="250" rx="12" fill="#1d4a6a"/>
  ${R.REGIONS.map(g => { const match = s.clues.filter(c => g.marks.includes(c)).length, isC = s.clues.length && cand.includes(g), pinned = s.located && s.region === g.id;
    return `<g class="reg" data-a="pin" data-x="${g.id}"><path d="${blob(g)}" fill="${g.color}" stroke="${pinned ? '#ff5a4a' : nav2 && isC ? '#ffe04a' : '#0d2a3a'}" stroke-width="${pinned || (nav2 && isC) ? 3 : 1.5}" opacity="${s.clues.length && !match ? 0.55 : 1}"/>
    <text x="${g.x}" y="${g.y - 6}" text-anchor="middle" class="rn">${g.name}</text><text x="${g.x}" y="${g.y + 9}" text-anchor="middle" class="rm">${s.clues.length ? `${match}/${s.clues.length} clues match` : ''}</text>${pinned ? `<text x="${g.x}" y="${g.y + 24}" text-anchor="middle" class="pin">📍 TARGET</text>` : ''}</g>`; }).join('')}</svg>
  <p class="dim">${s.located ? `✓ ${esc(s.name)} located in ${R.region(s.region).name}. Plan a raid!` : s.clues.length < 2 ? 'Record at least 2 clues, then tap a region to send a scout flyover.' : `Tap the region you believe is the base. ${nav2 ? `Nav highlights ${cand.length} candidate(s).` : 'Upgrade Nav & Comms to Lv 2 to highlight candidates.'} Wrong guesses raise alert.`}</p>
  <h3>Landmark atlas</h3><div class="atlas">${R.REGIONS.map(g => `<div><b>${g.name}</b><small>${g.marks.map(k => M[k]).join(' · ')}</small></div>`).join('')}</div>`;
}
function blob(g) { const pts = []; for (let i = 0; i < 9; i++) { const a = i / 9 * Math.PI * 2, r = 42 + Math.sin(i * 2.3 + g.x) * 8; pts.push([g.x + Math.cos(a) * r * 1.15, g.y + Math.sin(a) * r * 0.8]); } return 'M' + pts.map(p => p.map(n => n.toFixed(1)).join(',')).join('L') + 'Z'; }
function tabCrew() {
  return `<h2>Crew</h2><p class="dim">${S.crew.length}/${R.crewCap(S)} crew. Assign specialists to craft — roles only help on raids when aboard a launched craft.</p>
  ${S.crew.map(m => `<div class="card"><div class="row"><b>${R.CREW_ROLES[m.role].icon} ${esc(m.name)}</b><span class="role">${R.CREW_ROLES[m.role].name}</span>${pips(m.lvl)}</div><small>${R.CREW_ROLES[m.role].desc}</small>
    <div class="row"><select data-a="assign" data-x="${m.id}"><option value="">— unassigned —</option>${S.fleet.map(c => `<option value="${c.id}" ${m.craft === c.id ? 'selected' : ''}>${CT[c.type].name} (${CT[c.type].role})</option>`).join('')}</select>
    ${m.lvl < 3 ? `<button data-a="train" data-x="${m.id}" ${S.coins < R.trainCost(m) ? 'disabled' : ''}>Train · ${R.trainCost(m)}🪙</button>` : ''}</div></div>`).join('')}
  <h3>Recruits available</h3>${S.offers.map(o => `<div class="card"><div class="row"><b>${R.CREW_ROLES[o.role].icon} ${esc(o.name)}</b><span class="role">${R.CREW_ROLES[o.role].name}</span></div><small>${R.CREW_ROLES[o.role].desc}</small>
    <button data-a="recruit" data-x="${o.id}" ${S.coins < R.recruitCost(S) || S.crew.length >= R.crewCap(S) ? 'disabled' : ''}>${S.crew.length >= R.crewCap(S) ? 'Quarters full' : `Recruit · ${R.recruitCost(S)}🪙`}</button></div>`).join('')}`;
}
function tabRaid() {
  const located = [...S.streamers.filter(s => s.located), ...R.CONTRACTS.map(c => R.contractTarget(S, c.id)).filter(Boolean).map(c => ({ ...c, id: 'c:' + c.id }))];
  if (plan.target && !located.find(s => s.id === plan.target)) plan.target = null;
  if (!plan.target && located[0]) plan.target = located[0].id;
  plan.crafts = plan.crafts.filter(id => { const c = S.fleet.find(f => f.id === id); return c && c.hp > 0; }).slice(0, R.launchSlots(S));
  if (!plan.crafts.length) S.fleet.filter(f => f.hp > 0).slice(0, R.launchSlots(S)).forEach(f => plan.crafts.push(f.id));
  const s = targetOf(plan.target), cap = plan.crafts.reduce((a, id) => a + R.craftCargo(S.fleet.find(f => f.id === id)), 0);
  return `<h2>Raid Planning</h2>
  ${!located.length ? '<div class="card"><b>No targets yet.</b><small>Watch streams → record ≥2 landmark clues → pin the region on the Map.</small><button data-a="tab" data-x="streams">Go to Streams</button></div>' : `
  <h3>1 · Target</h3><div class="chips">${located.map(x => `<button class="chipbtn ${x.id === plan.target ? 'sel' : ''}" data-a="target" data-x="${x.id}">${x.contract ? '📜 ' : ''}${esc(x.name)}</button>`).join('')}</div>
  <div class="card">${s.contract ? `<b>📜 Contract: ${esc(s.name)}</b><small>${esc(s.desc)}</small><div class="kv"><span>Reward</span><b>${s.coins}🪙 + scrap</b></div>` : ''}<div class="kv"><span>Location</span><b>${R.region(s.region).name}</b></div><div class="kv"><span>Defences</span><b>Lv ${s.def} · ${Math.min(10, s.def * 2)} turrets${s.def > 1 ? ` · ${s.def - 1} searchlight${s.def > 2 ? 's' : ''}` : ''}${s.def > 2 ? ` · ${s.def - 2} drone${s.def > 3 ? 's' : ''}` : ''}</b></div>
    <div class="kv"><span>Loot</span><b>${s.contract ? `${s.crates} salvage crates` : `${s.crates} crates × ~${s.value}🪙`}</b></div>${S.upg.nav >= 2 && !s.contract ? `<div class="kv"><span>Alert</span><b>${['Calm', 'Wary', 'Suspicious', 'Paranoid'][s.alert]}</b></div>` : ''}</div>
  <h3>2 · Fleet (${plan.crafts.length}/${R.launchSlots(S)} slots · cargo ${cap})</h3>
  ${S.fleet.map(c => { const on = plan.crafts.includes(c.id), dis = c.hp <= 0; return `<label class="pick ${on ? 'on' : ''} ${dis ? 'off' : ''}"><input type="checkbox" data-a="pickCraft" data-x="${c.id}" ${on ? 'checked' : ''} ${dis ? 'disabled' : ''}>
    <b>${CT[c.type].name}</b><span class="role">${CT[c.type].role}</span><span class="dim">${dis ? 'DOWNED' : `${Math.round(c.hp)}/${R.craftMax(c)} hp`} · ${esc(craftOwner(c.id) || 'no crew')}</span></label>`; }).join('')}
  <h3>3 · Approach</h3><div class="chips">${[['stealth', 'Stealth', 'Smaller detection, quieter'], ['distraction', 'Distraction', 'Half the turrets distracted for 20s'], ['assault', 'Assault', 'Turrets weaker, but alarm rises fast']].map(([k, n, d]) => `<button class="chipbtn ${plan.approach === k ? 'sel' : ''}" data-a="approach" data-x="${k}" title="${d}">${n}</button>`).join('')}</div>
  <p class="dim">${{ stealth: 'Stealth: −30% turret detection, −35% alarm gain.', distraction: 'Distraction: half the turrets look away for the first 20 seconds.', assault: 'Assault: turrets start damaged and fire faster; loot −10% (smashed crates).' }[plan.approach]}</p>
  <button class="primary big" data-a="launch" ${plan.crafts.length ? '' : 'disabled'}>🚀 LAUNCH FLEET</button>`}`;
}
const TABFN = { inside: tabInside, build: tabBuild, base: tabBase, hangar: tabHangar, streams: tabStreams, map: tabMap, crew: tabCrew, raid: tabRaid };
function renderUI() {
  $('#stats').innerHTML = `<span>🪙 <b>${S.coins}</b></span><span>★ <b>${S.rep}</b> rep</span><span>Day <b>${S.day}</b></span><span>Hull <b>${S.baseHp}/${R.baseMax(S)}</b></span><span>Shield <b>${S.shield}/${R.shieldMax(S)}</b></span><span>⚙ <b>${S.scrap}</b> scrap</span>`;
  const [obj, otab] = objective(); $('#obj').innerHTML = `<span>NEXT</span> ${esc(obj)}`; $('#obj').dataset.x = otab;
  $('#tabs').innerHTML = TABS.map(([k, n]) => `<button class="${k === tab || (tab === 'build' && k === 'hangar') ? 'sel' : ''}" data-a="tab" data-x="${k}">${n}</button>`).join('');
  const st = $('#tab').scrollTop; $('#tab').innerHTML = TABFN[tab](); $('#tab').scrollTop = st;
  $('#feed').innerHTML = S.feed.slice(0, 6).map(f => `<div class="${f.kind}"><i>D${f.day}</i> ${esc(f.msg)}</div>`).join('');
  rebuildBase(); rebuildInner();
}

const ACTIONS = {
  tab: x => { tab = x; $('#tab').scrollTop = 0; if (mode === 'stream') watching = null;
    if (x === 'inside') setMode('interior'); else if (x === 'build') setMode('build'); else if (mode !== 'base') setMode('base'); },
  room: x => { room = x; rebuildInner(true); },
  ms: x => { const [k, v] = x.split(':'); return R.setMship(S, k, k === 'hull' ? v : +v); },
  build: x => { buildId = x; ACTIONS.tab('build'); },
  part: x => { const [slot, key] = x.split(':'); return R.swapPart(S, buildId, slot, key); },
  partUp: x => R.upgradePart(S, buildId, x),
  paint: x => R.paintCraft(S, buildId, +x),
  roomUp: () => R.buyUpgrade(S, R.ROOMS[room].upg),
  decor: x => { const [i, k] = x.split(':'); return R.placeDecor(S, room, +i, k || null); },
  upg: x => R.buyUpgrade(S, x), repairBase: () => R.repairBase(S), buyCraft: x => R.buyCraft(S, x),
  craftUp: x => R.upgradeCraft(S, x), repair: x => R.repairCraft(S, x), recruit: x => R.recruit(S, x), train: x => R.train(S, x),
  watch: x => { watch(x); }, leave: () => { watching = null; setMode('base'); },
  mapSel: x => { mapSel = x; },
  pin: x => { const err = R.pinRegion(S, mapSel, x); if (!err) { toast('Target located! Plan your raid.'); plan.target = mapSel; } return err; },
  target: x => { plan.target = x; },
  approach: x => { plan.approach = x; },
  launch: () => { if (!plan.target || !plan.crafts.length) return 'Choose a target and craft'; startRaid(); },
  contract: x => { plan.target = 'c:' + x; tab = 'raid'; },
  helm: () => startHelm(),
  dock: () => stopHelm(),
  rest: () => { S.day++; S.shield = R.shieldMax(S); S.streamers.forEach(x => { if (x.crates < x.maxCrates) x.crates++; x.alert = Math.max(0, x.alert - 1); }); S.fleet.forEach(f => { if (f.hp > 0) f.hp = Math.min(R.craftMax(f), f.hp + 10 + 5 * S.upg.workshop); }); R.log(S, `Day ${S.day}: the crew rested. Streamers restocked their vaults.`); },
  closeModal: () => { $('#modal').className = 'hide'; },
  abort: () => endRaid(false, 'Raid aborted — fleet retreated'),
  home: () => { $('#modal').className = 'hide'; setMode('base'); tab = 'hangar'; },
};
function act(a, x) {
  const fn = ACTIONS[a]; if (!fn) return;
  const err = fn(x); if (err) toast(err, true); else sfx('click');
  save(); renderUI();
}
document.addEventListener('click', e => {
  const el = e.target.closest('[data-a]'); if (!el || el.tagName === 'SELECT' || el.tagName === 'INPUT' || el.disabled) return;
  act(el.dataset.a, el.dataset.x);
});
document.addEventListener('change', e => {
  const el = e.target;
  if (el.dataset.a === 'assign') { R.assign(S, el.dataset.x, el.value); save(); renderUI(); }
  if (el.dataset.a === 'pickCraft') {
    const id = el.dataset.x;
    if (el.checked) { if (plan.crafts.length >= R.launchSlots(S)) { toast('No free launch slots — upgrade Hangar', true); } else plan.crafts.push(id); }
    else plan.crafts = plan.crafts.filter(c => c !== id);
    if (!plan.crafts.length && el.checked === false) plan.crafts = [];
    renderUI();
  }
});
const sndBtn = $('#snd'); const sndLbl = () => sndBtn.textContent = soundOn ? '🔊' : '🔇'; sndLbl();
sndBtn.onclick = () => { soundOn = !soundOn; try { localStorage.setItem('bw-sound', soundOn ? '1' : '0'); } catch (e) { /* */ } sndLbl(); sfx('click'); };
const HELP = `<h2 class="ok">HOW TO PLAY</h2><ol class="help">
  <li><b>Streams</b> — watch a fictional AI streamer and click landmarks in the background to record clues.</li>
  <li><b>Map</b> — compare clues with the landmark atlas and tap the region where their base must be.</li>
  <li><b>Raid</b> — pick craft, crew and an approach, then launch your fleet from the mothership.</li>
  <li><b>Fly</b> — WASD / joystick. <b>SPACE</b> up, <b>SHIFT</b> down. Fly low and hold <b>E</b> over a glowing crate to pick it up. Avoid turrets, searchlights and drones. Fly into the <b style="color:#7dffb0">green ring</b> and press <b>R</b> to dock.</li>
  <li><b>Upgrade</b> — spend loot on your base, fleet and crew. Bigger targets fight back harder.</li></ol>
  <p class="dim">Streamers, streams and chat are simulated locally. Progress saves on this device.</p><button class="primary" data-a="closeModal">Let's raid</button>`;
$('#help').onclick = () => showModal(HELP);
try { if (!localStorage.getItem('bw-helped')) { localStorage.setItem('bw-helped', '1'); setTimeout(() => showModal(HELP), 400); } } catch (e) { /* */ }
$('#reset').onclick = () => { if (confirm('Reset all BLOCKWARS AI progress on this device?')) { S = R.newState(); R.log(S, 'New season started.', 'good'); Object.keys(streams).forEach(k => delete streams[k]); plan.crafts = []; plan.target = null; save(); rebuildBase(true); renderUI(); } };

// stream clicking
const ray = new THREE.Raycaster(), ptr = new THREE.Vector2(); let downAt = null;
canvas.addEventListener('pointerdown', e => { downAt = [e.clientX, e.clientY]; });
canvas.addEventListener('pointerup', e => {
  if (mode === 'base' && downAt && Math.hypot(e.clientX - downAt[0], e.clientY - downAt[1]) < 6) {
    const b = canvas.getBoundingClientRect(); ptr.set((e.clientX - b.left) / b.width * 2 - 1, -(e.clientY - b.top) / b.height * 2 + 1); ray.setFromCamera(ptr, base.cam);
    const h = ray.intersectObject(baseGroup, true)[0]; let o = h && h.object; while (o && !o.userData.craftId) o = o.parent;
    if (o) { tab = 'hangar'; renderUI(); toast(`${CT[S.fleet.find(f => f.id === o.userData.craftId).type].name} selected in the Hangar`); }
    return;
  }
  if (mode !== 'stream' || !downAt || Math.hypot(e.clientX - downAt[0], e.clientY - downAt[1]) > 8) return;
  const b = canvas.getBoundingClientRect(); ptr.set((e.clientX - b.left) / b.width * 2 - 1, -(e.clientY - b.top) / b.height * 2 + 1);
  ray.setFromCamera(ptr, watching.st.cam);
  const hit = ray.intersectObjects(watching.st.clickables, true)[0]; if (!hit) return;
  let o = hit.object; while (o && !o.userData.mark && !o.userData.decoy) o = o.parent;
  if (!o) return;
  if (o.userData.decoy) { toast('Nothing distinctive — could be anywhere.'); return; }
  if (R.recordClue(S, watching.s.id, o.userData.mark)) { toast(`Clue recorded: ${M[o.userData.mark]}`); sfx('clue'); save(); renderStreamUI(); renderUI(); } else toast(`Already recorded: ${M[o.userData.mark]}`);
});
canvas.addEventListener('pointermove', e => {
  if (mode !== 'stream') { canvas.style.cursor = ''; return; }
  const b = canvas.getBoundingClientRect(); ptr.set((e.clientX - b.left) / b.width * 2 - 1, -(e.clientY - b.top) / b.height * 2 + 1);
  ray.setFromCamera(ptr, watching.st.cam); canvas.style.cursor = ray.intersectObjects(watching.st.clickables, true).length ? 'zoom-in' : 'default';
});
addEventListener('keydown', e => { if (e.code === 'Escape') { if (!$('#modal').classList.contains('hide') && mode !== 'raid') $('#modal').className = 'hide'; else if (mode === 'stream') act('leave'); else if (mode === 'helm') act('dock'); else if (mode === 'interior' || mode === 'build') act('tab', mode === 'build' ? 'hangar' : 'base'); } if (mode !== 'raid' && mode !== 'helm') return; keys[e.code] = true; if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault(); });
addEventListener('keyup', e => { keys[e.code] = false; });
addEventListener('blur', () => Object.keys(keys).forEach(k => keys[k] = false));

// ---------------- loop ----------------
function resize() {
  const v = $('#view'), w = v.clientWidth, h = v.clientHeight; if (!w || !h) return;
  renderer.setSize(w, h, false); const c = cur(); c.cam.aspect = w / h; c.cam.updateProjectionMatrix();
}
new ResizeObserver(resize).observe($('#view'));
const clock = new THREE.Clock(); let T = 0;
// adaptive resolution: drop pixel ratio on slow devices (Chromebooks), raise it back when smooth
let pAcc = 0, pN = 0, pr = renderer.getPixelRatio();
function perf(dt) { pAcc += dt; pN++; if (pAcc < 2) return; const fps = pN / pAcc; pAcc = pN = 0;
  const np = fps < 32 ? Math.max(0.6, pr - 0.25) : fps > 55 ? Math.min(Math.min(devicePixelRatio, 1.75), pr + 0.25) : pr;
  if (np !== pr) { pr = np; renderer.setPixelRatio(pr); resize(); } }
canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); toast('Graphics context lost — reload the page', true); });
function frame() {
  const dt = Math.min(clock.getDelta(), 0.1); T += dt; perf(dt);
  if (mode === 'base' || mode === 'helm') { if (mode === 'helm') { const y = baseGroup.position.y; baseGroup.userData.update(T, dt); baseGroup.position.y = y; updHelm(dt); } else { controls.update(); baseGroup.userData.update(T, dt); } base.scene.userData.update(T, dt); }
  else if (mode === 'stream') {
    const { s, st } = watching; placeStreamCam(st, s, T); st.scene.userData.update(T, dt); st.avatar.userData.anim(T); st.avatar.rotation.y = Math.sin(T * 0.4) * 2;
    st.sparks.forEach((x, i) => { x.position.y += Math.sin(T * 3 + i) * 0.02; x.rotation.y += dt * 2; });
    chatTimer += dt; if (chatTimer > 2.6) { chatTimer = 0; watching.chat.push(chatLine(s)); renderStreamUI(); }
  } else if (mode === 'raid') updRaid(dt);
  else if ((mode === 'interior' || mode === 'build') && inner) { icontrols.update(); inner.userData.update(T, dt); }
  const c = cur(); V.animateTagged(c.scene, T, dt);
  renderer.render(c.scene, c.cam);
  requestAnimationFrame(frame);
}
resize(); renderUI(); requestAnimationFrame(frame);
window.__bw = { get S() { return S; }, act, plan, get raid() { return raid; }, get mode() { return mode; }, keys };
