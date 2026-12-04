// BLOCKWARS AI — game rules & state (no rendering here). All AI is locally simulated.
export const MARKS = {
  twinpeaks: 'Twin peaks', cave: 'Cave entrance', pines: 'Pine tree line', waterfall: 'Waterfall',
  riverbend: 'River bend', bridge: 'Rope bridge', redbarn: 'Red barn', windmill: 'Windmill',
  seaarch: 'Sea arch', lighthouse: 'Lighthouse', palms: 'Palm islet', ruintower: 'Ruined tower',
  lavavent: 'Lava vent', mushroom: 'Giant mushroom', crystaltree: 'Crystal tree',
};

export const REGIONS = [
  { id: 'frost', name: 'Frostfang Peaks', x: 70, y: 62, color: '#cfe3f5', marks: ['twinpeaks', 'cave', 'pines'] },
  { id: 'mist', name: 'Mistfall Gorge', x: 175, y: 48, color: '#8fcfb9', marks: ['waterfall', 'riverbend', 'bridge'] },
  { id: 'red', name: 'Redfield Plains', x: 275, y: 82, color: '#e6c178', marks: ['redbarn', 'windmill', 'riverbend'] },
  { id: 'isles', name: 'Sunken Isles', x: 268, y: 200, color: '#7cc3e6', marks: ['seaarch', 'lighthouse', 'palms'] },
  { id: 'ash', name: 'Ashen Ruins', x: 165, y: 168, color: '#b39a8c', marks: ['ruintower', 'lavavent', 'cave'] },
  { id: 'glim', name: 'Glimmer Woods', x: 62, y: 190, color: '#9fd68a', marks: ['mushroom', 'crystaltree', 'waterfall'] },
];
export const region = id => REGIONS.find(r => r.id === id);

export const CRAFT_TYPES = {
  scout:   { name: 'Sparrow', role: 'Scout', hp: 60, speed: 1.3, cargo: 1, cost: 250, color: 0x5fc8ff, desc: 'Fast recon. Shows turret range, −20% detection.' },
  cargo:   { name: 'Mule', role: 'Cargo', hp: 90, speed: 0.85, cargo: 3, cost: 300, color: 0xf2b84b, desc: 'Airship hauler. Carries 3 loot crates.' },
  infil:   { name: 'Wisp', role: 'Infiltration', hp: 55, speed: 1.15, cargo: 1, cost: 320, color: 0xa98bff, desc: 'Quiet. Winch 2× faster, alarm gain halved.' },
  assault: { name: 'Rhino', role: 'Assault', hp: 150, speed: 0.9, cargo: 1, cost: 450, color: 0xff6a4d, desc: 'Draws fire. Unlocks FIRE to destroy turrets.' },
  support: { name: 'Mender', role: 'Support', hp: 80, speed: 1.0, cargo: 1, cost: 380, color: 0x6dffa0, desc: 'Field-repairs the fleet during raids.' },
};

export const CREW_ROLES = {
  pilot: { name: 'Pilot', icon: '✈', desc: '+12% fleet speed, −10% damage to its craft' },
  scout: { name: 'Scout', icon: '◎', desc: 'Highlights clues in streams, −15% detection' },
  engineer: { name: 'Engineer', icon: '⚙', desc: '−25% repair & upgrade costs, field repair after raids' },
  infiltrator: { name: 'Infiltrator', icon: '◆', desc: '+60% winch speed, −30% alarm gain' },
  defender: { name: 'Defender', icon: '⛨', desc: '−25% damage to its craft' },
  captain: { name: 'Captain', icon: '★', desc: '+15% loot value, +10s raid time' },
};

