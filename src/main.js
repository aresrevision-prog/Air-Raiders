import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import './style.css';
import * as R from './state.js';
import * as V from './scene.js';
import { joinCrew, joinWorld, submitScore, topScores } from './net.js';
import { loadCrew, makeCrew, crewReady } from './crew.js';
const seedOf = str => [...String(str)].reduce((a, c) => (a * 31 + c.charCodeAt(0)) | 0, 7);
const makeAvatar = (color, seed) => crewReady() ? makeCrew(color, seed) : V.blockPerson(color);

const CT = R.CRAFT_TYPES, M = R.MARKS, KEY = 'blockwars-ai-save-v2';
const $ = s => document.querySelector(s);
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// ---------------- state ----------------
let SLOT = 1; const slotKey = n => 'air-raiders-slot-' + n;
function readSlot(n) { try { let raw = localStorage.getItem(slotKey(n)); if (!raw && n === 1) raw = localStorage.getItem(KEY); const s = raw && JSON.parse(raw); if (s && s.v === 2) return R.migrate(s); } catch (e) { /* ignore */ } return null; }
function freshState() { const n = R.migrate(R.newState()); R.log(n, 'Welcome aboard, Captain. Intercept a signal, trace it, then launch your fleet.', 'good'); return n; }
let S = readSlot(1) || freshState();
const save = () => { try { localStorage.setItem(slotKey(SLOT), JSON.stringify(S)); } catch (e) { /* storage unavailable */ } };
let tab = 'base', mode = 'title', holo = false;
const plan = { target: null, crafts: [], approach: 'stealth' };
let mapSel = S.streamers[0].id;

// ---------------- DOM ----------------
$('#app').innerHTML = `
<header class="top">
  <div class="brand"><div class="mark">A</div><div><h1>AIR RAIDERS</h1><small>SIGNAL HUNTERS · SEASON 01</small></div></div>
  <div class="stats" id="stats"></div>
  <div class="tags"><span class="tag">Local save</span><span class="tag">Signals simulated</span><button id="online" class="ghost">🌐 Offline</button><button id="snd" class="ghost"></button><button id="help" class="ghost">?</button><button id="reset" class="ghost">Reset</button></div>
</header>
<div id="view">
  <canvas id="c"></canvas>
  <div id="feed"></div>
  <div id="streamUI" class="hide"></div>
  <div id="raidUI" class="hide"></div>
  <div id="toast"></div><div id="fade"></div><div id="travel" class="hide"></div><div id="qtrack" class="hide"></div>
  <div id="modal" class="hide"></div>
  <div id="hud"><div id="obj"></div><div id="prompt"></div><div id="hudchat"><div id="hudlog"></div><input id="hudMsg" maxlength="140" placeholder="T to chat · Enter to send"></div><div class="touch" id="walkTouch"><div id="wjoy" class="joy"><div id="wknob" class="knob"></div></div><div class="tbtns"><button id="bJump">JUMP</button><button id="bUse">USE</button></div></div></div>
  <div id="load"><div class="ltitle"><div class="mark big">A</div><h1>AIR RAIDERS</h1><p>SIGNAL HUNTERS · SEASON 01</p>
    <div class="lbar"><i id="lfill"></i></div><div id="slots" class="hide"></div>
    <small>WASD move · drag to look · SPACE jump · SHIFT sprint · E use · Esc menu</small></div></div>
</div>
<aside id="panel" class="hide"><div class="holohead"><b id="holotitle"></b><button class="ghost" data-a="closeHolo">✕ Close (Esc)</button></div><nav id="tabs" class="hide"></nav><div id="tab"></div></aside>`;

const canvas = $('#c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75));
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
renderer.outputColorSpace = THREE.SRGBColorSpace;
// image-based lighting from the sky itself (realistic reflections on metal and glass)
const ENV = (() => { const sc = new THREE.Scene(); sc.add(V.makeSky(0x2a64b0, 0xc4d8e8, new THREE.Vector3(0.55, 0.7, 0.35))); const lo = new THREE.Mesh(new THREE.PlaneGeometry(2000, 2000), new THREE.MeshBasicMaterial({ color: 0x8a9aa8 })); lo.rotation.x = -Math.PI / 2; lo.position.y = -120; sc.add(lo); return new THREE.PMREMGenerator(renderer).fromScene(sc, 0.02).texture; })();
const withEnv = sc => { sc.environment = ENV; sc.environmentIntensity = 0.55; return sc; };
// subtle bloom on lights/engines (auto-disabled on slow devices)
const composer = new EffectComposer(renderer), rpass = new RenderPass(new THREE.Scene(), new THREE.PerspectiveCamera());
composer.addPass(rpass); composer.addPass(new UnrealBloomPass(new THREE.Vector2(512, 512), 0.3, 0.45, 0.9)); composer.addPass(new OutputPass());
let useBloom = true;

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
const base = { scene: withEnv(V.makeWorld({ seaY: -45, fogNear: 140, fogFar: 820, shadow: 24 })), cam: new THREE.PerspectiveCamera(48, 1, 0.5, 2400) };
base.scene.userData.focus = new THREE.Vector3();
base.cam.position.set(30, 17, 30);
const controls = new OrbitControls(base.cam, canvas);
Object.assign(controls, { enableDamping: true, autoRotate: true, autoRotateSpeed: 0.45, minDistance: 18, maxDistance: 70, maxPolarAngle: Math.PI * 0.62, enablePan: false });
controls.target.set(0, 2, 0);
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
  inner = make(); inner.environment = ENV; inner.environmentIntensity = 0.3; if (mode === 'interior') placeWalker('room');
}
const decoUpd = [];
let baseGroup = null, baseSig = '';
function rebuildBase(force) {
  const sig = JSON.stringify([S.upg, S.mship, S.defs, S.fleet.map(f => [f.parts, f.partLv, f.paint, f.hp > 0])]);
  if (sig === baseSig && !force) return; baseSig = sig; if (typeof WORLD !== 'undefined' && WORLD) setTimeout(sendShip, 50);
  if (baseGroup) { base.scene.remove(baseGroup); baseGroup.traverse(o => o.isInstancedMesh && o.dispose()); }
  baseGroup = V.flyingBase(S, CT); baseGroup.position.set(S.pos.x, 0, S.pos.z); baseGroup.rotation.y = S.pos.yaw; base.scene.add(baseGroup); base.scene.userData.tagged = null; if (mode === 'walk') placeWalker('deck');
}
rebuildBase(true);

// ---------------- signals (intercept, tune, decode) ----------------
let sig = null, chatTimer = 0;
const hashN = s => [...s].reduce((a, c) => a + c.charCodeAt(0), 0) % 97;
function chatter(s) {
  const mk = R.region(s.region).marks.map(k => M[k].toLowerCase());
  const vibe = { frost: 'ice on the antenna again', mist: 'fog so thick I can hear the water', red: 'smells like hay out here', isles: 'sea spray in the mic', ash: 'heat haze is wrecking the signal', glim: 'everything glows at night here' }[s.region];
  const L = { pete: [`…the ${mk[1]} is drowning out the radio again…`, `meet at the ${mk[2]} after the run`, `who left crates by the ${mk[0]}?`, 'loot count is UP lads', 'relax, nobody is tracking us'],
    bandit: ['switching frequency in 3… 2…', vibe, 'move the good stuff to the back room', 'keep it short, they could be listening'],
    grim: ['[ENCRYPTED]', 'channel discipline.', '[ENCRYPTED BURST]', 'walls first. always.', vibe] }[s.id];
  return L[Math.floor(Math.random() * L.length)];
}
const tol = s => ({ Easy: 7, Medium: 4.5, Hard: 3 }[s.diff]) * (S.crew.some(m => m.role === 'scout') ? 1.3 : 1) * (1 + 0.15 * (S.upg.nav - 1));
function tune(sid) {
  const s = S.streamers.find(x => x.id === sid);
  sig = { s, target: 15 + Math.random() * 70, f: 50, lock: 0, t: 0, chat: [chatter(s), chatter(s)], frag: null };
  setMode('signal'); renderSignalUI();
}
function renderSignalUI() {
  if (!sig) return; const { s } = sig, left = R.region(s.region).marks.length - s.clues.length;
  $('#streamUI').innerHTML = `
    <div class="sigbox"><div class="row"><span class="rec">● INTERCEPT</span><b>${esc(s.name)}</b><span class="sim">SIMULATED SIGNAL</span><button class="leave2" data-a="leave">✕ Close</button></div>
    <canvas id="scope" width="640" height="190"></canvas>
    <div class="row"><span class="dim">FREQ</span><input id="tuner" type="range" min="0" max="100" step="0.1" value="${sig.f}"><b id="freq">${sig.f.toFixed(1)}</b></div>
    <div class="row"><span class="dim">LOCK</span><div class="bar" style="flex:1"><i id="lock" style="width:0%"></i></div></div>
    <p class="dim">Tune the dial (drag, or A/D · ←/→) until the waveform is clean, then hold it there to decode a clue.${s.id === 'bandit' ? ' This crew hops frequency — keep chasing it.' : ''}${S.crew.some(m => m.role === 'scout') ? ' Your Scout widens the lock window.' : ''}</p>
    ${sig.frag ? `<div class="frag">${esc(sig.frag)}</div>` : ''}
    <div class="chips">${s.clues.length ? s.clues.map(c => `<span class="chip">✓ ${M[c]}</span>`).join('') : '<span class="chip dim">Nothing decoded yet</span>'}${left ? '' : '<span class="chip">All clues decoded</span>'}</div>
    <div class="chead">Chatter</div><div id="chatter"></div></div>`;
  const tu = $('#tuner'); tu.oninput = () => { sig.f = +tu.value; };
  renderChatter();
}
function renderChatter() { const c = $('#chatter'); if (c && sig) c.innerHTML = sig.chat.slice(-4).map(t => `<div><b>${esc(sig.s.name)}:</b> ${esc(t)}</div>`).join(''); }
function updSignal(dt) {
  const g = sig; if (!g) return; g.t += dt;
  const kx = (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0); if (kx) { g.f = THREE.MathUtils.clamp(g.f + kx * dt * 14, 0, 100); const tu = $('#tuner'); if (tu) tu.value = g.f; }
  if (g.s.id === 'bandit') g.target = THREE.MathUtils.clamp(g.target + Math.sin(g.t * 0.6) * dt * 3.5, 5, 95);
  const d = Math.abs(g.f - g.target), clarity = Math.max(0, 1 - d / 22), ok = d < tol(g.s);
  g.lock = ok ? g.lock + dt / 1.6 : Math.max(0, g.lock - dt * 0.8);
  const fr = $('#freq'); if (fr) fr.textContent = g.f.toFixed(1); const lk = $('#lock'); if (lk) lk.style.width = Math.min(100, g.lock * 100) + '%';
  const cv = $('#scope'); if (cv) {
    const c = cv.getContext('2d'), W = cv.width, H = cv.height; c.fillStyle = '#03101a'; c.fillRect(0, 0, W, H);
    c.strokeStyle = '#0f2a3a'; c.lineWidth = 1; for (let x = 0; x < W; x += 40) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x, H); c.stroke(); } for (let y = 0; y < H; y += 38) { c.beginPath(); c.moveTo(0, y); c.lineTo(W, y); c.stroke(); }
    c.strokeStyle = ok ? '#bff4ff' : '#4ad8ff'; c.lineWidth = 2; c.shadowColor = '#4ad8ff'; c.shadowBlur = 8; c.beginPath();
    const amp = H * 0.32 * ({ Easy: 1, Medium: 0.8, Hard: 0.6 }[g.s.diff]);
    for (let x = 0; x < W; x++) { const y = H / 2 + Math.sin(x * 0.06 + g.t * 7) * amp * clarity + Math.sin(x * 0.17 - g.t * 3) * amp * 0.25 * clarity + (Math.random() - 0.5) * H * 0.7 * (1 - clarity); x ? c.lineTo(x, y) : c.moveTo(x, y); }
    c.stroke(); c.shadowBlur = 0; c.fillStyle = '#4ad8ff'; c.font = '12px monospace'; c.fillText(`SIGNAL ${Math.round(clarity * 100)}%`, 10, 18);
  }
  if (g.lock >= 1) {
    g.lock = 0; g.target = 10 + Math.random() * 80;
    const m = R.decodeClue(S, g.s.id);
    if (m) { g.frag = `…kssh… ${M[m].toUpperCase()} …static…`; toast(`Decoded: ${M[m]}`); sfx('clue'); } else { g.frag = 'Signal fully decoded. Take bearings from the relays on the Map.'; toast('Fully decoded — go to the Map'); }
    save(); renderSignalUI(); renderUI();
  }
  chatTimer += dt; if (chatTimer > 3) { chatTimer = 0; g.chat.push(chatter(g.s)); renderChatter(); }
}