export const UPGRADES = {
  hangar: { name: 'Hangar', desc: l => `Own ${2 + l} craft · launch ${1 + l} per raid` },
  engines: { name: 'Engines & Lift', desc: l => `+${8 * l}% fleet speed · +${10 * l}s raid time` },
  armour: { name: 'Armour', desc: l => `−${6 * l}% fleet damage · base max ${100 + 25 * l}` },
  defences: { name: 'Defences & Shield', desc: l => `−${30 * l}% retaliation damage · shield ${50 + 25 * l}` },
  workshop: { name: 'Workshop', desc: l => `−${15 * l}% repairs · craft level cap ${l + 1}` },
  quarters: { name: 'Crew Quarters', desc: l => `Crew capacity ${2 + l}` },
  vault: { name: 'Vault', desc: l => `+${10 * l}% loot value` },
  nav: { name: 'Nav & Comms', desc: l => l >= 2 ? 'Candidate regions highlighted · streamer alert intel' : 'Region clue-match counts on the map' },
};
export const UPG_COST = [0, 150, 350, 700];
export const UPG_MAX = 3;

const NAMES = ['Juno', 'Kip', 'Mara', 'Tess', 'Ozzy', 'Bram', 'Nell', 'Vik', 'Lio', 'Pax', 'Remy', 'Sol', 'Wren', 'Zed', 'Ivo', 'Cass'];
const uid = () => Math.random().toString(36).slice(2, 8);

export function newCraft(type) { const t = CRAFT_TYPES[type]; return { id: uid(), type, lvl: 1, hp: t.hp }; }
export const craftMax = c => Math.round(CRAFT_TYPES[c.type].hp * (1 + 0.2 * (c.lvl - 1)));
export const craftSpeed = c => CRAFT_TYPES[c.type].speed * (1 + 0.05 * (c.lvl - 1));
export const craftCargo = c => CRAFT_TYPES[c.type].cargo + (c.lvl >= 3 ? 1 : 0);
const crewMul = m => 1 + 0.5 * (m.lvl - 1);

function recruitOffer() {
  const roles = Object.keys(CREW_ROLES);
  return { id: uid(), name: NAMES[Math.floor(Math.random() * NAMES.length)], role: roles[Math.floor(Math.random() * roles.length)], lvl: 1, craft: null };
}

export function newState() {
  const fleet = [newCraft('scout'), newCraft('cargo')];
  return {
    v: 2, coins: 500, rep: 0, day: 1, baseHp: 125, raids: 0,
    upg: { hangar: 1, engines: 1, armour: 1, defences: 0, workshop: 1, quarters: 1, vault: 0, nav: 1 },
    fleet,
    crew: [
      { id: uid(), name: 'Ada', role: 'pilot', lvl: 1, craft: fleet[0].id },
      { id: uid(), name: 'Rook', role: 'scout', lvl: 1, craft: fleet[1].id },
    ],
    offers: [recruitOffer(), recruitOffer()],
    streamers: [
      { id: 'pete', name: 'Pixel Pete', pers: 'Careless & chatty — mentions landmarks on stream', diff: 'Easy', region: 'red', def: 1, crates: 3, maxCrates: 4, value: 110, color: 0xffa940, clues: [], located: false, alert: 0 },
      { id: 'bandit', name: 'ByteBandit', pers: 'Clever & mobile — hides valuables, relocates after raids', diff: 'Medium', region: 'isles', def: 2, crates: 4, maxCrates: 5, value: 160, color: 0x3fe0c0, clues: [], located: false, alert: 0 },
      { id: 'grim', name: 'GrimByte', pers: 'Cautious & defensive — reveals little, fortifies fast', diff: 'Hard', region: 'ash', def: 3, crates: 5, maxCrates: 6, value: 240, color: 0x9a7bff, clues: [], located: false, alert: 0 },
    ],
    feed: [], shield: 50, scrap: 48,
    contracts: CONTRACTS.map(c => ({ id: c.id, done: false })),
  };
}
// Sky contracts (from the Skyfrontier prototype): one-off salvage missions, rewarded in coins + scrap
export const CONTRACTS = [
  { id: 'outpost', name: 'The Lost Outpost', desc: 'A signal is coming from a drifting platform beyond the cloud shelf. Scout the structure and salvage what you can.', region: 'ash', def: 1, crates: 3, coins: 200, color: 0x7aa0c8 },
  { id: 'convoy', name: 'Derelict Convoy', desc: 'A wrecked cargo convoy is snagged on a storm island. Its guard drones still work.', region: 'mist', def: 3, crates: 5, coins: 420, color: 0xc89a5a },
];
export function migrate(S) { if (S.shield == null) S.shield = 50; if (S.scrap == null) S.scrap = 48; if (!S.contracts) S.contracts = CONTRACTS.map(c => ({ id: c.id, done: false })); return S; }
export const shieldMax = S => 50 + 25 * S.upg.defences;
export const craftUpScrap = c => 10 * c.lvl;
export function contractTarget(S, id) { const c = CONTRACTS.find(x => x.id === id), st = S.contracts.find(x => x.id === id); return st && !st.done ? { ...c, contract: true, value: 0, name: c.name } : null; }
export function resolveContract(S, id, res) {
  const c = CONTRACTS.find(x => x.id === id), lines = [];
  res.crafts.forEach(r => { const f = S.fleet.find(x => x.id === r.id); f.hp = Math.max(0, Math.round(r.hp)); });
  const scrap = res.crates * 12 + (res.scrap || 0); S.scrap += scrap; if (scrap) lines.push(`+${scrap} scrap salvaged`);
  if (res.success && res.crates) { S.coins += c.coins; S.rep += 15; S.contracts.find(x => x.id === id).done = true; lines.push(`Contract complete: +${c.coins} coins`); log(S, `Contract "${c.name}" complete — +${c.coins} coins, +${scrap} scrap`, 'good'); }
  else { lines.push('Contract still open — try again'); log(S, `Contract "${c.name}" not completed`, 'warn'); }
  S.day++; S.streamers.forEach(x => { if (x.crates < x.maxCrates) x.crates++; });
  return { lines };
}