// ---------------- raid ----------------
let raid = null;
const keys = {}, joy = { x: 0, y: 0, id: null };
const FORM = [[0, 0, 0], [-4, 0.5, 3.5], [4, 0.5, 3.5], [-8, 1, 7], [8, 1, 7]];
const targetOf = id => !id ? null : id.startsWith('c:') ? R.contractTarget(S, id.slice(2)) : id.startsWith('w:') ? R.wreckTarget(S, id.slice(2)) : S.streamers.find(x => x.id === id);
function startRaid() {
  const s = targetOf(plan.target), reg = R.region(s.region), mods = R.raidMods(S, plan.crafts, plan.approach);
  if (mods.boostJam) mods.alarmGain *= 0.6; if (mods.boostOc) mods.speed *= 1.2;
  S.inv.fuel -= R.fuelNeed(plan.crafts.length); save();
  const scene = withEnv(V.makeWorld({ shadow: 64, fogNear: 120, fogFar: 480 })), fx = V.particles(scene);
  const isl = V.island(60, V.PALETTES[reg.id], hashN(s.id + reg.id) + 11, true, 0.45); scene.add(isl); const H = (x, z) => isl.userData.heightAt(x, z);
  (s.contract || s.wreck ? [] : reg.marks).forEach((k, i) => { const a = i / 3 * Math.PI * 2 + 0.9, x = Math.cos(a) * 50, z = Math.sin(a) * 50; const L = V.landmark(k); L.position.set(x, H(x, z), z); L.rotation.y = -a - Math.PI / 2; scene.add(L); });
  const h0 = H(0, 0), house = V.streamerHouse(s.color, s.def); house.position.y = h0; house.scale.setScalar(1.4); scene.add(house);
  const wk = V.crashedShip(s.wreck ? 1.4 : 0.7); if (s.wreck) { house.visible = false; wk.position.set(0, h0 + 1.6, 0); } else { wk.position.set(42, H(42, -22) + 1, -22); wk.rotation.y = 1.2; } scene.add(wk);
  const avatar = makeAvatar(s.color, seedOf(s.id)); avatar.position.set(3, h0 + 0.6, 6); scene.add(avatar); if (s.wreck) avatar.visible = false;
  const crates = []; for (let i = 0; i < s.crates; i++) { const a = i * 2.39 + 0.4, r = 11 + (i % 3) * 7, x = Math.cos(a) * r, z = Math.sin(a) * r; const g = new THREE.Group(); V.box(g, 1.3, 1.1, 1.1, 0, 0.55, 0, 0x9a6a2a); V.box(g, 1.35, 0.25, 1.15, 0, 0.75, 0, 0xffd24a, { emissive: 0xffb000, emissiveIntensity: 1.2 }); g.position.set(x, H(x, z), z); scene.add(g);
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.6, 22, 8, 1, true), new THREE.MeshBasicMaterial({ color: 0xffd24a, transparent: true, opacity: 0.22, depthWrite: false, blending: THREE.AdditiveBlending })); beam.position.set(x, g.position.y + 11, z); scene.add(beam);
    crates.push({ g, beam, taken: false }); }
  const turrets = []; const nT = s.wreck ? 0 : Math.min(10, s.def * 2);
  for (let i = 0; i < nT; i++) {
    const a = i / nT * Math.PI * 2 + 0.2, r = 17 + (i % 2) * 11, x = Math.cos(a) * r, z = Math.sin(a) * r, g = new THREE.Group();
    const TM = V.turretMesh(), head = TM.head, eye = TM.eye; g.add(TM.g);
    g.position.set(x, H(x, z), z); scene.add(g);
    let ring = null; if (mods.showRange) { ring = new THREE.Mesh(new THREE.RingGeometry(17.6 * mods.detect, 18 * mods.detect, 48), new THREE.MeshBasicMaterial({ color: 0xff5040, transparent: true, opacity: 0.45, side: THREE.DoubleSide, depthWrite: false })); ring.rotation.x = -Math.PI / 2; ring.position.set(x, g.position.y + 0.3, z); scene.add(ring); }
    turrets.push({ g, head, eye, ring, hp: 3 - (plan.approach === 'assault' ? 1 : 0), cd: 1 + Math.random() * 2, alive: true, distracted: mods.distract && i % 2 === 0 });
  }
  const lights = [];
  for (let i = 0; i < (s.wreck ? 0 : Math.max(0, s.def - 1)); i++) {
    const a = i * 2.1 + 1, tx = Math.cos(a) * 23, tz = Math.sin(a) * 23, ty = H(tx, tz), tw = new THREE.Group(); V.box(tw, 1.2, 9, 1.2, 0, 4.5, 0, 0x5a5f66); V.box(tw, 1.6, 1, 1.6, 0, 9.4, 0, 0xfff0a0, { emissive: 0xffe060, emissiveIntensity: 3, noTex: true }); tw.position.set(tx, ty, tz); scene.add(tw);
    const cone = new THREE.Mesh(new THREE.ConeGeometry(4.5, 1, 20, 1, true), new THREE.MeshBasicMaterial({ color: 0xfff2a0, transparent: true, opacity: 0.16, depthWrite: false, side: THREE.DoubleSide })); scene.add(cone);
    const spot = new THREE.Mesh(new THREE.CircleGeometry(4.5, 24), new THREE.MeshBasicMaterial({ color: 0xfff2a0, transparent: true, opacity: 0.3, depthWrite: false })); spot.rotation.x = -Math.PI / 2; scene.add(spot);
    lights.push({ lamp: new THREE.Vector3(tx, ty + 9.4, tz), a: Math.random() * 6, cone, spot, p: new THREE.Vector3() });
  }
  const drones = []; for (let i = 0; i < (s.wreck ? s.def + 1 : Math.max(0, s.def - 2)); i++) { const m = V.droneMesh(s.wreck ? 0xffb020 : 0xff3a5a); scene.add(m); drones.push({ m, a: i * 2.2, hp: 2, alive: true, cd: 2, pos: new THREE.Vector3(14, 12, 0) }); }
  const home = V.flyingBase(S, CT); home.scale.setScalar(0.7); home.rotation.y = -Math.PI / 2; home.position.set(0, 30, 230); scene.add(home);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(5.5, 0.35, 10, 40), new THREE.MeshStandardMaterial({ color: 0x7dffb0, emissive: 0x3aff8a, emissiveIntensity: 2 })); ring.position.set(0, 13, 112); scene.add(ring);
  const fleet = plan.crafts.map((id, i) => { const c = S.fleet.find(f => f.id === id), m = V.craftMesh(c); scene.add(m); return { c, m, hp: c.hp, max: R.craftMax(c), alive: true, off: new THREE.Vector3(...FORM[i]), pos: new THREE.Vector3(0, 30, 225).add(new THREE.Vector3(...FORM[i])) }; });
  const rope = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]), new THREE.LineBasicMaterial({ color: 0xffe08a })); rope.visible = false; scene.add(rope);
  const cam = new THREE.PerspectiveCamera(58, 1, 0.5, 1200); cam.position.set(14, 40, 200);
  raid = { s, mods, drones, wk, scrap: 0, wander: new THREE.Vector3(3, 0, 6), scene, fx, H, house, avatar, crates, turrets, lights, home, ring, fleet, rope, cam, phase: 'travel', t: 0, time: mods.time, alarm: 0, alarmed: false, carried: 0, winch: 0, bolts: [], lead: new THREE.Vector3(0, 30, 225), vel: new THREE.Vector3(), visited: false, fireCd: 0 };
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
  r.scene.userData.update(t, dt); r.fx.update(dt); r.wk.userData.update(t); r.home.userData.update(t, dt); 
  r.ring.rotation.y += dt; r.ring.material.emissiveIntensity = 1.5 + Math.sin(t * 4);
  r.crates.forEach((c, i) => { if (!c.taken) c.g.children[1].material.emissiveIntensity = 1 + Math.sin(t * 3 + i) * 0.6; });
  const lead = leadCraft();
  if (r.phase === 'travel') {
    const k = Math.min(1, r.t / 3.8), e = k * k * (3 - 2 * k);
    r.lead.set(0, 30 - 17 * e, 225 - 125 * e); r.vel.set(0, 0, -30);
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
    const d0 = Math.hypot(r.lead.x, r.lead.z); if (d0 > 140) r.lead.multiplyScalar(140 / d0);
    if (d0 < 64) r.visited = true;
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
      L.a += dt * 0.55; L.p.set(Math.cos(L.a) * 16, 0, Math.sin(L.a) * 16); L.p.x += L.lamp.x * 0.4; L.p.z += L.lamp.z * 0.4; L.p.y = Math.max(0, r.H(L.p.x, L.p.z)) + 0.05;
      const dir = L.lamp.clone().sub(L.p), ln = dir.length(); L.cone.scale.set(1, ln, 1); L.cone.position.copy(L.p).addScaledVector(dir, 0.5); L.cone.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
      L.spot.position.copy(L.p);
      if (Math.hypot(r.lead.x - L.p.x, r.lead.z - L.p.z) < 4.8 && r.lead.y < 17) { r.alarm += dt * 32 * r.mods.alarmGain * (DAYLIGHT < 0.3 ? 1.35 : 1); L.spot.material.color.set(0xff6040); } else L.spot.material.color.set(0xfff2a0);
    });
    // turrets
    const alive = r.fleet.filter(f => f.alive), assault = alive.find(f => f.c.type === 'assault');
    r.turrets.forEach(tu => {
      if (!tu.alive) return;
      if (tu.distracted && r.t < 20) { tu.head.rotation.y += dt * 2; return; }
      const rad = 18 * r.mods.detect * (r.alarmed ? 1.5 : 1) * (DAYLIGHT < 0.3 ? 0.75 : 1), tp = tu.g.position.clone().setY(tu.g.position.y + 2.9);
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
      const goal = chase ? r.lead.clone().add(new THREE.Vector3(Math.sin(t + d.a) * 4, 1.5, Math.cos(t + d.a) * 4)) : new THREE.Vector3(Math.cos(t * 0.4 + d.a) * 23, 13, Math.sin(t * 0.4 + d.a) * 23);
      d.pos.lerp(goal, Math.min(1, dt * (chase ? 0.9 : 0.6))); d.m.position.copy(d.pos); d.m.lookAt(chase ? r.lead : goal); d.m.userData.update(t, dt);
      if (chase) { r.alarm += dt * 5 * r.mods.alarmGain; d.cd -= dt; if (d.cd <= 0 && dl < 18) { d.cd = r.alarmed ? 1.1 : 1.8; bolt(d.pos, lead.m.position.clone(), 0xff3a5a, false, 28); } }
    });
    // streamer avatar routine: wanders the yard, runs inside on alarm
    if (r.alarmed) r.wander.set(0, 0, 2.5); else if (Math.random() < dt * 0.4) r.wander.set((Math.random() - 0.5) * 16, 0, (Math.random() - 0.5) * 16);
    { const av = r.avatar, dx = r.wander.x - av.position.x, dz = r.wander.z - av.position.z, dd = Math.hypot(dx, dz); if (dd > 0.3) { const sp = (r.alarmed ? 6 : 2) * dt / dd; av.position.x += dx * sp; av.position.z += dz * sp; av.rotation.y = Math.atan2(dx, dz); } av.userData.anim(dd > 0.3 ? t * (r.alarmed ? 2 : 1) : 0, dt, r.alarmed); av.position.y = r.H(av.position.x, av.position.z) + 0.02; }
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
  const cv = $('#radar'); if (!cv || !raid) return; const g = cv.getContext('2d'), r = raid, k = 150 / 300, P = (x, z) => [75 + x * k, 75 + z * k];
  g.clearRect(0, 0, 150, 150); g.fillStyle = '#04101ccc'; g.beginPath(); g.arc(75, 75, 74, 0, 7); g.fill();
  g.fillStyle = '#3a5a3a'; g.beginPath(); g.arc(75, 75, 60 * k, 0, 7); g.fill();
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
  const out = r.s.contract ? R.resolveContract(S, r.s.id, res) : r.s.wreck ? R.resolveWreck(S, r.s.id, res) : R.resolveRaid(S, r.s.id, res); if (!r.s.contract && !r.s.wreck) out.lines.push(...R.questEvent(S, 'raid', { sid: r.s.id, success })); save();
  plan.crafts = plan.crafts.filter(id => S.fleet.find(f => f.id === id).hp > 0);
  showModal(`<h2 class="${success ? 'ok' : 'bad'}">${success ? 'RAID COMPLETE' : 'RAID FAILED'}</h2><p>${esc(reason)}</p><ul>${out.lines.map(l => `<li>${esc(l)}</li>`).join('')}</ul>
    <p class="dim">Fleet returned to the mothership. Repair damaged craft in the Hangar and spend loot on upgrades.</p><button class="primary" data-a="home">Return to mothership</button>`, 'home');
}
function showModal(html, closeAct = 'closeModal') {
  const m = $('#modal'); m.innerHTML = `<div class="card"><button class="mclose ghost" data-a="${closeAct}" title="Close">✕</button>${html}</div>`; m.className = ''; m.dataset.close = closeAct;
}

// ---------------- helm (fly the mothership, from the Skyfrontier prototype) ----------------
let helm = null;
function startHelm() { S.course = null; helm = { vel: new THREE.Vector3(), yaw: baseGroup.rotation.y }; baseGroup.userData.bob = false; setMode('helm'); toast('At the helm: W/S thrust · A/D turn · SHIFT boost · SPACE/C up/down · R dock'); $('#raidUI').className = ''; $('#raidUI').innerHTML = `<div class="rtop"><b>HELM · MOTHERSHIP</b><span id="hstat"></span><button data-a="dock" class="ghost">Dock</button></div><div class="touch"><div id="joy"><div id="knob"></div></div><div class="tbtns"><button id="bUp">UP</button><button id="bDn">DOWN</button><button id="bDock">DOCK</button></div></div>`; bindTouch(); }
function stopHelm() { helm = null; S.pos = { x: baseGroup.position.x, z: baseGroup.position.z, yaw: baseGroup.rotation.y }; baseGroup.position.y = 0; baseGroup.rotation.set(0, S.pos.yaw, 0); save(); walker.pos.set(-6.8, 1, -0.1); setMode('walk'); }
function updHelm(dt) {
  const ep = 1 + 0.08 * S.upg.engines, max = 26 * ep * (keys.ShiftLeft || keys.ShiftRight ? 2 : 1);
  let ix = (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0) + joy.x, iz = (keys.KeyS || keys.ArrowDown ? 1 : 0) - (keys.KeyW || keys.ArrowUp ? 1 : 0) + joy.y;
  const up = (keys.Space || keys.up ? 1 : 0) - (keys.KeyC || keys.down ? 1 : 0);
  if (keys.KeyR || keys.dock) { keys.KeyR = keys.dock = false; stopHelm(); return; }
  helm.yaw -= ix * dt * 0.9; const fwd = new THREE.Vector3(-Math.cos(helm.yaw), 0, Math.sin(helm.yaw)); // bow direction
  helm.vel.lerp(fwd.clone().multiplyScalar(-iz * max).setY(up * 6), dt * 1.5);
  const g = baseGroup; g.position.addScaledVector(helm.vel, dt); g.position.y = THREE.MathUtils.clamp(g.position.y, -25, 40); g.rotation.y = helm.yaw; g.rotation.z = THREE.MathUtils.lerp(g.rotation.z, ix * 0.06, dt * 2);
  const behind = fwd.clone().multiplyScalar(-46).add(g.position).setY(g.position.y + 18);
  base.cam.position.lerp(behind, dt * 2.5); base.cam.lookAt(g.position.x, g.position.y + 2, g.position.z);
  const hs = $('#hstat'); if (hs) hs.textContent = `ENGINE ${ep.toFixed(2)}× · SPEED ${helm.vel.length().toFixed(0)} u/s · ALT ${String(Math.round(80 + g.position.y)).padStart(3, '0')}` + (() => { const n = nearestIsland(); return n ? ` · ${n.w.name} ${Math.round(n.d)}u` : ''; })();
}