export function log(S, msg, kind = '') { S.feed.unshift({ msg, kind, day: S.day }); S.feed.length = Math.min(S.feed.length, 40); }

// ---------- derived stats ----------
export const maxOwned = S => 2 + S.upg.hangar;
export const launchSlots = S => Math.max(1, 1 + S.upg.hangar - (S.baseHp < 40 ? 1 : 0));
export const baseMax = S => 100 + 25 * S.upg.armour;
export const crewCap = S => 2 + S.upg.quarters;
export const hasRole = (S, role) => S.crew.filter(m => m.role === role);
const engDisc = S => { const e = hasRole(S, 'engineer'); return e.length ? 0.25 * Math.max(...e.map(crewMul)) : 0; };
export const upgCost = (S, k) => Math.round(UPG_COST[S.upg[k] + 1] * (1 - engDisc(S) * 0.4));
export const repairCost = (S, c) => Math.ceil((craftMax(c) - c.hp) * 0.9 * (1 - 0.15 * S.upg.workshop) * (1 - engDisc(S)));
export const craftUpCost = c => 140 * c.lvl;
export const baseRepairCost = S => Math.ceil((baseMax(S) - S.baseHp) * 2 * (1 - 0.15 * S.upg.workshop));
export const recruitCost = S => 150 + 60 * S.crew.length;
export const trainCost = m => 120 * m.lvl;

// ---------- actions (return string error or null) ----------
function spend(S, n) { if (S.coins < n) return `Need ${n} coins`; S.coins -= n; return null; }