// ---------------- walking on the ship ----------------
const STN_NAME = { quests: 'Quest log', settler: 'Talk', survey: 'Survey beacon', survivor: 'Stranded survivor', cache: 'Data cache', ramp: 'Boarding ramp', board: 'Board ship', salvage: 'Salvage crate', market: 'Sky Market', black: 'Black Market', hire: 'Hire hall', net: 'Crew link', helm: 'Helm', base: 'Upgrade terminal', hangar: 'Hangar terminal', signals: 'Radio console', map: 'Map table', crew: 'Crew board', raid: 'Launch console', hatch: 'Hatch below deck', exit: 'Ladder to deck', inside: 'Room terminal' };
const DECK_STATIONS = [['signals', -11.6, -1.4], ['map', -9.2, -1.4], ['helm', -6.8, -1.4], ['crew', -10.8, 2.3], ['hire', -8.4, 2.3], ['net', -6.0, 2.3],
  ['hatch', -3.6, -1.6], ['hangar', 0.2, -1.6], ['raid', 3.4, -1.6], ['base', 6.6, -1.6], ['market', 12.0, 0.2], ['black', 12.0, 3.2], ['ramp', -1.6, 7.5], ['quests', -3.6, 2.3]];
const ZONES = [['COMMAND', -9.2, 0.45, 6.5], ['CREW', -8.4, 3.75, 4], ['OPERATIONS', 1.5, -2.85, 7], ['FLIGHT LINE', 4.2, 3.95, 6], ['TRADE', 12.0, 1.7, 2.3]];
function deckText(text, w) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 96; const g = c.getContext('2d'); g.font = '700 64px Rajdhani, Inter, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = 'rgba(74,216,255,.75)'; g.fillText(text, 256, 52);
  g.strokeStyle = 'rgba(74,216,255,.5)'; g.lineWidth = 3; g.strokeRect(4, 6, 504, 84); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, w * 96 / 512), new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false })); m.rotation.x = -Math.PI / 2; m.userData.deco = true; return m;
}
const ROOM_STATIONS = [['exit', 0, 6.0], ['inside', -6.2, 5.4]];
function label(text) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 96; const g = c.getContext('2d');
  g.font = '700 46px Rajdhani, Inter, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.shadowColor = '#4ad8ff'; g.shadowBlur = 16; g.fillStyle = '#e6f6ff'; g.fillText(text.toUpperCase(), 256, 50);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthWrite: false })); sp.scale.set(2.6, 0.49, 1); return sp;
}
function stationMesh(key) {
  const g = new THREE.Group(); V.box(g, 0.9, 1.1, 0.9, 0, 0.55, 0, 0x2a303a, { tex: 'metal' }); V.box(g, 0.95, 0.08, 0.95, 0, 1.12, 0, 0x4ad8ff, { emissive: 0x4ad8ff, emissiveIntensity: 2, noTex: true });
  const scr = V.box(g, 1.2, 0.75, 0.06, 0, 1.75, 0, 0x9fe8ff, { emissive: 0x3ab8ff, emissiveIntensity: 1.6, transparent: true, opacity: 0.75, noTex: true }); scr.rotation.x = -0.35;
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.9, 1.15, 32), new THREE.MeshBasicMaterial({ color: 0x4ad8ff, transparent: true, opacity: 0.35, depthWrite: false })); ring.rotation.x = -Math.PI / 2; ring.position.y = 0.03; g.add(ring);
  const lb = label(STN_NAME[key]); lb.position.y = 2.75; g.add(lb); g.userData = { key, ring, label: lb }; return g;
}
const walker = { av: V.blockPerson(0xff6a2a), pos: new THREE.Vector3(-3.6, 1, 0.8), decor: [], vy: 0, yaw: 0.9, pitch: 0.38, stations: [], near: null, useWas: false };
let lookDrag = null; const camRay = new THREE.Raycaster(); const _lv = new THREE.Vector3();
function setWalkerAvatar() { const old = walker.av, par = old.parent, rot = old.rotation.y; walker.av = makeAvatar(S.suit, seedOf(NET.me.id)); walker.av.rotation.y = rot; if (par) { par.remove(old); par.add(walker.av); walker.av.position.copy(walker.pos); } }
function placeWalker(where) {
  if (where === 'ground') return placeGround();
  walker.ground = null; walker.csolids = [];
  const inRoom = where === 'room';
  walker.parent = inRoom ? inner : baseGroup; walker.floor = inRoom ? 0 : 1;
  walker.parent.add(walker.av);
  walker.stations.forEach(st => st.parent && st.parent.remove(st));
  walker.stations = (inRoom ? ROOM_STATIONS : DECK_STATIONS).map(([k, x, z]) => { const m = stationMesh(k); m.position.set(x, walker.floor, z); walker.parent.add(m); return m; });
  walker.decor.forEach(d => d.parent && d.parent.remove(d)); walker.decor = inRoom ? [] : ZONES.map(([t, x, z, w]) => { const m = deckText(t, w); m.position.set(x, 1.035, z); if (t === 'TRADE') m.rotation.z = Math.PI / 2; walker.parent.add(m); return m; });
  walker.solids = inRoom ? [] : (baseGroup.userData.solids || []);
  walker.bounds = inRoom ? [-7.2, 7.2, -6.2, 6.4] : [-12.5, 12.5, -8.1, 8.1];
  if (walker.pos.y < walker.floor) walker.pos.y = walker.floor;
}
function updWalk(dt) {
  const w = walker, cam = mode === 'interior' ? icam : base.cam, busy = holo || mode === 'signal' || !$('#modal').classList.contains('hide');
  let ix = 0, iz = 0;
  if (!busy) { ix = (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0) + joy.x; iz = (keys.KeyS || keys.ArrowDown ? 1 : 0) - (keys.KeyW || keys.ArrowUp ? 1 : 0) + joy.y; }
  const len = Math.hypot(ix, iz); if (len > 1) { ix /= len; iz /= len; }
  const fx = -Math.sin(w.yaw), fz = -Math.cos(w.yaw), rx = Math.cos(w.yaw), rz = -Math.sin(w.yaw);
  const sp = (keys.ShiftLeft || keys.ShiftRight ? 6.6 : 3.1) * dt; let mx = (rx * ix - fx * iz) * sp, mz = (rz * ix - fz * iz) * sp;
  { const py = w.parent.rotation ? w.parent.rotation.y : 0, c = Math.cos(py), s2 = Math.sin(py), lx = mx * c - mz * s2, lz = mx * s2 + mz * c; mx = lx; mz = lz; }
  w.pos.x += mx; w.pos.z += mz;
  if (w.ground) { const rr = Math.hypot(w.pos.x, w.pos.z), mxr = w.ground.R * 0.94; if (rr > mxr) { w.pos.x *= mxr / rr; w.pos.z *= mxr / rr; } w.csolids.forEach(([sx, sz, sr]) => { const dx = w.pos.x - sx, dz = w.pos.z - sz, d = Math.hypot(dx, dz); if (d < sr) { w.pos.x = sx + dx / (d || 1) * sr; w.pos.z = sz + dz / (d || 1) * sr; } }); w.floor = w.ground.H(w.pos.x, w.pos.z); } else { const [x0, x1, z0, z1] = w.bounds; w.pos.x = THREE.MathUtils.clamp(w.pos.x, x0, x1); w.pos.z = THREE.MathUtils.clamp(w.pos.z, z0, z1); }
  w.solids.forEach(([sx, sz, hw, hd]) => { const r = 0.45, dx = w.pos.x - sx, dz = w.pos.z - sz, ox = hw + r - Math.abs(dx), oz = hd + r - Math.abs(dz); if (ox > 0 && oz > 0) { if (ox < oz) w.pos.x += Math.sign(dx || 1) * ox; else w.pos.z += Math.sign(dz || 1) * oz; } });
  w.stations.forEach(st => { const [sx, sz] = [st.position.x, st.position.z], dx = w.pos.x - sx, dz = w.pos.z - sz, d = Math.hypot(dx, dz); if (d < 0.95) { w.pos.x = sx + dx / (d || 1) * 0.95; w.pos.z = sz + dz / (d || 1) * 0.95; } });
  const jump = !busy && (keys.Space || keys.jump);
  if (jump && w.pos.y <= w.floor + 0.001) w.vy = 6.5;
  w.vy -= 18 * dt; w.pos.y = Math.max(w.floor, w.pos.y + w.vy * dt); if (w.pos.y === w.floor) w.vy = 0;
  w.av.position.copy(w.pos); w.moving = len > 0.05;
  const run = !!(keys.ShiftLeft || keys.ShiftRight); if (len > 0.05) { const want = Math.atan2(mx, mz), dA = ((want - w.av.rotation.y + Math.PI * 3) % (Math.PI * 2)) - Math.PI; w.av.rotation.y += dA * Math.min(1, dt * 12); w.av.userData.anim(T * (run ? 2 : 1.4), dt, run); } else w.av.userData.anim(0, dt);
  // nearest station
  let near = null, nd = 2.3; w.stations.forEach(st => { const d = Math.hypot(st.position.x - w.pos.x, st.position.z - w.pos.z); st.userData.ring.material.opacity = 0.35; const lp = st.userData.label.getWorldPosition(_lv), lo = THREE.MathUtils.clamp(1.7 - d / 6, 0, 1) * THREE.MathUtils.clamp((cam.position.distanceTo(lp) - 2.5) / 3, 0, 1); st.userData.label.material.opacity = lo; st.userData.label.visible = lo > 0.03; if (d < nd) { nd = d; near = st; } });
  w.near = near; if (near) near.userData.ring.material.opacity = 0.6 + Math.sin(T * 6) * 0.3;
  $('#prompt').innerHTML = near && !busy ? `<b>E</b> ${near.userData.name || STN_NAME[near.userData.key]}` : '';
  const use = !!keys.use || !!keys.useTap; keys.useTap = false; if (use && !w.useWas && near && !busy) interact(near.userData.key, near); w.useWas = use;
  // third-person camera
  const wp = w.parent.localToWorld(w.pos.clone().add(new THREE.Vector3(0, 1.7, 0))), dist = mode === 'interior' ? 6 : 8.5;
  const target = new THREE.Vector3(wp.x + Math.sin(w.yaw) * Math.cos(w.pitch) * dist, wp.y + Math.sin(w.pitch) * dist, wp.z + Math.cos(w.yaw) * Math.cos(w.pitch) * dist);
  if (mode === 'interior') { target.x = THREE.MathUtils.clamp(target.x, -7.4, 7.4); target.z = Math.min(target.z, 14); target.y = Math.min(target.y, 7.4); }
  { // keep the camera out of walls, crafts and modules
    const dir = target.clone().sub(wp), dl = dir.length(); camRay.set(wp, dir.normalize()); camRay.far = dl; camRay.camera = cam;
    const hit = camRay.intersectObject(w.parent, true).find(h => { if (h.object.isSprite || !h.object.visible || h.object.userData.deco || (h.object.material && h.object.material.transparent)) return false; for (let o = h.object; o; o = o.parent) if (o.userData.crew || o === w.av) return false; return true; });
    if (hit) { const dd = Math.max(1.6, hit.distance - 0.4); target.copy(wp).addScaledVector(dir, dd); if (dd < 4) target.y += (4 - dd) * 0.9; }
  }
  cam.position.lerp(target, Math.min(1, dt * 10)); cam.lookAt(wp);
}
function interact(k, st) {
  if (k === 'ramp') return disembark();
  if (k === 'settler') { curSettler = st.userData.rid; sfx('click'); return openHolo('settler'); }
  if (k === 'survey') { const m = R.questEvent(S, 'survey', { qid: st.userData.qid }); dropStation(st); save(); m.forEach(x => toast(x)); sfx('coin'); renderUI(); return; }
  if (k === 'survivor') { const m = R.questEvent(S, 'survivor', { qid: st.userData.qid }); dropStation(st); save(); m.forEach(x => toast(x)); sfx('clue'); renderUI(); return; }
  if (k === 'cache') { const m = R.collectCache(S, st.userData.cid); dropStation(st); save(); if (m) toast(m); sfx('clue'); renderUI(); return; }
  if (k === 'board') { sfx('click'); walker.pos.set(-1.6, 1, 6.2); toast('Back aboard the mothership'); return setMode('walk'); }
  if (k === 'salvage') { S.salvaged[st.userData.gid] = S.day; const sc = 3 + Math.floor(Math.random() * 5), gd = ['alloy', 'fuel', 'tech', 'rations'][Math.floor(Math.random() * 4)]; S.scrap += sc; S.inv[gd] = (S.inv[gd] || 0) + 1; save();
    dropStation(st); toast(`Salvaged +${sc} scrap and 1× ${(R.GOODS[gd] || { name: gd }).name}`); R.questEvent(S, 'salvage', { isl: walker.ground.id }).forEach(m => setTimeout(() => toast(m), 1400)); save(); sfx('coin'); renderUI(); return; }
  sfx('click');
  if (k === 'helm') return startHelm();
  if (k === 'hatch') { room = 'bridge'; walker.pos.set(0, 0, 4.6); walker.yaw = 0; return setMode('interior'); }
  if (k === 'exit') { walker.pos.set(-3.6, 1, -0.2); walker.yaw = 0; return setMode('walk'); }
  openHolo(k);
}
function openHolo(k) { if (k === 'net') loadBoard(); tab = k; holo = true; $('#panel').classList.remove('hide'); $('#holotitle').textContent = k === 'settler' && curSettler ? R.SETTLERS[curSettler].name : STN_NAME[k] || (k === 'build' ? 'Shipyard' : ''); $('#tab').scrollTop = 0; renderUI(); }
function closeHolo() { holo = false; $('#panel').classList.add('hide'); }