export function buyUpgrade(S, k) {
  if (S.upg[k] >= UPG_MAX) return 'Max level';
  const e = spend(S, upgCost(S, k)); if (e) return e;
  S.upg[k]++; if (k === 'armour') S.baseHp += 25; if (k === 'defences') S.shield += 25;
  log(S, `Flying base upgraded: ${UPGRADES[k].name} → Lv ${S.upg[k]}`, 'good'); return null;
}
export function buyCraft(S, type) {
  if (S.fleet.length >= maxOwned(S)) return 'Hangar full — upgrade Hangar';
  const e = spend(S, CRAFT_TYPES[type].cost); if (e) return e;
  S.fleet.push(newCraft(type)); log(S, `New craft joined the fleet: ${CRAFT_TYPES[type].name} (${CRAFT_TYPES[type].role})`, 'good'); return null;
}
export function upgradeCraft(S, id) {
  const c = S.fleet.find(f => f.id === id); if (!c) return 'No craft';
  if (c.lvl >= S.upg.workshop + 1) return 'Upgrade Workshop first';
  if (S.scrap < craftUpScrap(c)) return `Need ${craftUpScrap(c)} scrap`;
  const e = spend(S, craftUpCost(c)); if (e) return e; S.scrap -= craftUpScrap(c);
  const frac = c.hp / craftMax(c); c.lvl++; c.hp = Math.round(craftMax(c) * frac);
  log(S, `${CRAFT_TYPES[c.type].name} refitted to Lv ${c.lvl}`, 'good'); return null;
}
export function repairCraft(S, id) {
  const c = S.fleet.find(f => f.id === id); const cost = repairCost(S, c); if (!cost) return 'Already repaired';
  const e = spend(S, cost); if (e) return e; c.hp = craftMax(c); log(S, `${CRAFT_TYPES[c.type].name} repaired in the workshop`); return null;
}
export function repairBase(S) {
  const cost = baseRepairCost(S); if (!cost) return 'Base intact';
  const e = spend(S, cost); if (e) return e; S.baseHp = baseMax(S); log(S, 'Flying base hull repaired'); return null;
}
export function recruit(S, offerId) {
  if (S.crew.length >= crewCap(S)) return 'Quarters full — upgrade Crew Quarters';
  const i = S.offers.findIndex(o => o.id === offerId); if (i < 0) return 'Gone';
  const e = spend(S, recruitCost(S)); if (e) return e;
  const m = S.offers[i]; S.crew.push(m); S.offers[i] = recruitOffer();
  log(S, `${m.name} the ${CREW_ROLES[m.role].name} joined the crew`, 'good'); return null;
}
export function train(S, id) {
  const m = S.crew.find(c => c.id === id); if (m.lvl >= 3) return 'Max level';
  const e = spend(S, trainCost(m)); if (e) return e; m.lvl++; log(S, `${m.name} trained to Lv ${m.lvl}`); return null;
}
export function assign(S, crewId, craftId) {
  const m = S.crew.find(c => c.id === crewId); if (!m) return;
  if (craftId) S.crew.forEach(o => { if (o.craft === craftId && o !== m) o.craft = null; });
  m.craft = craftId || null;
}

// ---------- investigation ----------
export function recordClue(S, sid, mark) {
  const s = S.streamers.find(x => x.id === sid);
  if (s.clues.includes(mark)) return false;
  s.clues.push(mark); log(S, `Clue recorded from ${s.name}'s stream: ${MARKS[mark]}`); return true;
}
export const candidates = s => REGIONS.filter(r => s.clues.every(c => r.marks.includes(c)));
export function pinRegion(S, sid, rid) {
  const s = S.streamers.find(x => x.id === sid);
  if (s.located) return 'Already located';
  if (s.clues.length < 2) return 'Record at least 2 clues first';
  if (s.region === rid) { s.located = true; log(S, `TARGET LOCATED: ${s.name} is in ${region(rid).name}!`, 'good'); return null; }
  s.alert = Math.min(3, s.alert + 1); log(S, `Scout flyover of ${region(rid).name} found nothing. ${s.name} grows suspicious.`, 'bad');
  return 'Wrong region — streamer alert increased';
}

// ---------- raid modifiers ----------
export function raidMods(S, craftIds, approach) {
  const crafts = craftIds.map(id => S.fleet.find(f => f.id === id));
  const crewOn = crafts.flatMap(c => S.crew.filter(m => m.craft === c.id));
  const best = role => { const l = crewOn.filter(m => m.role === role); return l.length ? Math.max(...l.map(crewMul)) : 0; };
  const types = new Set(crafts.map(c => c.type));
  return {
    speed: Math.min(...crafts.map(craftSpeed)) * (1 + 0.08 * S.upg.engines) * (1 + 0.12 * best('pilot')),
    time: 75 + 10 * S.upg.engines + (best('captain') ? 10 : 0),
    detect: (approach === 'stealth' ? 0.7 : 1) * (types.has('scout') ? 0.8 : 1) * (1 - 0.15 * best('scout')),
    alarmGain: (approach === 'stealth' ? 0.65 : approach === 'assault' ? 1.3 : 1) * (types.has('infil') ? 0.5 : 1) * (1 - 0.3 * Math.min(1, best('infiltrator'))),
    winch: (types.has('infil') ? 2 : 1) * (1 + 0.6 * best('infiltrator')),
    dmg: 1 - 0.06 * S.upg.armour,
    canFire: types.has('assault'), showRange: types.has('scout'), regen: types.has('support') ? 3 : 0,
    loot: (1 + 0.1 * S.upg.vault) * (1 + 0.15 * best('captain')) * (approach === 'assault' ? 0.9 : 1),
    distract: approach === 'distraction',
    craftDmg: id => { const ms = S.crew.filter(m => m.craft === id); let d = 1; ms.forEach(m => { if (m.role === 'pilot') d *= 1 - 0.1 * crewMul(m); if (m.role === 'defender') d *= 1 - 0.25 * crewMul(m); }); return d; },
  };
}

export function resolveRaid(S, sid, res) {
  const s = S.streamers.find(x => x.id === sid);
  const m = raidMods(S, res.crafts.map(c => c.id), res.approach);
  const lines = [];
  res.crafts.forEach(r => { const c = S.fleet.find(f => f.id === r.id); c.hp = Math.max(0, Math.round(r.hp)); });
  const eng = hasRole(S, 'engineer').filter(e => res.crafts.some(r => r.id === e.craft));
  if (eng.length) res.crafts.forEach(r => { const c = S.fleet.find(f => f.id === r.id); if (c.hp > 0) c.hp = Math.min(craftMax(c), c.hp + 15 * eng.length); });
  const value = Math.round(res.crates * s.value * m.loot);
  S.coins += value; s.crates = Math.max(0, s.crates - res.crates); S.raids++;
  if (res.scrap) { S.scrap += res.scrap; lines.push(`+${res.scrap} scrap from wrecked defences`); }
  if (res.success && res.crates) { S.rep += 10 * res.crates; lines.push(`+${value} coins from ${res.crates} crate${res.crates > 1 ? 's' : ''}`); log(S, `Raid on ${s.name} succeeded — ${res.crates} crates, +${value} coins`, 'good'); }
  else if (res.success) { lines.push('Fleet returned with no loot'); log(S, `Fleet returned from ${s.name}'s base empty-handed`); }
  else { S.rep = Math.max(0, S.rep - 5); lines.push(res.crates ? `Salvaged ${res.crates} crate(s): +${value} coins` : 'No loot recovered'); log(S, `Raid on ${s.name} failed: ${res.reason}`, 'bad'); }
  const downed = res.crafts.filter(r => r.hp <= 0).length; if (downed) lines.push(`${downed} craft downed — towed home, needs repair`);
  // streamer reactions (simulated behaviour)
  s.def = Math.min(5, s.def + (s.id === 'grim' ? 2 : 1)); s.alert = Math.min(3, s.alert + 1);
  log(S, `${s.name} reacts: defences strengthened to level ${s.def}`, 'warn');
  if (s.id === 'bandit' && res.crates) {
    const opts = REGIONS.filter(r => r.id !== s.region); s.region = opts[Math.floor(Math.random() * opts.length)].id;
    s.located = false; s.clues = []; log(S, 'ByteBandit packed up and relocated! New clues needed.', 'warn'); lines.push('ByteBandit relocated — investigate again');
  }
  if (res.crates && Math.random() < 0.35) {
    let dmg = Math.round(28 * (1 - 0.3 * S.upg.defences)); const absorbed = Math.min(S.shield, dmg); S.shield -= absorbed; dmg -= absorbed;
    S.baseHp = Math.max(5, S.baseHp - dmg); log(S, `${s.name} retaliated! Shield absorbed ${absorbed}, hull −${dmg}`, 'bad'); lines.push(`Retaliation strike: shield −${absorbed}, hull −${dmg}`);
  }
  // world advances a day
  S.day++; S.streamers.forEach(x => { if (x.crates < x.maxCrates) x.crates++; if (x !== s) x.alert = Math.max(0, x.alert - 1); });
  return { value, lines };
}