// ---------------- the sky world: real islands you travel to ----------------
const worldIsl = {}; let worldSig = '';
const regionPos = r => new THREE.Vector3((r.x - 170) * 5.5, -8, (r.y - 125) * 5.5);
const toMap = v => [v.x / 5.5 + 170, v.z / 5.5 + 125];
function addIsland(id, name, kind, g, pos, Rr, H, csolids) {
  g.position.copy(pos); const tag = label(name); tag.scale.set(Rr * 0.7 + 16, (Rr * 0.7 + 16) * 0.19, 1); tag.position.y = 18 + Rr * 0.3; tag.material.depthTest = false; tag.material.fog = false; tag.renderOrder = 5; g.add(tag);
  const qb = new THREE.Mesh(new THREE.CylinderGeometry(2, 2, 320, 10, 1, true), new THREE.MeshBasicMaterial({ color: 0xffc83a, transparent: true, opacity: 0.32, depthWrite: false, fog: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide })); qb.position.y = 160; qb.visible = false; g.add(qb);
  base.scene.add(g); worldIsl[id] = { id, name, kind, g, pos, R: Rr, H, csolids, tag, qb };
}
function buildWorld() {
  const sig = JSON.stringify([S.streamers.map(s => [s.region, s.def, s.color]), S.wrecks.map(w => [w.id, w.region])]); if (sig === worldSig || mode === 'ground') return; worldSig = sig;
  Object.values(worldIsl).forEach(w => base.scene.remove(w.g)); Object.keys(worldIsl).forEach(k => delete worldIsl[k]); decoUpd.length = 0;
  R.REGIONS.forEach((r, i) => {
    const g = V.island(60, V.PALETTES[r.id], 40 + i, true, 0.45), H = g.userData.heightAt, cs = [];
    r.marks.forEach((k, j) => { const a = j / 3 * Math.PI * 2 + 0.9, x = Math.cos(a) * 38, z = Math.sin(a) * 38, Lm = V.landmark(k); Lm.position.set(x, H(x, z), z); Lm.rotation.y = -a - Math.PI / 2; g.add(Lm); cs.push([x, z, 6]); });
    S.streamers.filter(s => s.region === r.id).forEach((s, j) => { const h = V.streamerHouse(s.color, s.def), x = j * 16 - 8 * (j > 0), z = j * 10; h.position.set(x, H(x, z), z); g.add(h); cs.push([x, z, 8]); });
    addIsland(r.id, r.name, 'region', g, regionPos(r), 60, H, cs);
  });
  S.wrecks.forEach((w, i) => {
    const g = V.island(26, V.PALETTES.ash, 70 + i, true, 0.4), H = g.userData.heightAt, wk = V.crashedShip(0.9); wk.position.set(0, H(0, 0) + 1.2, 0); g.add(wk); decoUpd.push(t => wk.userData.update(t));
    addIsland('w:' + w.id, w.name, 'wreck', g, regionPos(R.region(w.region)).add(new THREE.Vector3(115, 10, -70 + i * 45)), 26, H, [[0, 0, 9]]);
  });
  const mk = V.marketIsland(false); addIsland('market', 'Sky Market', 'market', mk, new THREE.Vector3(240, -6, 80), 15, mk.children[0].userData.heightAt, [[0, 0, 2.5]]);
  const bm = V.marketIsland(true); addIsland('black', 'Black Market', 'market', bm, new THREE.Vector3(-300, -24, 130), 15, bm.children[0].userData.heightAt, [[0, 0, 2.5]]);
  base.scene.userData.tagged = null;
}
function nearestIsland() { if (!baseGroup) return null; let best = null; const p = baseGroup.position; Object.values(worldIsl).forEach(w => { const d = Math.hypot(w.pos.x - p.x, w.pos.z - p.z) - w.R; if (!best || d < best.d) best = { w, d }; }); if (best) best.d = Math.max(0, best.d); return best; }
const targetIsland = s => !s ? null : s.wreck ? worldIsl['w:' + s.id] : worldIsl[s.region] || null;
const distTo = w => w && baseGroup ? Math.max(0, Math.hypot(w.pos.x - baseGroup.position.x, w.pos.z - baseGroup.position.z) - w.R) : 1e9;
function setCourse(id) { const w = worldIsl[id]; if (!w) return 'Unknown destination'; if (mode === 'ground') return 'Board the ship first, then set a course'; S.course = { id }; save(); closeHolo && closeHolo(); toast(`Course set: ${w.name} (${Math.round(distTo(w))}u). Autopilot engaged — walk the deck while you cruise.`); sfx('click'); return null; }
let spotT = 0;
function updTravel(dt) {
  const g = baseGroup;
  if (S.course && mode !== 'helm' && mode !== 'raid' && mode !== 'ground') {
    const w = worldIsl[S.course.id]; if (!w) { S.course = null; return; }
    const dx = w.pos.x - g.position.x, dz = w.pos.z - g.position.z, d = Math.hypot(dx, dz), stop = w.R + 45;
    if (d <= stop) { S.course = null; S.pos = { x: g.position.x, z: g.position.z, yaw: g.rotation.y }; save(); toast(`Arrived at ${w.name}. Take the Boarding ramp (stern) to go ashore.`); sfx('coin'); renderUI(); }
    else {
      const want = Math.atan2(dz, -dx), dA = ((want - g.rotation.y) % (Math.PI * 2) + Math.PI * 3) % (Math.PI * 2) - Math.PI; g.rotation.y += dA * Math.min(1, dt * 0.6);
      const sp = Math.min(36 * (1 + 0.08 * S.upg.engines), (d - stop) * 0.5 + 6) * (Math.abs(dA) > 0.9 ? 0.35 : 1);
      g.position.x += -Math.cos(g.rotation.y) * sp * dt; g.position.z += Math.sin(g.rotation.y) * sp * dt; S.pos = { x: g.position.x, z: g.position.z, yaw: g.rotation.y };
      updTravel.sv = (updTravel.sv || 0) + dt; if (updTravel.sv > 5) { updTravel.sv = 0; save(); }
    }
  }
  spotT -= dt; if (spotT <= 0) { spotT = 1; const p = mode === 'ground' && walker.ground ? walker.ground.pos : g.position;
    S.streamers.forEach(s => { if (s.located) return; const w = worldIsl[s.region]; if (w && Math.hypot(w.pos.x - p.x, w.pos.z - p.z) < w.R + 80) { s.located = true; R.log(S, `Spotted ${s.name}'s outpost on ${w.name}!`, 'good'); toast(`👁 Spotted ${s.name}'s outpost on ${w.name}!`); sfx('clue'); save(); renderUI(); } });
    updQuests();
    const tr = $('#travel'); if (tr) { const w = S.course && worldIsl[S.course.id]; tr.classList.toggle('hide', !w || mode === 'raid'); if (w) tr.textContent = `AUTOPILOT → ${w.name.toUpperCase()} · ${Math.round(distTo(w))}u`; }
  }
  Object.values(worldIsl).forEach(w => { const d = Math.hypot(w.pos.x - g.position.x, w.pos.z - g.position.z); w.tag.material.opacity = THREE.MathUtils.clamp((d - w.R - 25) / 60, 0, 1); });
}
function disembark() {
  if (S.course) return toast('Autopilot is still flying — wait until you arrive, or cancel at the Map table', true);
  const n = nearestIsland(); if (!n || n.d > 120) return toast(n ? `No land below. Nearest: ${n.w.name} (${Math.round(n.d)}u) — set a course at the Map table` : 'No land nearby', true);
  const w = n.w, dir = new THREE.Vector3(baseGroup.position.x - w.pos.x, 0, baseGroup.position.z - w.pos.z).normalize(), lp = dir.clone().multiplyScalar(w.R * 0.82);
  walker.ground = w; walker.landing = lp; const sp = lp.clone().sub(dir.clone().multiplyScalar(3.4)); walker.pos.set(sp.x, w.H(sp.x, sp.z), sp.z); walker.yaw = Math.atan2(dir.x, dir.z); walker.pitch = 0.25; walker.vy = 0;
  const f = $('#fade'); if (f) { f.className = 'on'; requestAnimationFrame(() => requestAnimationFrame(() => f.className = '')); }
  sfx('click'); setMode('ground'); toast(`Ashore on ${w.name}. Grab salvage, then walk back to the blue Board-ship beacon.`);
}
function placeGround() {
  const w = walker.ground; walker.parent = w.g; w.g.add(walker.av); walker.csolids = w.csolids; walker.solids = []; walker.bounds = [-1e4, 1e4, -1e4, 1e4]; walker.floor = w.H(walker.pos.x, walker.pos.z);
  walker.stations.forEach(st => st.parent && st.parent.remove(st)); walker.decor.forEach(d => d.parent && d.parent.remove(d)); walker.decor = [];
  const b = stationMesh('board'); b.position.set(walker.landing.x, w.H(walker.landing.x, walker.landing.z), walker.landing.z); w.g.add(b); walker.stations = [b];
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 1.0, 60, 12, 1, true), new THREE.MeshBasicMaterial({ color: 0x4ad8ff, transparent: true, opacity: 0.22, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide })); beam.position.y = 30; b.add(beam); walker.decor.push(b);
  walker.gAnim = [];
  if (w.kind === 'region') {
    const G = R.SETTLERS[w.id], a = 1.95, x = Math.cos(a) * 22, z = Math.sin(a) * 22, has = R.questOffer(S, w.id) || R.turnIns(S, w.id).length;
    const c = new THREE.Group(), av = makeAvatar(G.suit, seedOf(w.id + 'npc')); c.add(av);
    V.box(c, 3.2, 0.12, 2.4, -2.6, 0.06, -1.4, 0x3a3328, { tex: 'planks' }); const tent = V.box(c, 2.6, 1.8, 2.0, -2.6, 0.95, -1.4, G.suit, { noTex: true, roughness: 0.9 }); tent.rotation.z = 0.02;
    const lamp = V.box(c, 0.25, 0.4, 0.25, 1.4, 1.2, -0.8, 0xffd27a, { emissive: 0xffb040, emissiveIntensity: 2.5, noTex: true }); V.box(c, 0.08, 1.0, 0.08, 1.4, 0.5, -0.8, 0x2a2a2a);
    const pl = new THREE.PointLight(0xffb040, 6, 9, 1.6); pl.position.set(1.4, 1.4, -0.8); c.add(pl);
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.9, 1.15, 32), new THREE.MeshBasicMaterial({ color: 0xffc83a, transparent: true, opacity: 0.4, depthWrite: false })); ring.rotation.x = -Math.PI / 2; ring.position.y = 0.05; c.add(ring);
    const lb = label(`${has ? '! ' : ''}${G.name} · ${G.role}`); lb.position.y = 4.4; c.add(lb);
    c.userData = { key: 'settler', ring, label: lb, rid: w.id, name: `Talk to ${G.name}` }; c.position.set(x, w.H(x, z), z); c.rotation.y = -a - Math.PI / 2 + Math.PI; w.g.add(c); walker.stations.push(c); w.csolids = w.csolids.filter(q => !q.npc); w.csolids.push(Object.assign([x, z, 0.9], { npc: 1 })); walker.csolids = w.csolids;
    walker.gAnim.push((t, dt) => { if (av.userData.anim) av.userData.anim(t, dt, false); const dx = walker.pos.x - c.position.x, dz = walker.pos.z - c.position.z; if (Math.hypot(dx, dz) < 7) { const want = Math.atan2(dx, dz) - c.rotation.y, d = ((want - av.rotation.y) % (Math.PI * 2) + Math.PI * 3) % (Math.PI * 2) - Math.PI; av.rotation.y += d * Math.min(1, dt * 5); } });
    R.region(w.id).marks.forEach((mk, j) => { const cid = `${w.id}:c${j}`; if (S.caches[cid]) return; const ca = 0.9 + j * 2.094 + 0.6, cx = Math.cos(ca) * 49, cz = Math.sin(ca) * 49; spawnQ(w, 'cache', cx, cz, 0x4ad8ff, { cid }); });
    S.quests.filter(q => q.type === 'survey' && q.target === w.id).forEach(q => { const la = 0.9 + q.mark * 2.094, sx = Math.cos(la) * 29, sz = Math.sin(la) * 29; spawnQ(w, 'survey', sx, sz, 0xffc83a, { qid: q.id }); });
  }
  if (w.kind === 'wreck') S.quests.filter(q => q.type === 'rescue' && !q.stage && 'w:' + q.wid === w.id).forEach(q => { const av = makeAvatar(0xd8d8d8, seedOf(q.id)); const st = spawnQ(w, 'survivor', 11, 5, 0xffc83a, { qid: q.id }); st.add(av); walker.gAnim.push((t, dt) => av.userData.anim && av.userData.anim(t, dt, false)); });
  const n = w.kind === 'market' ? 0 : w.kind === 'wreck' ? 4 : 5;
  for (let i = 0; i < n; i++) {
    const gid = w.id + ':' + i; if (S.salvaged[gid] === S.day) continue;
    const a = i * 1.9 + 0.4, r = w.R * (0.3 + (i % 3) * 0.17), x = Math.cos(a) * r, z = Math.sin(a) * r, c = new THREE.Group();
    V.box(c, 1.2, 0.9, 0.9, 0, 0.45, 0, 0x5a6270, { tex: 'metal' }); V.box(c, 1.22, 0.14, 0.92, 0, 0.7, 0, 0xffd24a, { emissive: 0xffb000, emissiveIntensity: 1.5 });
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.9, 1.15, 32), new THREE.MeshBasicMaterial({ color: 0xffd24a, transparent: true, opacity: 0.45, depthWrite: false })); ring.rotation.x = -Math.PI / 2; ring.position.y = 0.06; c.add(ring);
    const lb = label('Salvage'); lb.position.y = 2.2; c.add(lb); c.userData = { key: 'salvage', ring, label: lb, gid }; c.position.set(x, w.H(x, z), z); w.g.add(c); walker.stations.push(c);
  }
}

function dropStation(st) { if (st.parent) st.parent.remove(st); walker.stations = walker.stations.filter(x => x !== st); }
function spawnQ(w, key, x, z, col, data) {
  const c = new THREE.Group(); let spin = null;
  if (key === 'cache') { spin = new THREE.Mesh(new THREE.OctahedronGeometry(0.55), new THREE.MeshStandardMaterial({ color: 0x9fe8ff, emissive: 0x2ab8ff, emissiveIntensity: 2.2, metalness: 0.3, roughness: 0.2 })); spin.position.y = 1.3; c.add(spin); V.box(c, 0.9, 0.25, 0.9, 0, 0.12, 0, 0x2a303a, { tex: 'metal' }); }
  if (key === 'survey') { V.box(c, 0.35, 1.8, 0.35, 0, 0.9, 0, 0x3a3f48, { tex: 'metal' }); spin = V.box(c, 0.7, 0.18, 0.7, 0, 1.9, 0, 0xffc83a, { emissive: 0xffa020, emissiveIntensity: 2.4, noTex: true }); }
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.9, 1.15, 32), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.4, depthWrite: false })); ring.rotation.x = -Math.PI / 2; ring.position.y = 0.06; c.add(ring);
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.5, key === 'cache' ? 14 : 40, 10, 1, true), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.22, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide })); beam.position.y = key === 'cache' ? 7 : 20; c.add(beam);
  const lb = label(STN_NAME[key]); lb.position.y = key === 'survivor' ? 4.4 : 2.9; c.add(lb);
  c.userData = { key, ring, label: lb, ...data }; c.position.set(x, w.H(x, z), z); w.g.add(c); walker.stations.push(c);
  if (spin) walker.gAnim.push(t => { spin.rotation.y = t * 1.6; spin.position.y = (key === 'cache' ? 1.3 : 1.9) + Math.sin(t * 2.2) * 0.12; });
  return c;
}
let curSettler = null;
function updQuests() {
  const tg = new Set(S.quests.map(q => R.questInfo(S, q).at).filter(Boolean)); Object.values(worldIsl).forEach(w => w.qb.visible = tg.has(w.id) && !(mode === 'ground' && walker.ground === w));
  const el = $('#qtrack'); if (!el) return; el.classList.toggle('hide', !S.quests.length || mode === 'raid' || mode === 'title' || mode === 'build');
  el.innerHTML = `<i>QUESTS · Q</i>` + S.quests.map(q => { const I = R.questInfo(S, q), w = I.at && worldIsl[I.at], d = w ? distTo(w) : null; return `<div><b>${esc(I.title)}</b><span>${esc(I.step)}${d != null ? (d < 120 ? ' · <em>here</em>' : ` · ${Math.round(d)}u`) : ''}</span></div>`; }).join('');
}
function tabQuests() {
  const n = Object.keys(S.caches).length, last = n;
  return `<h3>Active quests (${S.quests.length}/3)</h3>${S.quests.length ? S.quests.map(q => { const I = R.questInfo(S, q), w = I.at && worldIsl[I.at]; return `<div class="qcard"><b>${esc(I.title)}</b> <span class="ok">+${q.coins}🪙 +${q.rep}★${q.bonus ? ' +🎁' : ''}</span><p class="dim">${esc(I.step)}</p>${w ? (distTo(w) < 120 ? '<b class="ok">You are here</b> ' : `<button data-a="course" data-x="${w.id}">Set course · ${Math.round(distTo(w))}u</button> `) : ''}<button class="ghost" data-a="qabandon" data-x="${q.id}">Abandon</button></div>`; }).join('') : '<p class="dim">No quests yet. Fly to an island, take the Boarding ramp and talk to the settler (gold ring, “!” = has work). Gold sky beams mark quest targets.</p>'}
  <h3>Settlers</h3>${R.REGIONS.map(r => { const G = R.SETTLERS[r.id], o = R.questOffer(S, r.id), t = R.turnIns(S, r.id).length, d = Math.round(distTo(worldIsl[r.id])); return `<div class="kv"><span>${esc(G.name)}, ${esc(G.role)} — ${esc(r.name)} <span class="dim">${d < 120 ? 'here' : d + 'u'}</span></span><b>${t ? '<span class="ok">Hand-in ready</span>' : o ? 'Has work' : '<span class="dim">Done today</span>'}</b></div>`; }).join('')}
  <h3>Exploration</h3><div class="kv"><span>Data caches found</span><b>${n}/${R.CACHES.length}</b></div><div class="kv"><span>Quests completed</span><b>${S.qdone}</b></div>
  <p class="dim">${last ? `Latest log: “${esc(R.cacheLore(last))}”` : 'Data caches glow cyan near the edges of each region island — three per island. Each holds a piece of sky lore.'}</p>`;
}
function tabSettler() {
  const rid = curSettler, G = R.SETTLERS[rid], o = R.questOffer(S, rid), t = R.turnIns(S, rid);
  return `<p><b>${esc(G.name)}</b>, ${esc(G.role)} of ${esc(R.region(rid).name)}</p><p class="dim">“${esc(G.hi)}”</p>
  ${t.map(q => { const I = R.questInfo(S, q); return `<div class="qcard"><b>${esc(I.title)}</b><p class="dim">${esc(I.step)}</p><button class="primary" data-a="qturn" data-x="${q.id}">Hand over · +${q.coins}🪙 +${q.rep}★</button></div>`; }).join('')}
  <h3>Work on offer</h3>${o ? (() => { const I = R.questInfo(S, o); return `<div class="qcard"><b>${esc(I.title)}</b><p class="dim">${esc(I.step)}</p><p>Reward: <b>${o.coins}</b> coins · <b>${o.rep}</b> rep${o.bonus ? ` · ${esc(R.BLACK_ITEMS[o.bonus].name)}` : ''}</p><button class="primary" data-a="qaccept">Accept quest</button></div>`; })() : '<p class="dim">No more work today. A new day starts after your next raid.</p>'}
  <p class="dim">Quest log: ${S.quests.length}/3 · press Q anytime.</p>`;
}

// ---------------- multiplayer (online crews) ----------------
const NET = { conn: null, code: 'PUBLIC', roster: [], chat: [], remotes: {}, status: 'offline', sendT: 0,
  me: (() => { let id, name; try { id = localStorage.getItem('ar-id'); name = localStorage.getItem('ar-name'); if (!id) { id = Math.random().toString(36).slice(2, 10); localStorage.setItem('ar-id', id); } } catch (e) { id = Math.random().toString(36).slice(2, 10); } return { id, name: name || 'Raider' + Math.floor(Math.random() * 900 + 100), color: [0xff8a3a, 0x3ad0ff, 0xff4a9a, 0x9ef06c, 0xffd24a, 0xb48cff][Math.floor(Math.random() * 6)] }; })() };
function updOnline() { const b = $('#online'), w = typeof WORLD !== 'undefined' ? WORLD : { status: 'offline', roster: [] }; b.textContent = w.status === 'online' ? `🌐 ${w.roster.length} online${NET.status === 'online' ? ' · ' + NET.code : ''}` : w.status === 'connecting' ? '🌐 Connecting…' : '🌐 Offline'; b.classList.toggle('on', w.status === 'online'); $('#hudchat').classList.toggle('hide', !(NET.conn || (w && w.conn))); }
function netRefresh() { if (holo && tab === 'net' && !(document.activeElement && document.activeElement.tagName === 'INPUT')) renderUI(); }
function netJoin() {
  const nm = (($('#netName') || {}).value || NET.me.name).trim().slice(0, 16) || NET.me.name, code = ((($('#netCode') || {}).value || 'PUBLIC').replace(/[^a-z0-9_-]/gi, '').slice(0, 20)) || 'PUBLIC';
  netLeave(); NET.me.name = nm; NET.code = code.toUpperCase(); try { localStorage.setItem('ar-name', nm); } catch (e) { /* */ }
  NET.status = 'connecting'; updOnline();
  NET.me.color = S.suit; NET.conn = joinCrew(NET.code, NET.me, {
    pos: onPos, roster: r => { NET.roster = r; updOnline(); netRefresh(); },
    chat: m => { NET.chat.push(m); renderChatHUD(); netRefresh(); sfx('click'); },
    status: st => { NET.status = st === 'SUBSCRIBED' ? 'online' : st === 'CLOSED' ? 'offline' : 'connecting'; if (st === 'CHANNEL_ERROR' || st === 'TIMED_OUT') { toast('Could not connect to the crew link', true); NET.status = 'offline'; } if (st === 'SUBSCRIBED') toast(`Joined crew ${NET.code}`); updOnline(); netRefresh(); },
  });
}
function netLeave() { if (NET.conn) { NET.conn.leave(); NET.conn = null; } Object.values(NET.remotes).forEach(r => r.av.parent && r.av.parent.remove(r.av)); NET.remotes = {}; NET.roster = []; NET.status = 'offline'; updOnline(); }
function netSend(inp) { const i = inp || $('#netMsg'); if (!i || !(NET.conn || WORLD.conn)) return; const t = i.value.trim().slice(0, 140); if (!t) return; const m = { name: NET.me.name, txt: t }; if (NET.conn) NET.conn.send('chat', m); else { WORLD.conn.send('wchat', m); m.world = true; } NET.chat.push(m); i.value = ''; renderChatHUD(); netRefresh(); }
function renderChatHUD() { $('#hudlog').innerHTML = NET.chat.slice(-5).map(m => `<div>${m.world ? '<i class="wtag">WORLD</i> ' : ''}<b>${esc(m.name)}:</b> ${esc(m.txt)}</div>`).join(''); }
function onPos(p) {
  let r = NET.remotes[p.id];
  if (!r) { r = NET.remotes[p.id] = { av: makeAvatar(p.color || 0xff8a3a, seedOf(p.id)), pos: new THREE.Vector3(p.x, p.y, p.z) }; const tg = label(p.name); tg.position.y = 4.1; tg.scale.set(2.6, 0.5, 1); r.av.add(tg); }
  r.tgt = new THREE.Vector3(p.x, p.y, p.z); r.yaw = p.yaw; r.mode = p.mode; r.moving = p.mv; r.seen = performance.now();
}
function updNet(dt) {
  if (!NET.conn || NET.status !== 'online') return;
  NET.sendT -= dt; if (NET.sendT <= 0) { NET.sendT = 0.1; NET.conn.send('pos', { id: NET.me.id, name: NET.me.name, color: S.suit, mode, x: +walker.pos.x.toFixed(2), y: +walker.pos.y.toFixed(2), z: +walker.pos.z.toFixed(2), yaw: +walker.av.rotation.y.toFixed(2), mv: !!walker.moving }); }
  const now = performance.now();
  Object.entries(NET.remotes).forEach(([id, r]) => {
    if (now - r.seen > 6000) { if (r.av.parent) r.av.parent.remove(r.av); delete NET.remotes[id]; return; }
    if (mode === 'walk' && r.mode === 'walk') { if (r.av.parent !== baseGroup) baseGroup.add(r.av); r.pos.lerp(r.tgt, Math.min(1, dt * 10)); r.av.position.copy(r.pos); r.av.rotation.y = r.yaw; r.av.userData.anim(r.moving ? T * 1.4 : 0, dt); }
    else if (r.av.parent) r.av.parent.remove(r.av);
  });
}
var WORLD = { conn: null, status: 'offline', roster: [], ships: {}, posT: 0, scoreT: 5, lastShipSend: 0, retry: null, board: [] };
function worldJoin() {
  if (WORLD.conn) return; WORLD.status = 'connecting'; updOnline();
  WORLD.conn = joinWorld({ id: NET.me.id, name: NET.me.name, color: S.suit }, {
    roster: r => { WORLD.roster = r; updOnline(); if (performance.now() - WORLD.lastShipSend > 3000) sendShip(); netRefresh(); },
    ship: onShip, spos: p => { const r = WORLD.ships[p.id]; if (r) { r.off.set(p.x, p.y, p.z); r.yaw = p.yaw; r.seen = performance.now(); } },
    chat: m => { NET.chat.push({ ...m, world: true }); renderChatHUD(); netRefresh(); },
    status: st => {
      if (st === 'SUBSCRIBED') { WORLD.status = 'online'; sendShip(); }
      else if (st === 'CHANNEL_ERROR' || st === 'TIMED_OUT' || st === 'CLOSED') { WORLD.status = 'offline'; const c = WORLD.conn; WORLD.conn = null; try { c && c.leave(); } catch (e) { /* */ } clearTimeout(WORLD.retry); WORLD.retry = setTimeout(worldJoin, 6000); }
      updOnline(); netRefresh();
    },
  });
}
const shipCfg = () => ({ upg: S.upg, mship: S.mship, defs: S.defs, fleet: S.fleet.map(f => ({ type: f.type, parts: f.parts, partLv: f.partLv, paint: f.paint, hp: f.hp })) });
function sendShip() { if (WORLD.status !== 'online' || !WORLD.conn) return; WORLD.lastShipSend = performance.now(); WORLD.conn.send('ship', { id: NET.me.id, name: NET.me.name, cfg: shipCfg() }); }
const slotOf = id => { const h = Math.abs(seedOf(id)), a = (h % 360) / 360 * Math.PI * 2, r = 150 + h % 60; return new THREE.Vector3(Math.cos(a) * r, -14 + (h % 26), Math.sin(a) * r); };
function onShip(p) {
  if (!p || p.id === NET.me.id || !p.cfg) return; const sig = JSON.stringify(p.cfg); let r = WORLD.ships[p.id];
  if (r && r.sig === sig) { r.seen = performance.now(); return; }
  if (r) base.scene.remove(r.mesh);
  try { const mesh = V.flyingBase(p.cfg, CT); mesh.userData.bob = false; const tag = label(`${p.name}'s ship`); tag.scale.set(16, 3, 1); tag.position.y = 15; mesh.add(tag); base.scene.add(mesh);
    const slot = slotOf(p.id); mesh.position.copy(slot); WORLD.ships[p.id] = { mesh, sig, slot, off: r ? r.off : new THREE.Vector3(), yaw: r ? r.yaw : 0, seen: performance.now() }; } catch (e) { console.warn('bad ship cfg', e); }
}
function updWorld(dt) {
  if (WORLD.status === 'online' && WORLD.conn) {
    WORLD.posT -= dt; if (WORLD.posT <= 0) { WORLD.posT = mode === 'helm' ? 0.2 : S.course ? 0.5 : 2; WORLD.conn.send('spos', { id: NET.me.id, x: +baseGroup.position.x.toFixed(1), y: +baseGroup.position.y.toFixed(1), z: +baseGroup.position.z.toFixed(1), yaw: +baseGroup.rotation.y.toFixed(2) }); }
    WORLD.scoreT -= dt; if (WORLD.scoreT <= 0) { WORLD.scoreT = 30; if (S.rep > 0 || S.raids > 0) submitScore({ id: `${NET.me.id}-${SLOT}`, name: NET.me.name.slice(0, 20), rep: Math.min(1000000, S.rep), raids: Math.min(100000, S.raids), day: Math.min(100000, S.day), ship: R.MSHIPS[S.mship.hull].name }).then(() => {}, () => {}); }
  }
  const ids = new Set(WORLD.roster.map(p => p.id)), now = performance.now();
  Object.entries(WORLD.ships).forEach(([id, r]) => {
    if (!ids.has(id) && now - r.seen > 8000) { base.scene.remove(r.mesh); delete WORLD.ships[id]; return; }
    if (mode === 'raid' || mode === 'interior' || mode === 'build') return;
    const tgt = new THREE.Vector3(r.slot.x, 0, r.slot.z).setLength(70).add(r.off); tgt.y = r.slot.y + r.off.y; tgt.y += Math.sin(T * 0.6 + r.slot.x) * 0.5; r.mesh.position.lerp(tgt, Math.min(1, dt * 2)); r.mesh.rotation.y += (r.yaw - r.mesh.rotation.y) * Math.min(1, dt * 2); r.mesh.userData.update(T, dt);
  });
}
function loadBoard() { topScores().then(b => { WORLD.board = b; netRefresh(); }, () => {}); }
function tabNet() {
  const where = { walk: 'on deck', interior: 'below deck', raid: 'raiding', helm: 'at the helm', signal: 'at the radio', title: 'in menu', build: 'in the shipyard' };
  return `<h2>World &amp; Crew</h2>
  <div class="card"><div class="kv"><span>World server</span><b class="${WORLD.status === 'online' ? 'ok' : ''}">${WORLD.status === 'online' ? `ONLINE · ${WORLD.roster.length} player${WORLD.roster.length === 1 ? '' : 's'}` : WORLD.status.toUpperCase()}</b></div>
  <small>You join the public sky automatically. Other players' motherships float around yours; world chat reaches everyone (T to chat).</small>
  ${WORLD.roster.length ? `<small>${WORLD.roster.slice(0, 12).map(p => esc(p.name) + (p.id === NET.me.id ? ' (you)' : '')).join(' · ')}</small>` : ''}</div>
  <h3>Global leaderboard</h3><div class="card">${WORLD.board.length ? WORLD.board.map((b, i) => `<div class="kv"><span>${i + 1}. ${esc(b.name)}</span><b>★ ${b.rep} · ${b.raids} raids · ${esc(b.ship || '')}</b></div>`).join('') : '<small>No scores yet — raid to get on the board.</small>'}<small class="dim">Scores are self-reported by each game.</small></div>
  <h3>Private crew</h3><p class="dim">Play online: everyone who joins the same crew code shares your deck — you'll see each other walking around and can chat. Raids are still solo for now.</p>
  <div class="card"><div class="kv"><span>Status</span><b class="${NET.status === 'online' ? 'ok' : ''}">${NET.status.toUpperCase()}${NET.status === 'online' ? ' · ' + esc(NET.code) : ''}</b></div>
  <small>Your name</small><input id="netName" class="txt" maxlength="16" value="${esc(NET.me.name)}">
  <small>Crew code (share it with friends)</small><input id="netCode" class="txt" maxlength="20" value="${esc(NET.code)}">
  <div class="row"><button class="primary" data-a="netJoin">${NET.conn ? 'Rejoin' : 'Join crew'}</button>${NET.conn ? '<button data-a="netLeave">Leave</button>' : ''}</div></div>
  ${NET.conn ? `<h3>Crew online (${NET.roster.length})</h3>${NET.roster.map(p => `<div class="kv"><span>● ${esc(p.name)}${p.id === NET.me.id ? ' (you)' : ''}</span><b>${p.id === NET.me.id ? where[mode] || '' : (NET.remotes[p.id] ? where[NET.remotes[p.id].mode] || '' : '')}</b></div>`).join('')}
  <h3>Chat</h3><div class="card chatlog">${NET.chat.slice(-12).map(m => `<div><b>${esc(m.name)}:</b> ${esc(m.txt)}</div>`).join('') || '<small>No messages yet.</small>'}</div>
  <div class="row"><input id="netMsg" class="txt" maxlength="140" placeholder="Message your crew"><button data-a="netSend">Send</button></div>` : ''}`;
}

// ---------------- modes ----------------
function setMode(m) {
  mode = m; controls.enabled = m === 'title'; icontrols.enabled = m === 'build';
  if (m === 'interior' || m === 'build') { rebuildInner(true); icam.position.set(0, 7, 15); icontrols.target.set(0, 2, 0); }
  if (m === 'interior') placeWalker('room'); if (m === 'walk') { baseGroup.userData.bob = true; placeWalker('deck'); } if (m === 'ground') placeWalker('ground');
  if (m === 'raid' || m === 'helm' || m === 'signal') closeHolo();
  if (m === 'raid') $('#modal').className = 'hide';
  $('#hud').classList.toggle('hide', !(m === 'walk' || m === 'interior' || m === 'ground'));
  $('#streamUI').className = m === 'signal' ? '' : 'hide'; $('#raidUI').className = m === 'raid' || m === 'helm' ? '' : 'hide';
  $('#feed').classList.toggle('hide', m !== 'walk');
  if (m !== 'raid' && raid) { raid.scene.traverse(o => o.isInstancedMesh && o.dispose()); raid = null; }
  resize();
}
const cur = () => (mode === 'interior' || mode === 'build') && inner ? { scene: inner, cam: icam } : mode === 'raid' ? { scene: raid.scene, cam: raid.cam } : base;

// ---------------- UI panel ----------------
const TABS = [['base', 'Base'], ['inside', 'Inside'], ['hangar', 'Hangar'], ['signals', 'Signals'], ['map', 'Map'], ['crew', 'Crew'], ['raid', 'Raid'], ['quests', 'Quests']];
const pips = (l, m = 3) => `<span class="pips">${Array.from({ length: m }, (_, i) => `<i class="${i < l ? 'on' : ''}"></i>`).join('')}</span>`;
const hpBar = (v, m) => `<div class="bar sm"><i style="width:${Math.max(0, v / m * 100)}%;background:${v / m > 0.5 ? '#9ef06c' : v / m > 0.25 ? '#f2c24b' : '#ff6a4d'}"></i></div>`;
const craftOwner = id => S.crew.filter(m => m.craft === id).map(m => m.name).join(', ');

function objective() {
  const loc = S.streamers.filter(s => s.located), best = S.streamers.reduce((a, s) => s.clues.length > a.clues.length ? s : a);
  if (S.fleet.some(f => f.hp <= 0)) return ['Repair your downed craft in the Hangar', 'hangar'];
  if (!loc.length && !best.clues.length) return ['Tune in to a signal and decode a clue', 'signals'];
  if (!loc.length && best.clues.length + (best.bearings || []).length < 3) return [`Take bearings on ${best.name} from the Map relays`, 'map'];
  if (!loc.length) return [`Pin ${best.name}'s base where the bearings cross`, 'map'];
  if (!S.raids) return ['Plan a raid and launch your fleet', 'raid'];
  if (S.coins >= 150) return ['Spend loot: upgrade the base, fleet or crew', 'base'];
  return ['Trace a tougher signal and raid again', 'signals'];
}
function goodsRows(black) {
  return Object.entries(R.GOODS).filter(([, g]) => g.legal !== black).map(([k, g]) => { const have = S.inv[k] || 0, bp = R.buyPrice(S, k), sp = R.sellPrice(S, k), trend = R.priceMul(S, k);
    return `<div class="card"><div class="row"><b>${g.name}</b><span class="role">${trend > 1.05 ? '▲ high' : trend < 0.95 ? '▼ low' : '— avg'}</span><span class="dim">hold: ${have}</span></div>
    <div class="row">${g.legal ? `<button data-a="${black ? 'bm' : 'mk'}" data-x="buy:${k}" ${S.coins < bp ? 'disabled' : ''}>Buy · ${bp}🪙</button>` : ''}<button data-a="${black ? 'bm' : 'mk'}" data-x="sell:${k}" ${have ? '' : 'disabled'}>Sell · ${sp}🪙</button></div></div>`; }).join('');
}
function tabMarket() {
  return `<h2>Sky Market</h2><p class="dim">Licensed traders on the bazaar island. Prices change every day. Fuel cells power raids (1 per craft launched).</p>${goodsRows(false)}
  <p class="dim">Stolen goods in hold: ${R.stolenCount(S)} — legal traders refuse them.</p>`;
}
function tabBlack() {
  return `<h2>Black Market</h2><p class="dim">A shady contact on the hidden red-lantern platform. Stolen goods sell high here, but every sale raises your <b>heat</b> (now ${S.heat}). High heat brings Sky Patrol inspections: fines and confiscation.</p>
  <div class="bar"><i style="width:${S.heat}%;background:${S.heat > 45 ? '#ff6a4d' : '#f2c24b'}"></i></div>${goodsRows(true)}
  <h3>Under the counter</h3>${Object.entries(R.BLACK_ITEMS).map(([k, it]) => `<div class="card"><div class="row"><b>${it.name}</b>${S.boosts[k] ? '<span class="ok">ACTIVE</span>' : ''}</div><small>${it.desc}</small><button data-a="bmItem" data-x="${k}" ${S.coins < it.cost || S.boosts[k] ? 'disabled' : ''}>Buy · ${it.cost}🪙</button></div>`).join('')}`;
}
function tabHire() {
  const mercs = S.crew.filter(m => m.merc);
  return `<h2>Hire Hall</h2><p class="dim">Experienced specialists for hire. They join for 2 raids and don't need quarters (max 2 at once). Assign them to craft on the Crew board.</p>
  ${mercs.length ? `<h3>On contract</h3>${mercs.map(m => `<div class="card"><div class="row"><b>${R.CREW_ROLES[m.role].icon} ${esc(m.name)}</b><span class="role">${R.CREW_ROLES[m.role].name}</span>${pips(m.lvl)}</div><small>${m.raidsLeft} raid(s) left</small></div>`).join('')}` : ''}
  <h3>Available</h3>${S.mercs.map(m => `<div class="card"><div class="row"><b>${R.CREW_ROLES[m.role].icon} ${esc(m.name)}</b><span class="role">${R.CREW_ROLES[m.role].name}</span>${pips(m.lvl)}</div><small>${R.CREW_ROLES[m.role].desc}</small>
    <button data-a="hire" data-x="${m.id}" ${S.coins < m.fee ? 'disabled' : ''}>Hire for 2 raids · ${m.fee}🪙</button></div>`).join('') || '<p class="dim">No one available. New faces arrive every few days.</p>'}`;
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
  <p class="dim">Resting recharges the shield, lets rival crews restock loot and your engineers patch up the fleet (+${10 + 5 * S.upg.workshop} hull per craft).</p>
  <div class="kv"><span>Base tier</span><b>${tier} / 24</b></div>
  <div class="kv"><span>Hull</span><b>${S.baseHp} / ${R.baseMax(S)}</b></div>${hpBar(S.baseHp, R.baseMax(S))}
  ${S.baseHp < 40 ? '<p class="warn">Hull critical: one fewer launch slot until repaired.</p>' : ''}
  ${S.baseHp < R.baseMax(S) ? `<button data-a="repairBase">Repair hull · ${R.baseRepairCost(S)}🪙</button>` : ''}
  <div class="kv"><span>Shield</span><b>${S.shield} / ${R.shieldMax(S)}</b></div><div class="bar sm"><i style="width:${S.shield / R.shieldMax(S) * 100}%;background:#6ad8ff"></i></div>
  <div class="kv"><span>Scrap</span><b>${S.scrap} ⚙ (used for craft refits)</b></div>
  <div class="kv"><span>Fleet</span><b>${S.fleet.length} / ${R.maxOwned(S)} craft · launch ${R.launchSlots(S)}</b></div>
  <button class="primary" data-a="helm">🛞 Take the helm — fly the mothership</button>
  <h3>Ship defences · power ${R.defPower(S)}</h3><p class="dim">Defences fight off sky-pirate ambushes and rival counter-attacks. Upgrade Defences for more slots (${R.defSlots(S)}/8).</p>
  ${Array.from({ length: 8 }, (_, i) => { const k = S.defs[i], lock = i >= R.defSlots(S); return `<div class="card ${lock ? 'off' : ''}"><div class="row"><b>Slot ${i + 1}: ${lock ? '🔒 locked' : k ? R.DEFENCES[k].name : 'empty'}</b>${k && !lock ? `<button class="ghost" data-a="def" data-x="${i}:">Remove</button>` : ''}</div>
    ${lock ? '' : `<div class="chips">${Object.entries(R.DEFENCES).map(([dk, d]) => `<button class="chipbtn ${dk === k ? 'sel' : ''}" data-a="def" data-x="${i}:${dk}" ${S.coins < d.cost && dk !== k ? 'disabled' : ''} title="power ${d.power}${d.shield ? ', +' + d.shield + ' shield' : ''}">${d.name} · ${d.cost}🪙</button>`).join('')}</div>`}</div>`; }).join('')}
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
function tabSignals() {
  const bars = d => ({ Easy: 4, Medium: 3, Hard: 1 }[d]);
  return `<h2>Intercepted Signals</h2><p class="dim">Rival sky crews are broadcasting. Tune in to decode landmark clues, then trace them on the Map.</p>
  ${S.streamers.map(s => `<div class="card"><div class="row"><b>📡 ${esc(s.name)}</b><span class="sigbars">${[1, 2, 3, 4].map(i => `<i class="${i <= bars(s.diff) ? 'on' : ''}" style="height:${i * 4 + 2}px"></i>`).join('')}</span><span class="role">${s.diff}</span>${s.located ? '<span class="ok">LOCATED</span>' : ''}</div>
    <small>${esc(s.pers)}</small><small>Decoded: ${s.clues.length ? s.clues.map(c => M[c]).join(', ') : 'nothing yet'} · Bearings: ${(s.bearings || []).length}</small>
    <div class="row"><button class="primary" data-a="tune" data-x="${s.id}">📡 Tune in</button><button data-a="mapSel" data-x="${s.id}">Trace on Map</button></div></div>`).join('')}`;
}
function tabMap() {
  const s = S.streamers.find(x => x.id === mapSel), cand = R.candidates(s), nav2 = S.upg.nav >= 2;
  return `<h2>Investigation Map</h2>
  <div class="chips">${S.streamers.map(x => `<button class="chipbtn ${x.id === mapSel ? 'sel' : ''}" data-a="mapSel" data-x="${x.id}">${esc(x.name)}${x.located ? ' ✓' : ''}</button>`).join('')}</div>
  <p class="dim">Decoded clues for ${esc(s.name)}: ${s.clues.length ? s.clues.map(c => `<b>${M[c]}</b>`).join(', ') : 'none — tune in on the Signals tab'} · Bearings: ${(s.bearings || []).length}/4</p>
  <svg viewBox="0 0 340 250" class="map"><rect width="340" height="250" rx="12" fill="#1d4a6a"/>
  ${R.REGIONS.map(g => { const match = s.clues.filter(c => g.marks.includes(c)).length, isC = s.clues.length && cand.includes(g), pinned = s.located && s.region === g.id;
    return `<g class="reg" data-a="pin" data-x="${g.id}"><path d="${blob(g)}" fill="${g.color}" stroke="${pinned ? '#ff5a4a' : nav2 && isC ? '#ffe04a' : '#0d2a3a'}" stroke-width="${pinned || (nav2 && isC) ? 3 : 1.5}" opacity="${s.clues.length && !match ? 0.55 : 1}"/>
    <text x="${g.x}" y="${g.y - 6}" text-anchor="middle" class="rn">${g.name}</text><text x="${g.x}" y="${g.y + 9}" text-anchor="middle" class="rm">${s.clues.length ? `${match}/${s.clues.length} clues match` : ''}</text>${pinned ? `<text x="${g.x}" y="${g.y + 24}" text-anchor="middle" class="pin">📍 TARGET</text>` : ''}</g>`; }).join('')}
  ${(() => { const [mx, my] = toMap(baseGroup.position); return `<g pointer-events="none"><circle cx="${mx.toFixed(1)}" cy="${my.toFixed(1)}" r="5" fill="#4ad8ff" stroke="#04121a" stroke-width="2"/><text x="${(mx + 8).toFixed(1)}" y="${(my + 3).toFixed(1)}" class="rm">YOU</text></g>`; })()}
  ${R.STATIONS.map(st => { const used = (s.bearings || []).some(b => b.st === st.id); return `<g class="reg" data-a="bearing" data-x="${st.id}"><polygon points="${st.x},${st.y - 7} ${st.x - 7},${st.y + 6} ${st.x + 7},${st.y + 6}" fill="${used ? '#ff5a4a' : '#ffe04a'}" stroke="#10202c" stroke-width="1.5"/></g>`; }).join('')}
  ${(s.bearings || []).map(b => { const st = R.STATIONS.find(q => q.id === b.st); return `<line x1="${st.x}" y1="${st.y}" x2="${(st.x + Math.cos(b.ang) * 420).toFixed(1)}" y2="${(st.y + Math.sin(b.ang) * 420).toFixed(1)}" stroke="#ff5a4a" stroke-width="2" stroke-dasharray="6 4" opacity=".9" pointer-events="none"/>`; }).join('')}</svg>
  <p class="dim">${s.located ? `✓ ${esc(s.name)} located in ${R.region(s.region).name}. Plan a raid!` : s.clues.length + (s.bearings || []).length < 3 ? 'Tap the yellow relay triangles to take bearings, and decode clues on the Signals tab. You need 3 pieces of evidence in total.' : `Where the red bearing lines cross and clues match, tap that region. ${nav2 ? `Nav highlights ${cand.length} candidate(s).` : 'Upgrade Nav & Comms to Lv 2 to highlight candidates.'} Wrong guesses raise alert.`}</p>
  <h3>Travel</h3><p class="dim">${S.course ? `En route to <b>${esc((worldIsl[S.course.id] || {}).name || '?')}</b> — ${Math.round(distTo(worldIsl[S.course.id]))}u left. <button data-a="course" data-x="">Cancel</button>` : 'Pick a destination — the mothership flies itself while you walk the deck. Or fly it yourself at the Helm.'}</p>
  ${Object.values(worldIsl).map(w => { const d = Math.round(distTo(w)); return `<div class="kv"><span>${esc(w.name)}${w.kind === 'region' && S.streamers.some(x => x.located && x.region === w.id) ? ' 🎯' : ''}${w.qb.visible ? ' ⭐' : ''}</span>${d < 120 ? '<b class="ok">IN RANGE</b>' : `<button data-a="course" data-x="${w.id}">${d}u · Set course</button>`}</div>`; }).join('')}
  <h3>Landmark atlas</h3><div class="atlas">${R.REGIONS.map(g => `<div><b>${g.name}</b><small>${g.marks.map(k => M[k]).join(' · ')}</small></div>`).join('')}</div>`;
}
function blob(g) { const pts = []; for (let i = 0; i < 9; i++) { const a = i / 9 * Math.PI * 2, r = 42 + Math.sin(i * 2.3 + g.x) * 8; pts.push([g.x + Math.cos(a) * r * 1.15, g.y + Math.sin(a) * r * 0.8]); } return 'M' + pts.map(p => p.map(n => n.toFixed(1)).join(',')).join('L') + 'Z'; }
function tabCrew() {
  return `<h2>Crew</h2><div class="card"><b>Your jumpsuit</b><small>Pick your arena jumpsuit colour (crewmates online see it too).</small><div class="chips">${R.SUITS.map(c => `<button class="swatch ${c === S.suit ? 'sel' : ''}" data-a="suit" data-x="${c}" style="background:#${c.toString(16).padStart(6, '0')}"></button>`).join('')}</div></div><p class="dim">${S.crew.filter(m => !m.merc).length}/${R.crewCap(S)} crew (+ hired mercs). Assign specialists to craft — roles only help on raids when aboard a launched craft.</p>
  ${S.crew.map(m => `<div class="card"><div class="row"><b>${R.CREW_ROLES[m.role].icon} ${esc(m.name)}${m.merc ? ' <span class="role">merc</span>' : ''}</b><span class="role">${R.CREW_ROLES[m.role].name}</span>${pips(m.lvl)}</div><small>${R.CREW_ROLES[m.role].desc}</small>
    <div class="row"><select data-a="assign" data-x="${m.id}"><option value="">— unassigned —</option>${S.fleet.map(c => `<option value="${c.id}" ${m.craft === c.id ? 'selected' : ''}>${CT[c.type].name} (${CT[c.type].role})</option>`).join('')}</select>
    ${m.lvl < 3 ? `<button data-a="train" data-x="${m.id}" ${S.coins < R.trainCost(m) ? 'disabled' : ''}>Train · ${R.trainCost(m)}🪙</button>` : ''}</div></div>`).join('')}
  <h3>Recruits available</h3>${S.offers.map(o => `<div class="card"><div class="row"><b>${R.CREW_ROLES[o.role].icon} ${esc(o.name)}</b><span class="role">${R.CREW_ROLES[o.role].name}</span></div><small>${R.CREW_ROLES[o.role].desc}</small>
    <button data-a="recruit" data-x="${o.id}" ${S.coins < R.recruitCost(S) || S.crew.filter(m => !m.merc).length >= R.crewCap(S) ? 'disabled' : ''}>${S.crew.filter(m => !m.merc).length >= R.crewCap(S) ? 'Quarters full' : `Recruit · ${R.recruitCost(S)}🪙`}</button></div>`).join('')}`;
}
function tabRaid() {
  const located = [...S.streamers.filter(s => s.located), ...R.CONTRACTS.map(c => R.contractTarget(S, c.id)).filter(Boolean).map(c => ({ ...c, id: 'c:' + c.id })), ...S.wrecks.map(w => ({ ...R.wreckTarget(S, w.id), id: 'w:' + w.id }))];
  if (plan.target && !located.find(s => s.id === plan.target)) plan.target = null;
  if (!plan.target && located[0]) plan.target = located[0].id;
  plan.crafts = plan.crafts.filter(id => { const c = S.fleet.find(f => f.id === id); return c && c.hp > 0; }).slice(0, R.launchSlots(S));
  if (!plan.crafts.length) S.fleet.filter(f => f.hp > 0).slice(0, R.launchSlots(S)).forEach(f => plan.crafts.push(f.id));
  const s = targetOf(plan.target), cap = plan.crafts.reduce((a, id) => a + R.craftCargo(S.fleet.find(f => f.id === id)), 0);
  return `<h2>Raid Planning</h2>
  ${!located.length ? '<div class="card"><b>No targets yet.</b><small>Decode signal clues → take relay bearings → pin the region on the Map.</small><button data-a="tab" data-x="signals">Go to Signals</button></div>' : `
  <h3>1 · Target</h3><div class="chips">${located.map(x => `<button class="chipbtn ${x.id === plan.target ? 'sel' : ''}" data-a="target" data-x="${x.id}">${x.contract ? '📜 ' : x.wreck ? '🛸 ' : ''}${esc(x.name)}</button>`).join('')}</div>
  <div class="card">${s.contract ? `<b>📜 Contract: ${esc(s.name)}</b><small>${esc(s.desc)}</small><div class="kv"><span>Reward</span><b>${s.coins}🪙 + scrap</b></div>` : ''}${s.wreck ? `<b>🛸 ${esc(s.name)}</b><small>${esc(s.desc)}</small><div class="kv"><span>Guards</span><b>${s.def + 1} scavenger drone${s.def ? 's' : ''}</b></div>` : ''}<div class="kv"><span>Location</span><b>${R.region(s.region).name}</b></div>${s.wreck ? '' : `<div class="kv"><span>Defences</span><b>Lv ${s.def} · ${Math.min(10, s.def * 2)} turrets${s.def > 1 ? ` · ${s.def - 1} searchlight${s.def > 2 ? 's' : ''}` : ''}${s.def > 2 ? ` · ${s.def - 2} drone${s.def > 3 ? 's' : ''}` : ''}</b></div>`}
    <div class="kv"><span>Loot</span><b>${s.contract || s.wreck ? `${s.crates} salvage crates` : `${s.crates} crates × ~${s.value}🪙`}</b></div>${S.upg.nav >= 2 && !s.contract && !s.wreck ? `<div class="kv"><span>Alert</span><b>${['Calm', 'Wary', 'Suspicious', 'Paranoid'][s.alert]}</b></div>` : ''}</div>
  <h3>2 · Fleet (${plan.crafts.length}/${R.launchSlots(S)} slots · cargo ${cap})</h3>
  ${S.fleet.map(c => { const on = plan.crafts.includes(c.id), dis = c.hp <= 0; return `<label class="pick ${on ? 'on' : ''} ${dis ? 'off' : ''}"><input type="checkbox" data-a="pickCraft" data-x="${c.id}" ${on ? 'checked' : ''} ${dis ? 'disabled' : ''}>
    <b>${CT[c.type].name}</b><span class="role">${CT[c.type].role}</span><span class="dim">${dis ? 'DOWNED' : `${Math.round(c.hp)}/${R.craftMax(c)} hp`} · ${esc(craftOwner(c.id) || 'no crew')}</span></label>`; }).join('')}
  <h3>3 · Approach</h3><div class="chips">${[['stealth', 'Stealth', 'Smaller detection, quieter'], ['distraction', 'Distraction', 'Half the turrets distracted for 20s'], ['assault', 'Assault', 'Turrets weaker, but alarm rises fast']].map(([k, n, d]) => `<button class="chipbtn ${plan.approach === k ? 'sel' : ''}" data-a="approach" data-x="${k}" title="${d}">${n}</button>`).join('')}</div>
  <p class="dim">${{ stealth: 'Stealth: −30% turret detection, −35% alarm gain.', distraction: 'Distraction: half the turrets look away for the first 20 seconds.', assault: 'Assault: turrets start damaged and fire faster; loot −10% (smashed crates).' }[plan.approach]}</p>
  <p class="dim">${DAYLIGHT < 0.3 ? '🌙 Night raid: turrets see 25% less, but searchlights trigger alarms 35% faster.' : '☀ Day raid: turrets at full range. Raid at night to slip past them.'}</p>${(() => { const ti = targetIsland(s), d = distTo(ti); return ti ? `<p class="dim">${d > 170 ? `🚀 Out of range: ${esc(ti.name)} is ${Math.round(d)}u away. <button data-a="course" data-x="${ti.id}">Set course</button>` : `✅ In range of ${esc(ti.name)}`}</p>` : ''; })()}<p class="dim">Fuel: ${S.inv.fuel || 0} cells · this raid uses ${R.fuelNeed(plan.crafts.length)}${S.boosts.jammer ? ' · 📡 Jammer active' : ''}${S.boosts.overclock ? ' · ⚡ Overclock active' : ''}</p><button class="primary big" data-a="launch" ${plan.crafts.length ? '' : 'disabled'}>🚀 LAUNCH FLEET</button>`}`;
}
const TABFN = { quests: tabQuests, settler: tabSettler, market: tabMarket, black: tabBlack, hire: tabHire, net: tabNet, inside: tabInside, build: tabBuild, base: tabBase, hangar: tabHangar, signals: tabSignals, map: tabMap, crew: tabCrew, raid: tabRaid };
function renderUI() {
  $('#stats').innerHTML = `<span>🪙 <b>${S.coins}</b></span><span>★ <b>${S.rep}</b> rep</span><span>Day <b>${S.day}</b></span><span>Hull <b>${S.baseHp}/${R.baseMax(S)}</b></span><span id="clock">${clockText()}</span><span>Shield <b>${S.shield}/${R.shieldMax(S)}</b></span><span>⚙ <b>${S.scrap}</b> scrap</span><span>⛽ <b>${S.inv.fuel || 0}</b></span><span class="${S.heat > 45 ? 'hot' : ''}">🔥 Heat <b>${S.heat}</b></span>`;
  const [obj, otab] = objective(); $('#obj').innerHTML = `<span>NEXT</span> ${esc(obj)} <i>→ ${STN_NAME[otab] || ''}</i>`;
  $('#tabs').innerHTML = TABS.map(([k, n]) => `<button class="${k === tab || (tab === 'build' && k === 'hangar') ? 'sel' : ''}" data-a="tab" data-x="${k}">${n}</button>`).join('');
  if (holo) { const st = $('#tab').scrollTop; $('#tab').innerHTML = TABFN[tab](); $('#tab').scrollTop = st; }
  $('#feed').innerHTML = S.feed.slice(0, 6).map(f => `<div class="${f.kind}"><i>D${f.day}</i> ${esc(f.msg)}</div>`).join('');
  rebuildBase(); rebuildInner(); buildWorld(); if (baseGroup && Object.keys(worldIsl).length) updQuests();
}

const ACTIONS = {
  tab: x => { if (mode === 'signal') sig = null;
    if (x === 'build') { openHolo('build'); setMode('build'); return; }
    if (mode === 'build') setMode('walk'); openHolo(x); },
  closeHolo: () => { closeHolo(); if (mode === 'build') setMode('walk'); },
  room: x => { room = x; walker.pos.set(0, 0, 4.6); setMode('interior'); },
  ms: x => { const [k, v] = x.split(':'); return R.setMship(S, k, k === 'hull' ? v : +v); },
  build: x => { buildId = x; ACTIONS.tab('build'); },
  part: x => { const [slot, key] = x.split(':'); return R.swapPart(S, buildId, slot, key); },
  partUp: x => R.upgradePart(S, buildId, x),
  paint: x => R.paintCraft(S, buildId, +x),
  roomUp: () => R.buyUpgrade(S, R.ROOMS[room].upg),
  decor: x => { const [i, k] = x.split(':'); return R.placeDecor(S, room, +i, k || null); },
  upg: x => R.buyUpgrade(S, x), repairBase: () => R.repairBase(S), buyCraft: x => R.buyCraft(S, x),
  craftUp: x => R.upgradeCraft(S, x), repair: x => R.repairCraft(S, x), recruit: x => R.recruit(S, x), train: x => R.train(S, x),
  tune: x => { tune(x); }, leave: () => { sig = null; setMode('walk'); },
  bearing: x => R.takeBearing(S, mapSel, x),
  mapSel: x => { mapSel = x; if (tab === 'signals') openHolo('map'); },
  pin: x => { const err = R.pinRegion(S, mapSel, x); if (!err) { toast('Target located! Plan your raid.'); plan.target = mapSel; } return err; },
  target: x => { plan.target = x; },
  approach: x => { plan.approach = x; },
  qaccept: () => { const e = R.acceptQuest(S, curSettler); if (e) return e; sfx('coin'); toast('Quest accepted — follow the gold sky beam (Q opens the quest log)'); return null; },
  qturn: x => { const r = R.turnIn(S, x, curSettler); if (r.err) return r.err; toast(r.msg); sfx('coin'); return null; },
  qabandon: x => R.abandonQuest(S, x),
  course: x => { if (x) return setCourse(x); S.course = null; save(); return null; },
  launch: () => { if (!plan.target || !plan.crafts.length) return 'Choose a target and craft'; { const ti = targetIsland(targetOf(plan.target)), d = distTo(ti); if (ti && d > 170) return `${ti.name} is ${Math.round(d)}u away — fly closer first (Map table → Set course)`; } const need = R.fuelNeed(plan.crafts.length); if ((S.inv.fuel || 0) < need) return `Need ${need} fuel cells (have ${S.inv.fuel || 0}) — buy at the Sky Market`; startRaid(); },
  contract: x => { plan.target = 'c:' + x; openHolo('raid'); },
  helm: () => { closeHolo(); startHelm(); },
  dock: () => stopHelm(),
  def: x => { const [i, k] = x.split(':'); return R.placeDef(S, +i, k || null); },
  suit: x => { S.suit = +x; setWalkerAvatar(); },
  mk: x => { const [side, k] = x.split(':'); return R.trade(S, k, side, false); },
  bm: x => { const [side, k] = x.split(':'); return R.trade(S, k, side, true); },
  bmItem: x => R.buyBlack(S, x), hire: x => R.hireMerc(S, x),
  netJoin: () => netJoin(), netLeave: () => netLeave(), netSend: () => netSend(),
  rest: () => { R.newDay(S); S.shield = R.shieldMax(S); S.streamers.forEach(x => { if (x.crates < x.maxCrates) x.crates++; x.alert = Math.max(0, x.alert - 1); }); S.fleet.forEach(f => { if (f.hp > 0) f.hp = Math.min(R.craftMax(f), f.hp + 10 + 5 * S.upg.workshop); }); R.log(S, `Day ${S.day}: the crew rested. Rival crews restocked their vaults.`); },
  closeModal: () => { $('#modal').className = 'hide'; $('#modal').innerHTML = ''; },
  abort: () => endRaid(false, 'Raid aborted — fleet retreated'),
  home: () => { $('#modal').className = 'hide'; setMode('walk'); },
};
function act(a, x) {
  const fn = ACTIONS[a]; if (!fn) return;
  const err = fn(x); if (err) toast(err, true); else sfx('click');
  save(); renderUI();
}
document.addEventListener('click', e => {
  if (e.target.id === 'modal') { act($('#modal').dataset.close || 'closeModal'); return; }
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
  <li><b>Walk your ship</b> — WASD to move, drag to look, SPACE jump, SHIFT sprint. Walk up to a glowing station and press <b>E</b> (or USE).</li>
  <li><b>Signals</b> — at the Radio console, intercept a rival crew's radio and tune the dial until the waveform is clean and hold it to decode landmark clues.</li>
  <li><b>Map table</b> — tap relay stations to take compass bearings on the signal. Where bearings cross and clues match, tap the region to pin their base.</li>
  <li><b>Launch console</b> — pick craft, crew and an approach, then launch your fleet from the mothership.</li>
  <li><b>Fly</b> — WASD / joystick. <b>SPACE</b> up, <b>SHIFT</b> down. Fly low and hold <b>E</b> over a glowing crate to pick it up. Avoid turrets, searchlights and drones. Fly into the <b style="color:#7dffb0">green ring</b> and press <b>R</b> to dock.</li>
  <li><b>Upgrade terminal, Hangar terminal, Crew board, Helm, Hatch</b> — spend loot on your base, fleet and crew. Bigger targets fight back harder.</li></ol>
  <p class="dim">Rival crews, signals and chatter are simulated locally. Progress saves on this device.</p><button class="primary" data-a="closeModal">Let's raid</button>`;
$('#help').onclick = () => showModal(HELP);
$('#reset').onclick = () => { if (confirm(`Reset save slot ${SLOT}? This can't be undone.`)) { S = freshState(); R.log(S, 'New season started.', 'good'); save(); resetForState(); } };

// stream clicking
const ray = new THREE.Raycaster(), ptr = new THREE.Vector2(); let downAt = null;
canvas.addEventListener('pointerdown', e => { downAt = [e.clientX, e.clientY]; });
canvas.addEventListener('pointerup', () => { lookDrag = null; });
canvas.addEventListener('pointermove', e => {
  if (!(mode === 'walk' || mode === 'interior' || mode === 'ground') || !(e.buttons & 1) || joy.id === e.pointerId) return;
  if (!lookDrag) { lookDrag = [e.clientX, e.clientY]; return; }
  walker.yaw -= (e.clientX - lookDrag[0]) * 0.006; walker.pitch = THREE.MathUtils.clamp(walker.pitch + (e.clientY - lookDrag[1]) * 0.004, 0.05, 1.2); lookDrag = [e.clientX, e.clientY];
});
addEventListener('keydown', e => { if (e.target.tagName === 'INPUT' && e.target.type !== 'range') return; if (e.code === 'Escape') { if (!$('#modal').classList.contains('hide')) act($('#modal').dataset.close || 'closeModal'); else if (mode === 'signal') act('leave'); else if (mode === 'helm') act('dock'); else if (mode === 'build') act('tab', 'hangar'); else if (holo) act('closeHolo'); else if (mode === 'walk' || mode === 'interior' || mode === 'ground') showLoad(true); } if (e.code === 'KeyE' && (mode === 'walk' || mode === 'interior' || mode === 'ground')) { if (!keys.use && !walker.useWas) keys.useTap = true; keys.use = true; } if (e.code === 'KeyT' && NET.conn && (mode === 'walk' || mode === 'interior' || mode === 'ground') && !holo) { e.preventDefault(); $('#hudMsg').focus(); return; } if (e.code === 'KeyQ' && (mode === 'walk' || mode === 'interior' || mode === 'ground') && !holo && $('#modal').classList.contains('hide')) { openHolo('quests'); return; } if (mode === 'title') return; keys[e.code] = true; if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault(); });
addEventListener('keyup', e => { if (e.code === 'KeyR') { setTimeout(() => keys.KeyR = false, 120); return; } keys[e.code] = false; if (e.code === 'KeyE') keys.use = false; });
addEventListener('blur', () => Object.keys(keys).forEach(k => keys[k] = false));

// ---------------- loop ----------------
function resize() {
  const v = $('#view'), w = v.clientWidth, h = v.clientHeight; if (!w || !h) return;
  renderer.setSize(w, h, false); composer.setPixelRatio(renderer.getPixelRatio()); composer.setSize(w, h); const c = cur(); c.cam.aspect = w / h; c.cam.updateProjectionMatrix();
}
new ResizeObserver(resize).observe($('#view'));
const clock = new THREE.Clock(); let T = 0;
// shared day/night: every player sees the same time (10-minute days, from real clock time)
const DAY_SEC = 600, tod = () => ((Date.now() / 1000 / DAY_SEC) + 0.3) % 1; let DAYLIGHT = 1, clockT = 0;
function clockText() { const t = tod(), h = Math.floor(t * 24), m = Math.floor((t * 24 - h) * 60), ph = t < 0.22 || t > 0.8 ? '🌙 Night' : t < 0.3 ? '🌅 Dawn' : t > 0.72 ? '🌇 Dusk' : '☀ Day'; return `${ph} ${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`; }
// adaptive resolution: drop pixel ratio on slow devices (Chromebooks), raise it back when smooth
let pAcc = 0, pN = 0, pr = renderer.getPixelRatio();
function perf(dt) { pAcc += dt; pN++; if (pAcc < 2) return; const fps = pN / pAcc; pAcc = pN = 0;
  if (fps < 26 && pr <= 0.85) useBloom = false; else if (fps > 50) useBloom = true;
  const np = fps < 32 ? Math.max(0.6, pr - 0.25) : fps > 55 ? Math.min(Math.min(devicePixelRatio, 1.75), pr + 0.25) : pr;
  if (np !== pr) { pr = np; renderer.setPixelRatio(pr); resize(); } }
canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); toast('Graphics context lost — reload the page', true); });
function frame() {
  requestAnimationFrame(frame);
  try { tick(); } catch (e) { if (!frame.warned) { frame.warned = true; console.error(e); toast('Something glitched — keep playing; tell Claude if it repeats', true); } }
}
function tick() {
  const dt = Math.min(clock.getDelta(), 0.1); T += dt; perf(dt); updNet(dt); if (mode !== 'raid' && mode !== 'interior' && mode !== 'build') decoUpd.forEach(f => f(T));
  if (mode === 'ground' && walker.gAnim) walker.gAnim.forEach(f => f(T, dt));
  if (baseGroup) { updTravel(dt); base.scene.userData.focus.copy(mode === 'ground' && walker.ground ? walker.ground.pos : baseGroup.position); }
  if (mode === 'title' || mode === 'walk' || mode === 'helm' || mode === 'ground') { if (mode === 'walk' || mode === 'ground') { baseGroup.userData.update(T, dt); updWalk(dt); } else if (mode === 'helm') { const y = baseGroup.position.y; baseGroup.userData.update(T, dt); baseGroup.position.y = y; updHelm(dt); } else { controls.update(); baseGroup.userData.update(T, dt); } base.scene.userData.update(T, dt); }
  else if (mode === 'signal') { baseGroup.userData.update(T, dt); updWalk(dt); base.scene.userData.update(T, dt); updSignal(dt);  } else if (mode === 'raid') updRaid(dt);
  else if (mode === 'interior' && inner) { inner.userData.update(T, dt); updWalk(dt); }
  else if (mode === 'build' && inner) { icontrols.update(); inner.userData.update(T, dt); }
  const c = cur(); V.animateTagged(c.scene, T, dt);
  if (c.scene.userData.sky) DAYLIGHT = V.applyTime(c.scene, tod(), c.cam.position);
  clockT -= dt; if (clockT <= 0) { clockT = 1; const ce = $('#clock'); if (ce) ce.textContent = clockText(); }
  updWorld(dt);
  if (useBloom) { rpass.scene = c.scene; rpass.camera = c.cam; composer.render(); } else renderer.render(c.scene, c.cam);
  
}
(function bindWalkTouch() {
  const hold = (id, k) => { const b = $(id); b.onpointerdown = e => { e.preventDefault(); keys[k] = true; }; b.onpointerup = b.onpointerleave = b.onpointercancel = () => keys[k] = false; };
  hold('#bJump', 'jump'); hold('#bUse', 'use');
  const jz = $('#wjoy'), knob = $('#wknob');
  const mv = e => { if (joy.id !== e.pointerId) return; const b = jz.getBoundingClientRect(); let x = (e.clientX - b.left - b.width / 2) / 45, y = (e.clientY - b.top - b.height / 2) / 45; const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; } joy.x = x; joy.y = y; knob.style.transform = `translate(${x * 34}px,${y * 34}px)`; };
  jz.onpointerdown = e => { joy.id = e.pointerId; jz.setPointerCapture(e.pointerId); mv(e); }; jz.onpointermove = mv;
  jz.onpointerup = jz.onpointercancel = () => { joy.id = null; joy.x = joy.y = 0; knob.style.transform = ''; };
})();
function renderSlots(pause) {
  $('#slots').innerHTML = [1, 2, 3].map(n => { const d = readSlot(n), cur = pause && n === SLOT;
    return `<div class="slot ${cur ? 'cur' : ''}"><div><b>SLOT ${n}${cur ? ' · current' : ''}</b><small>${d ? `Day ${d.day} · ${d.coins}🪙 · ${R.MSHIPS[(d.mship || {}).hull || 'cruiser'].name} · ${d.fleet.length} craft` : 'Empty — new game'}</small></div>
      <div class="row"><button class="primary" data-slot="${n}">${cur ? 'Resume' : d ? 'Load' : 'New game'}</button>${d ? `<button class="ghost" data-del="${n}">Delete</button>` : ''}</div></div>`; }).join('');
  $('#slots').querySelectorAll('[data-slot]').forEach(b => b.onclick = () => pickSlot(+b.dataset.slot, pause));
  $('#slots').querySelectorAll('[data-del]').forEach(b => b.onclick = () => { const n = +b.dataset.del; if (!confirm(`Delete save slot ${n}? This can't be undone.`)) return; try { localStorage.removeItem(slotKey(n)); if (n === 1) localStorage.removeItem(KEY); } catch (e) { /* */ } if (pause && n === SLOT) { S = freshState(); resetForState(); } renderSlots(pause); });
}
function resetForState() { setWalkerAvatar(); plan.target = null; plan.crafts = []; mapSel = S.streamers[0].id; sig = null; walker.pos.set(-3.6, 1, 0.8); rebuildBase(true); renderUI(); }
function pickSlot(n, pause) {
  if (!(pause && n === SLOT)) { if (pause) save(); SLOT = n; S = readSlot(n) || freshState(); save(); resetForState(); }
  startPlay();
}
function startPlay() { worldJoin(); $('#load').classList.add('hide'); sfx('launch'); setMode('walk'); try { if (!localStorage.getItem('bw-helped')) { localStorage.setItem('bw-helped', '1'); setTimeout(() => showModal(HELP), 300); } } catch (e) { /* */ } }
function showLoad(pause) { $('#load').classList.remove('hide'); $('#slots').classList.remove('hide'); renderSlots(pause); if (pause) { closeHolo(); mode = 'title'; controls.enabled = true; $('#hud').classList.add('hide'); save(); } }
let crewDone = false; loadCrew().then(() => { setWalkerAvatar(); }).catch(e => console.warn('crew model failed, using block avatar', e)).finally(() => { crewDone = true; });
let lp = 0; const lt = setInterval(() => { lp = Math.min(crewDone ? 100 : 92, lp + 9 + Math.random() * 14); $('#lfill').style.width = lp + '%'; if (lp >= 100) { clearInterval(lt); $('.lbar').classList.add('hide'); showLoad(false); } }, 90);
resize(); renderUI(); setMode('title'); $('#hud').classList.add('hide'); requestAnimationFrame(frame);
window.__bw = { get S() { return S; }, act, plan, get raid() { return raid; }, get mode() { return mode; }, get sig() { return sig; }, walker, keys, onShip: p => onShip(p), WORLD: () => WORLD, shipCfg: () => shipCfg(), isl: () => worldIsl, R, get ship() { return baseGroup; } };
