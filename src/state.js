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
  falcon: { name: 'Falcon', role: 'Interceptor', hp: 70, speed: 1.45, cargo: 1, cost: 520, color: 0xff3a6a, desc: 'Fastest gunship. Twin cannons (FIRE).' },
  atlas: { name: 'Atlas', role: 'Heavy Hauler', hp: 170, speed: 0.7, cargo: 5, cost: 600, color: 0x8a9aa8, desc: 'Flying warehouse. Carries 5 crates.' },
  phantom: { name: 'Phantom', role: 'Stealth Bomber', hp: 90, speed: 1.1, cargo: 2, cost: 750, color: 0x4a3a7a, desc: 'Cloaked and armed: quiet approach + FIRE.' },
};
const TYPE_ABIL = { falcon: ['assault'], atlas: ['cargo'], phantom: ['infil', 'assault'] };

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
  defences: { name: 'Defences & Shield', desc: l => `${Math.min(8, 2 + 2 * l)} defence slots · shield ${50 + 25 * l}` },
  workshop: { name: 'Workshop', desc: l => `−${15 * l}% repairs · craft level cap ${l + 1}` },
  quarters: { name: 'Crew Quarters', desc: l => `Crew capacity ${2 + l}` },
  vault: { name: 'Vault', desc: l => `+${10 * l}% loot value` },
  nav: { name: 'Nav & Comms', desc: l => l >= 2 ? 'Candidate regions highlighted · target alert intel · steadier bearings' : 'Region clue-match counts · bearing accuracy +' },
};
export const UPG_COST = [0, 150, 350, 700];
export const UPG_MAX = 3;

const NAMES = ['Juno', 'Kip', 'Mara', 'Tess', 'Ozzy', 'Bram', 'Nell', 'Vik', 'Lio', 'Pax', 'Remy', 'Sol', 'Wren', 'Zed', 'Ivo', 'Cass'];
const uid = () => Math.random().toString(36).slice(2, 8);

// ---------- custom ship parts ----------
// every craft is built from 4 part slots + paint. Parts have levels 1-3 that scale their effect.
export const PARTS = {
  hull: {
    pod: { name: 'Shuttle pod', hp: 10, speed: 0.05, cost: 160 }, light: { name: 'Light frame', hp: -15, speed: 0.1, cost: 120 }, standard: { name: 'Standard hull', hp: 0, speed: 0, cost: 80 },
    heavy: { name: 'Heavy hull', hp: 40, speed: -0.1, cost: 220 }, airship: { name: 'Airship envelope', hp: 20, speed: -0.12, cargo: 1, cost: 200 },
    armoured: { name: 'Armoured hull', hp: 75, speed: -0.18, cost: 340 },
  },
  engine: {
    prop: { name: 'Propeller', speed: 0, cost: 60 }, jet: { name: 'Jet', speed: 0.15, cost: 180 },
    twin: { name: 'Twin jets', speed: 0.25, cost: 300 }, ion: { name: 'Ion drive', speed: 0.3, alarm: 0.85, cost: 420 },
  },
  wings: {
    short: { name: 'Stub wings', hp: 5, speed: -0.03, cost: 50 }, standard: { name: 'Standard wings', speed: 0, cost: 60 },
    long: { name: 'Glider wings', speed: 0.06, detect: 0.95, cost: 140 }, delta: { name: 'Delta wings', speed: 0.08, alarm: 0.9, cost: 220 },
  },
  module: {
    none: { name: 'Empty bay', cost: 0 }, cargo: { name: 'Cargo pod', cargo: 2, speed: -0.05, cost: 160, ability: 'cargo' },
    cannon: { name: 'Twin cannon', ability: 'assault', cost: 260 }, repair: { name: 'Repair drone', ability: 'support', cost: 240 },
    scanner: { name: 'Scanner dish', ability: 'scout', cost: 200 }, cloak: { name: 'Cloak fins', ability: 'infil', cost: 300 },
    plates: { name: 'Armour plates', hp: 35, speed: -0.06, cost: 150 },
  },
};
export const SLOTS = ['hull', 'engine', 'wings', 'module'];
export const PAINTS = [0x5fc8ff, 0xf2b84b, 0xa98bff, 0xff6a4d, 0x6dffa0, 0xffffff, 0x2a2f3a, 0xff5fb0, 0xffd24a, 0x3a7a4a];
export const DEFAULT_PARTS = {
  scout: { hull: 'pod', engine: 'jet', wings: 'short', module: 'scanner' }, cargo: { hull: 'airship', engine: 'prop', wings: 'short', module: 'cargo' },
  infil: { hull: 'pod', engine: 'ion', wings: 'delta', module: 'cloak' }, assault: { hull: 'heavy', engine: 'jet', wings: 'short', module: 'cannon' },
  support: { hull: 'pod', engine: 'jet', wings: 'short', module: 'repair' },
  falcon: { hull: 'light', engine: 'twin', wings: 'delta', module: 'cannon' }, atlas: { hull: 'armoured', engine: 'jet', wings: 'short', module: 'cargo' },
  phantom: { hull: 'standard', engine: 'ion', wings: 'delta', module: 'cloak' },
};
export function withParts(c) {
  if (!c.parts) { c.parts = { ...DEFAULT_PARTS[c.type] }; c.partLv = { hull: 1, engine: 1, wings: 1, module: 1 }; c.paint = CRAFT_TYPES[c.type].color; }
  return c;
}
const pmul = (c, slot) => 1 + 0.5 * ((c.partLv && c.partLv[slot]) || 1) - 0.5;
const partSum = (c, key) => SLOTS.reduce((a, sl) => { const p = PARTS[sl][withParts(c).parts[sl]]; return a + (p && p[key] ? p[key] * pmul(c, sl) : 0); }, 0);
export function newCraft(type) { const c = withParts({ id: uid(), type, lvl: 1, hp: 0 }); c.hp = craftMax(c); return c; }
export const craftMax = c => Math.max(20, Math.round((CRAFT_TYPES[c.type].hp + partSum(c, 'hp')) * (1 + 0.2 * (c.lvl - 1))));
export const craftSpeed = c => Math.max(0.4, (CRAFT_TYPES[c.type].speed + partSum(c, 'speed')) * (1 + 0.05 * (c.lvl - 1)));
export const craftCargo = c => Math.max(1, Math.round(CRAFT_TYPES[c.type].cargo - (DEFAULT_PARTS[c.type].module === 'cargo' ? 2 : 0) - (DEFAULT_PARTS[c.type].hull === 'airship' ? 1 : 0) + partSum(c, 'cargo')) + (c.lvl >= 3 ? 1 : 0));
export const craftAbilities = c => { const a = new Set([c.type, ...(TYPE_ABIL[c.type] || [])]); const m = PARTS.module[withParts(c).parts.module]; if (m.ability) a.add(m.ability); return a; };
const partMulProd = (c, key) => SLOTS.reduce((a, sl) => { const p = PARTS[sl][withParts(c).parts[sl]]; return p && p[key] ? a * Math.pow(p[key], pmul(c, sl)) : a; }, 1);
export const partUpCost = (c, slot) => ({ coins: 80 * c.partLv[slot], scrap: 8 * c.partLv[slot] });
export function swapPart(S, id, slot, key) {
  const c = withParts(S.fleet.find(f => f.id === id)); if (c.parts[slot] === key) return 'Already fitted';
  const e = spend(S, PARTS[slot][key].cost); if (e) return e;
  const frac = c.hp / craftMax(c); c.parts[slot] = key; c.partLv[slot] = 1; c.hp = Math.round(craftMax(c) * frac);
  log(S, `${CRAFT_TYPES[c.type].name} fitted with ${PARTS[slot][key].name}`); return null;
}
export function upgradePart(S, id, slot) {
  const c = withParts(S.fleet.find(f => f.id === id)); if (c.partLv[slot] >= 3) return 'Part maxed';
  if (c.parts[slot] === 'none') return 'Fit a module first';
  const k = partUpCost(c, slot); if (S.scrap < k.scrap) return `Need ${k.scrap} scrap`;
  const e = spend(S, k.coins); if (e) return e; S.scrap -= k.scrap;
  const frac = c.hp / craftMax(c); c.partLv[slot]++; c.hp = Math.round(craftMax(c) * frac);
  log(S, `${PARTS[slot][c.parts[slot]].name} on ${CRAFT_TYPES[c.type].name} upgraded to Lv ${c.partLv[slot]}`, 'good'); return null;
}
export function paintCraft(S, id, col) { const c = withParts(S.fleet.find(f => f.id === id)); c.paint = col; return null; }

// ---------- mothership design (the crew's flying base is a custom-built ship) ----------
export const MSHIPS = {
  cruiser: { name: 'Sky Cruiser', desc: '+10% fleet speed', cost: 300 },
  carrier: { name: 'Carrier', desc: '+1 launch slot', cost: 450 },
  fortress: { name: 'Fortress', desc: '+50 max hull', cost: 400 },
};
export const SUITS = [0xff6a2a, 0x2a6aff, 0x2ad07a, 0xe03a3a, 0xf2c24b, 0x8a4aff, 0xf0f0f0, 0x2a2f38, 0xff4aa8, 0x4ad8ff];
export const MS_PAINTS = [0x4a5058, 0xd8dce2, 0x6a7a90, 0x3a4a5e, 0xd8dce2, 0x8a3a2a, 0x2a5a3a, 0x4a3a6a, 0xc89a4a, 0x1e2228];
export const MS_TRIMS = [0x6ad8ff, 0xffd24a, 0x9ef06c, 0xff5a4a, 0xffffff, 0xb48cff];
export function setMship(S, key, val) {
  if (key === 'hull') { if (S.mship.hull === val) return 'Already this design'; const e = spend(S, MSHIPS[val].cost); if (e) return e; const was = S.mship.hull; S.mship.hull = val; if (was === 'fortress') S.baseHp = Math.min(S.baseHp, baseMax(S)); log(S, `Mothership rebuilt as a ${MSHIPS[val].name}`, 'good'); return null; }
  S.mship[key] = val; return null;
}

// ---------- markets, stolen goods, heat & fuel ----------
export const GOODS = {
  fuel: { name: 'Fuel cells', legal: true, base: 22 }, alloy: { name: 'Sky alloy', legal: true, base: 48 }, rations: { name: 'Rations', legal: true, base: 16 }, tech: { name: 'Circuit boards', legal: true, base: 75 },
  relic: { name: 'Stolen relics', legal: false, base: 170 }, chips: { name: 'Hot data chips', legal: false, base: 125 }, gems: { name: 'Sky gems', legal: false, base: 230 }, contra: { name: 'Contraband crates', legal: false, base: 95 },
};
export const BLACK_ITEMS = {
  jammer: { name: 'Signal jammer', desc: 'Next raid: −40% alarm gain', cost: 260 }, overclock: { name: 'Overclock chip', desc: 'Next raid: +20% fleet speed', cost: 220 },
  transponder: { name: 'Forged transponder', desc: 'Instantly −40 heat', cost: 300 },
};
const hashS = k => [...k].reduce((a, c) => a + c.charCodeAt(0) * 7, 0);
export const priceMul = (S, k) => { const v = Math.sin(S.day * 12.9898 + hashS(k)) * 43758.5453; return 0.75 + 0.5 * (v - Math.floor(v)); };
export const buyPrice = (S, k) => Math.round(GOODS[k].base * priceMul(S, k) * (GOODS[k].legal ? 1.1 : 1.3));
export const sellPrice = (S, k) => Math.round(GOODS[k].base * priceMul(S, k) * (GOODS[k].legal ? 0.85 : 1));
export function trade(S, k, side, black) {
  const g = GOODS[k]; S.inv[k] = S.inv[k] || 0;
  if (!g.legal && !black) return 'Legal traders won\'t touch stolen goods — try the Black Market';
  if (side === 'buy') { const e = spend(S, buyPrice(S, k)); if (e) return e; S.inv[k]++; return null; }
  if (S.inv[k] <= 0) return `No ${g.name} in the hold`;
  S.inv[k]--; S.coins += sellPrice(S, k); if (!g.legal) S.heat = Math.min(100, S.heat + 6); return null;
}
export function buyBlack(S, k) {
  const it = BLACK_ITEMS[k], e = spend(S, it.cost); if (e) return e;
  if (k === 'transponder') S.heat = Math.max(0, S.heat - 40); else S.boosts[k] = 1;
  log(S, `Bought ${it.name} on the Black Market`, 'warn'); return null;
}
export const stolenCount = S => Object.keys(GOODS).filter(k => !GOODS[k].legal).reduce((a, k) => a + (S.inv[k] || 0), 0);
function newDay(S) {
  S.day++; S.heat = Math.max(0, S.heat - 10);
  if (S.heat > 45 && Math.random() < (S.heat - 35) / 100) {
    const fine = Math.min(450, Math.round(S.coins * 0.2)); S.coins -= fine; const n = stolenCount(S);
    Object.keys(GOODS).forEach(k => { if (!GOODS[k].legal) S.inv[k] = 0; }); S.heat = Math.max(0, S.heat - 35);
    log(S, `SKY PATROL INSPECTION! Fined ${fine} coins${n ? `, ${n} stolen goods confiscated` : ''}`, 'bad');
  }
  if (S.day % 3 === 0) S.mercs = [mercOffer(), mercOffer(), mercOffer()];
  if (Math.random() < 0.15) { const threat = 3 + Math.floor(Math.random() * 10), dp = defPower(S);
    if (dp >= threat) { S.scrap += 20; log(S, `Sky pirates ambushed the mothership — your defences (power ${dp}) drove them off! +20 scrap`, 'good'); }
    else { let dmg = 12 + (threat - dp) * 3; const ab = Math.min(S.shield, dmg); S.shield -= ab; dmg -= ab; S.baseHp = Math.max(5, S.baseHp - dmg); const loss = Math.round(S.coins * 0.08); S.coins -= loss;
      log(S, `Sky pirates ambushed the mothership! Defence power ${dp} vs threat ${threat}: shield −${ab}, hull −${dmg}, −${loss} coins. Install more defences.`, 'bad'); } }
}
export const fuelNeed = n => n;

// ---------- ship defences (placed in deck slots) ----------
export const DEFENCES = {
  flak: { name: 'Flak turret', power: 2, cost: 200 }, laser: { name: 'Laser turret', power: 3, cost: 340 }, missile: { name: 'Missile pod', power: 4, cost: 480 },
  pdrone: { name: 'Point-defence drone', power: 2, shield: 10, cost: 260 }, shieldgen: { name: 'Shield emitter', power: 1, shield: 25, cost: 300 },
};
export const defSlots = S => Math.min(8, 2 + 2 * S.upg.defences);
export const defPower = S => (S.defs || []).reduce((a, k) => a + (k ? DEFENCES[k].power : 0), 0);
export function placeDef(S, i, k) {
  if (i >= defSlots(S)) return 'Slot locked — upgrade Defences';
  if (!k) { S.defs[i] = null; S.shield = Math.min(S.shield, shieldMax(S)); return null; }
  if (S.defs[i] === k) return 'Already fitted'; const e = spend(S, DEFENCES[k].cost); if (e) return e;
  S.defs[i] = k; log(S, `Installed a ${DEFENCES[k].name} on the mothership`, 'good'); return null;
}

// ---------- crashed ships (salvage sites) ----------
const WRECK_KINDS = ['freighter', 'cruiser', 'liner', 'gunship', 'tanker'], WRECK_NAMES = ['Kestrel', 'Old Vane', 'Morrow', 'Ninth Lantern', 'Gale Whisper', 'Brass Heron', 'Halcyon', 'Rook-IV'];
export function makeWreck() { const r = REGIONS[Math.floor(Math.random() * REGIONS.length)], def = Math.floor(Math.random() * 3);
  return { id: uid(), name: `Crashed ${WRECK_KINDS[Math.floor(Math.random() * WRECK_KINDS.length)]} "${WRECK_NAMES[Math.floor(Math.random() * WRECK_NAMES.length)]}"`, region: r.id, def, crates: 3 + Math.floor(Math.random() * 4), color: 0x8a8f98 }; }
export function wreckTarget(S, id) { const w = S.wrecks.find(x => x.id === id); return w ? { ...w, wreck: true, value: 0, desc: `A downed ship on ${region(w.region).name}. Salvage its cargo before scavengers strip it.` } : null; }
export function resolveWreck(S, id, res) {
  const w = S.wrecks.find(x => x.id === id), lines = [];
  res.crafts.forEach(r => { const f = S.fleet.find(x => x.id === r.id); f.hp = Math.max(0, Math.round(r.hp)); });
  const scrap = res.crates * 10 + (res.scrap || 0); S.scrap += scrap; if (scrap) lines.push(`+${scrap} scrap salvaged`);
  const got = {}; for (let i = 0; i < res.crates; i++) { const k = ['alloy', 'tech', 'fuel', 'relic', 'alloy'][Math.floor(Math.random() * 5)]; S.inv[k] = (S.inv[k] || 0) + 1; got[k] = (got[k] || 0) + 1; }
  if (res.crates) lines.push('Recovered: ' + Object.entries(got).map(([k, n]) => `${n}× ${GOODS[k].name}`).join(', '));
  if (res.success && res.crates) { S.wrecks = S.wrecks.filter(x => x !== w); S.wrecks.push(makeWreck()); log(S, `Salvaged ${w.name} — ${res.crates} crates`, 'good'); lines.push('Wreck stripped. A new crash site has been reported.'); }
  else log(S, `Salvage of ${w.name} incomplete`, 'warn');
  S.boosts = {}; tickMercs(S); newDay(S); return { lines };
}

// ---------- hire hall (mercenaries) ----------
const MERC_NAMES = ['Vex', 'Kaito', 'Brann', 'Sable', 'Juno-9', 'Rhett', 'Ione', 'Dax', 'Mox', 'Talia'];
function mercOffer() { const roles = Object.keys(CREW_ROLES), lvl = Math.random() < 0.4 ? 3 : 2; return { id: uid(), name: MERC_NAMES[Math.floor(Math.random() * MERC_NAMES.length)], role: roles[Math.floor(Math.random() * roles.length)], lvl, craft: null, merc: true, raidsLeft: 2, fee: 130 * lvl }; }
export function hireMerc(S, id) {
  if (S.crew.filter(m => m.merc).length >= 2) return 'Max 2 mercenaries at a time';
  const i = S.mercs.findIndex(m => m.id === id); if (i < 0) return 'Gone'; const m = S.mercs[i];
  const e = spend(S, m.fee); if (e) return e; S.crew.push({ ...m }); S.mercs.splice(i, 1);
  log(S, `Hired ${m.name}, a Lv ${m.lvl} ${CREW_ROLES[m.role].name}, for 2 raids`, 'good'); return null;
}
function tickMercs(S) { S.crew.forEach(m => { if (m.merc) m.raidsLeft--; }); S.crew.filter(m => m.merc && m.raidsLeft <= 0).forEach(m => log(S, `${m.name}'s contract ended — they left the ship`)); S.crew = S.crew.filter(m => !m.merc || m.raidsLeft > 0); }

// ---------- flying base interior ----------
export const ROOMS = {
  bridge: { name: 'Command Bridge', upg: 'nav' }, hangarbay: { name: 'Hangar Bay', upg: 'hangar' }, workshop: { name: 'Workshop', upg: 'workshop' },
  engine: { name: 'Engine Room', upg: 'engines' }, quarters: { name: 'Crew Quarters', upg: 'quarters' }, vault: { name: 'Vault', upg: 'vault' }, armoury: { name: 'Armoury', upg: 'defences' },
};
export const DECOR = {
  plant: { name: 'Potted fern', cost: 40 }, lamp: { name: 'Lantern', cost: 50 }, rug: { name: 'Woven rug', cost: 60 }, crates: { name: 'Supply crates', cost: 40 },
  arcade: { name: 'Arcade cabinet', cost: 180 }, aquarium: { name: 'Aquarium', cost: 220 }, trophy: { name: 'Trophy case', cost: 200 },
  banner: { name: 'Crew banner', cost: 90 }, maptable: { name: 'Map table', cost: 150 }, bunk: { name: 'Bunk bed', cost: 110 }, globe: { name: 'Sky globe', cost: 160 },
};
export const morale = S => Object.values(S.decor || {}).flat().filter(Boolean).length;
export function placeDecor(S, room, slot, key) {
  if (!key) { S.decor[room][slot] = null; return null; }
  if (S.decor[room][slot] === key) return 'Already placed';
  const e = spend(S, DECOR[key].cost); if (e) return e; S.decor[room][slot] = key;
  log(S, `Placed ${DECOR[key].name} in the ${ROOMS[room].name} (+morale)`); return null;
}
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
      { id: 'pete', name: 'Rustbucket Crew', pers: 'Loud, sloppy radio — strong signal that leaks landmarks', bearings: [], diff: 'Easy', region: 'red', def: 1, crates: 3, maxCrates: 4, value: 110, color: 0xffa940, clues: [], located: false, alert: 0 },
      { id: 'bandit', name: 'Byte Bandits', pers: 'Frequency-hoppers — drifting signal, hide loot, relocate after raids', bearings: [], diff: 'Medium', region: 'isles', def: 2, crates: 4, maxCrates: 5, value: 160, color: 0x3fe0c0, clues: [], located: false, alert: 0 },
      { id: 'grim', name: 'Grim Syndicate', pers: 'Encrypted, weak signal — hard to trace, fortifies fast', bearings: [], diff: 'Hard', region: 'ash', def: 3, crates: 5, maxCrates: 6, value: 240, color: 0x9a7bff, clues: [], located: false, alert: 0 },
    ],
    defs: Array(8).fill(null), wrecks: [makeWreck(), makeWreck()],
    inv: { fuel: 8 }, heat: 0, boosts: {}, mercs: [mercOffer(), mercOffer(), mercOffer()],
    suit: 0xff6a2a, feed: [], shield: 50, scrap: 48, mship: { hull: 'cruiser', paint: 0x4a5058, trim: 0x6ad8ff }, podMig: true, decor: Object.fromEntries(Object.keys(ROOMS).map(k => [k, [null, null, null]])),
    contracts: CONTRACTS.map(c => ({ id: c.id, done: false })),
  };
}
// Sky contracts (from the Skyfrontier prototype): one-off salvage missions, rewarded in coins + scrap
export const CONTRACTS = [
  { id: 'outpost', name: 'The Lost Outpost', desc: 'A signal is coming from a drifting platform beyond the cloud shelf. Scout the structure and salvage what you can.', region: 'ash', def: 1, crates: 3, coins: 200, color: 0x7aa0c8 },
  { id: 'convoy', name: 'Derelict Convoy', desc: 'A wrecked cargo convoy is snagged on a storm island. Its guard drones still work.', region: 'mist', def: 3, crates: 5, coins: 420, color: 0xc89a5a },
];
export function migrate(S) { if (!S.quests) S.quests = []; if (!S.qoffers) S.qoffers = {}; if (!S.caches) S.caches = {}; if (!S.qdone) S.qdone = 0; if (!S.pos) S.pos = { x: 0, z: 0, yaw: 0 }; if (!S.salvaged) S.salvaged = {}; if (S.course === undefined) S.course = null; if (S.suit == null) S.suit = 0xff6a2a; if (!S.podMig) { S.podMig = true; (S.fleet || []).forEach(c => { if (c.parts && (c.parts.hull === 'light' || c.parts.hull === 'standard')) c.parts.hull = 'pod'; }); if (S.mship) S.mship.paint = 0x4a5058; } if (!S.defs) S.defs = Array(8).fill(null); if (!S.wrecks) S.wrecks = [makeWreck(), makeWreck()]; if (!S.inv) S.inv = { fuel: 8 }; if (S.heat == null) S.heat = 0; if (!S.boosts) S.boosts = {}; if (!S.mercs) S.mercs = [mercOffer(), mercOffer(), mercOffer()]; const NM = { pete: ['Rustbucket Crew', 'Loud, sloppy radio — strong signal that leaks landmarks'], bandit: ['Byte Bandits', 'Frequency-hoppers — drifting signal, hide loot, relocate after raids'], grim: ['Grim Syndicate', 'Encrypted, weak signal — hard to trace, fortifies fast'] };
  S.streamers.forEach(x => { if (NM[x.id]) [x.name, x.pers] = NM[x.id]; if (!x.bearings) x.bearings = []; }); if (!S.mship) S.mship = { hull: 'cruiser', paint: 0x4a5058, trim: 0x6ad8ff }; S.fleet.forEach(withParts); if (!S.decor) S.decor = Object.fromEntries(Object.keys(ROOMS).map(k => [k, [null, null, null]])); if (S.shield == null) S.shield = 50; if (S.scrap == null) S.scrap = 48; if (!S.contracts) S.contracts = CONTRACTS.map(c => ({ id: c.id, done: false })); return S; }
export const shieldMax = S => 50 + 25 * S.upg.defences + (S.defs || []).reduce((a, k) => a + (k && DEFENCES[k].shield || 0), 0);
export const craftUpScrap = c => 10 * c.lvl;
export function contractTarget(S, id) { const c = CONTRACTS.find(x => x.id === id), st = S.contracts.find(x => x.id === id); return st && !st.done ? { ...c, contract: true, value: 0, name: c.name } : null; }
export function resolveContract(S, id, res) {
  const c = CONTRACTS.find(x => x.id === id), lines = [];
  res.crafts.forEach(r => { const f = S.fleet.find(x => x.id === r.id); f.hp = Math.max(0, Math.round(r.hp)); });
  const scrap = res.crates * 12 + (res.scrap || 0); S.scrap += scrap; if (scrap) lines.push(`+${scrap} scrap salvaged`);
  if (res.success && res.crates) { S.coins += c.coins; S.rep += 15; S.contracts.find(x => x.id === id).done = true; lines.push(`Contract complete: +${c.coins} coins`); log(S, `Contract "${c.name}" complete — +${c.coins} coins, +${scrap} scrap`, 'good'); }
  else { lines.push('Contract still open — try again'); log(S, `Contract "${c.name}" not completed`, 'warn'); }
  if (res.success && res.crates) { S.inv.alloy = (S.inv.alloy || 0) + 2; S.inv.tech = (S.inv.tech || 0) + 1; lines.push('Salvaged legal goods: 2× Sky alloy, 1× Circuit boards'); }
  S.boosts = {}; tickMercs(S); newDay(S); S.streamers.forEach(x => { if (x.crates < x.maxCrates) x.crates++; });
  return { lines };
}

export function log(S, msg, kind = '') { S.feed.unshift({ msg, kind, day: S.day }); S.feed.length = Math.min(S.feed.length, 40); }

// ---------- derived stats ----------
export const maxOwned = S => 2 + S.upg.hangar;
export const launchSlots = S => Math.max(1, 1 + S.upg.hangar + (S.mship && S.mship.hull === 'carrier' ? 1 : 0) - (S.baseHp < 40 ? 1 : 0));
export const baseMax = S => 100 + 25 * S.upg.armour + (S.mship && S.mship.hull === 'fortress' ? 50 : 0);
export const crewCap = S => 2 + S.upg.quarters;
const ownCrew = S => S.crew.filter(m => !m.merc).length;
export const hasRole = (S, role) => S.crew.filter(m => m.role === role);
const engDisc = S => { const e = hasRole(S, 'engineer'); return e.length ? 0.25 * Math.max(...e.map(crewMul)) : 0; };
export const upgCost = (S, k) => Math.round(UPG_COST[S.upg[k] + 1] * (1 - engDisc(S) * 0.4));
export const repairCost = (S, c) => Math.ceil((craftMax(c) - c.hp) * 0.9 * (1 - 0.15 * S.upg.workshop) * (1 - engDisc(S)));
export const craftUpCost = c => 140 * c.lvl;
export const baseRepairCost = S => Math.ceil((baseMax(S) - S.baseHp) * 2 * (1 - 0.15 * S.upg.workshop));
export const recruitCost = S => 150 + 60 * ownCrew(S);
export const trainCost = m => 120 * m.lvl;

// ---------- actions (return string error or null) ----------
function spend(S, n) { if (S.coins < n) return `Need ${n} coins`; S.coins -= n; return null; }

export function buyUpgrade(S, k) {
  if (S.upg[k] >= UPG_MAX) return 'Max level';
  const e = spend(S, upgCost(S, k)); if (e) return e;
  S.upg[k]++; if (k === 'armour') S.baseHp += 25; if (k === 'defences') S.shield += 25;
  log(S, `Mothership upgraded: ${UPGRADES[k].name} → Lv ${S.upg[k]}`, 'good'); return null;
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
  const e = spend(S, cost); if (e) return e; S.baseHp = baseMax(S); log(S, 'Mothership hull repaired'); return null;
}
export function recruit(S, offerId) {
  if (ownCrew(S) >= crewCap(S)) return 'Quarters full — upgrade Crew Quarters';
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
  s.clues.push(mark); log(S, `Decoded from ${s.name}'s signal: ${MARKS[mark]}`); return true;
}
// ---------- signal tracing: scan stations on the map edge give compass bearings ----------
export const STATIONS = [{ id: 'n', name: 'North relay', x: 170, y: 8 }, { id: 'w', name: 'West relay', x: 8, y: 125 }, { id: 'e', name: 'East relay', x: 332, y: 125 }, { id: 's', name: 'South relay', x: 170, y: 244 }];
export function takeBearing(S, sid, stid) {
  const s = S.streamers.find(x => x.id === sid); s.bearings = s.bearings || [];
  if (s.located) return 'Already located';
  if (s.bearings.some(b => b.st === stid)) return 'Bearing already taken from this relay';
  const st = STATIONS.find(x => x.id === stid), r = region(s.region);
  const noise = { Easy: 0.06, Medium: 0.13, Hard: 0.22 }[s.diff] * (1 - 0.22 * (S.upg.nav - 1));
  s.bearings.push({ st: stid, ang: Math.atan2(r.y - st.y, r.x - st.x) + (Math.random() * 2 - 1) * noise });
  log(S, `${st.name} took a bearing on ${s.name}'s signal`); return null;
}
export function decodeClue(S, sid) {
  const s = S.streamers.find(x => x.id === sid), left = region(s.region).marks.filter(m => !s.clues.includes(m));
  if (!left.length) return null; const m = left[Math.floor(Math.random() * left.length)]; recordClue(S, sid, m); return m;
}
export const candidates = s => REGIONS.filter(r => s.clues.every(c => r.marks.includes(c)));
export function pinRegion(S, sid, rid) {
  const s = S.streamers.find(x => x.id === sid);
  if (s.located) return 'Already located';
  if (s.clues.length + (s.bearings || []).length < 3) return 'Need 3 pieces of evidence: decoded clues + bearings';
  if (s.region === rid) { s.located = true; log(S, `TARGET LOCATED: ${s.name} is in ${region(rid).name}!`, 'good'); return null; }
  s.alert = Math.min(3, s.alert + 1); log(S, `Scout flyover of ${region(rid).name} found nothing. ${s.name} grows suspicious.`, 'bad');
  return 'Wrong region — target alert increased';
}

// ---------- raid modifiers ----------
export function raidMods(S, craftIds, approach) {
  const crafts = craftIds.map(id => S.fleet.find(f => f.id === id));
  const crewOn = crafts.flatMap(c => S.crew.filter(m => m.craft === c.id));
  const best = role => { const l = crewOn.filter(m => m.role === role); return l.length ? Math.max(...l.map(crewMul)) : 0; };
  const types = new Set(crafts.flatMap(c => [...craftAbilities(c)]));
  const pm = key => crafts.reduce((a, c) => a * partMulProd(c, key), 1);
  return {
    speed: Math.min(...crafts.map(craftSpeed)) * (1 + 0.08 * S.upg.engines) * (S.mship && S.mship.hull === 'cruiser' ? 1.1 : 1) * (1 + 0.12 * best('pilot')),
    time: 75 + 10 * S.upg.engines + (best('captain') ? 10 : 0),
    detect: (approach === 'stealth' ? 0.7 : 1) * (types.has('scout') ? 0.8 : 1) * (1 - 0.15 * best('scout')) * pm('detect'),
    alarmGain: (approach === 'stealth' ? 0.65 : approach === 'assault' ? 1.3 : 1) * (types.has('infil') ? 0.5 : 1) * (1 - 0.3 * Math.min(1, best('infiltrator'))) * pm('alarm'),
    winch: (types.has('infil') ? 2 : 1) * (1 + 0.6 * best('infiltrator')),
    dmg: 1 - 0.06 * S.upg.armour,
    canFire: types.has('assault'), showRange: types.has('scout'), regen: types.has('support') ? 3 : 0,
    loot: (1 + 0.1 * S.upg.vault) * (1 + 0.15 * best('captain')) * (1 + 0.02 * morale(S)) * (approach === 'assault' ? 0.9 : 1),
    distract: approach === 'distraction', boostJam: !!(S.boosts && S.boosts.jammer), boostOc: !!(S.boosts && S.boosts.overclock),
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
  const value = Math.round(res.crates * s.value * m.loot * 0.45);
  S.coins += value; s.crates = Math.max(0, s.crates - res.crates); S.raids++;
  if (res.scrap) { S.scrap += res.scrap; lines.push(`+${res.scrap} scrap from wrecked defences`); }
  if (res.crates) { const pool = s.id === 'grim' ? ['gems', 'relic', 'gems', 'chips'] : s.id === 'bandit' ? ['chips', 'relic', 'contra'] : ['contra', 'chips', 'relic'], got = {};
    for (let i = 0; i < res.crates; i++) { const k = pool[Math.floor(Math.random() * pool.length)]; S.inv[k] = (S.inv[k] || 0) + 1; got[k] = (got[k] || 0) + 1; }
    lines.push('Stolen goods: ' + Object.entries(got).map(([k, n]) => `${n}× ${GOODS[k].name}`).join(', ') + ' (sell on the Black Market)'); }
  S.heat = Math.min(100, S.heat + 8 + 2 * res.crates); S.boosts = {}; tickMercs(S);
  if (res.success && res.crates) { S.rep += 10 * res.crates; lines.push(`+${value} coins from ${res.crates} crate${res.crates > 1 ? 's' : ''}`); log(S, `Raid on ${s.name} succeeded — ${res.crates} crates, +${value} coins`, 'good'); }
  else if (res.success) { lines.push('Fleet returned with no loot'); log(S, `Fleet returned from ${s.name}'s base empty-handed`); }
  else { S.rep = Math.max(0, S.rep - 5); lines.push(res.crates ? `Salvaged ${res.crates} crate(s): +${value} coins` : 'No loot recovered'); log(S, `Raid on ${s.name} failed: ${res.reason}`, 'bad'); }
  const downed = res.crafts.filter(r => r.hp <= 0).length; if (downed) lines.push(`${downed} craft downed — towed home, needs repair`);
  // rival crew reactions (simulated behaviour)
  s.def = Math.min(5, s.def + (s.id === 'grim' ? 2 : 1)); s.alert = Math.min(3, s.alert + 1);
  log(S, `${s.name} reacts: defences strengthened to level ${s.def}`, 'warn');
  if (s.id === 'bandit' && res.crates) {
    const opts = REGIONS.filter(r => r.id !== s.region); s.region = opts[Math.floor(Math.random() * opts.length)].id;
    s.located = false; s.clues = []; s.bearings = []; log(S, 'The Byte Bandits relocated! Their signal moved — trace it again.', 'warn'); lines.push('Byte Bandits relocated — trace their signal again');
  }
  const dp = defPower(S);
  if (res.crates && Math.random() < 0.35 * (1 - Math.min(0.7, dp * 0.05))) {
    let dmg = Math.round(28 * (1 - Math.min(0.8, dp * 0.06))); const absorbed = Math.min(S.shield, dmg); S.shield -= absorbed; dmg -= absorbed;
    S.baseHp = Math.max(5, S.baseHp - dmg); log(S, `${s.name} retaliated! Shield absorbed ${absorbed}, hull −${dmg}`, 'bad'); lines.push(`Retaliation strike: shield −${absorbed}, hull −${dmg}`);
  }
  // world advances a day
  newDay(S); S.streamers.forEach(x => { if (x.crates < x.maxCrates) x.crates++; if (x !== s) x.alert = Math.max(0, x.alert - 1); });
  return { value, lines };
}

export { newDay };

// ---------------- open world: settlers, quests, data caches ----------------
export const SETTLERS = {
  frost: { name: 'Ysolde', role: 'ice-cutter', suit: 0x9fd0ff, hi: 'Cold up here, captain. Colder still without supplies.' },
  mist: { name: 'Brannoc', role: 'gorge pilot', suit: 0x3aa88a, hi: 'The mist hides a lot. Ships, mostly. Some still have cargo.' },
  red: { name: 'Odell', role: 'skyfarmer', suit: 0xd09a3a, hi: 'Harvest is in, but the raiders keep taking the profits.' },
  isles: { name: 'Mara', role: 'lighthouse keeper', suit: 0x3a7ad8, hi: 'My lamp sees every ship in these skies. Yours too.' },
  ash: { name: 'Cinder', role: 'scavenger', suit: 0x8a5a4a, hi: 'Everything in the Ruins is for sale. Including the truth.' },
  glim: { name: 'Fen', role: 'warden', suit: 0x5ab84a, hi: 'Walk softly. The woods remember every footstep.' },
};
export const CACHES = REGIONS.flatMap(r => [0, 1, 2].map(i => `${r.id}:c${i}`));
const LORE = ['Log 1: the islands rose the day the old ground burned.', 'Log 2: the relays were built to find each other, not us.', 'Log 3: GrimByte once flew for the Sky Market guard.', 'Log 4: there is no bottom below the clouds. We checked.', 'Log 5: Frostfang ice never melts — it hums at night.', 'Log 6: every signal leaks a little of where it came from.', 'Log 7: the first mothership was a cargo hauler with ideas.', 'Log 8: Black Market prices rise when the moon is full.', 'Log 9: ByteBandit has never been caught twice in one place.', 'Log 10: the Glimmer crystals store sunlight for years.', 'Log 11: Ashen Ruins were a city. The tower was its clock.', 'Log 12: pilots say the Sunken Isles were once underwater.', 'Log 13: Redfield wheat is grown upside down, roots in the sky.', 'Log 14: the mist in the gorge is warm. Nobody knows why.', 'Log 15: crashed ships call out for nine days, then go quiet.', 'Log 16: a jumpsuit colour is a crew’s promise to each other.', 'Log 17: somewhere there is a seventh island no map shows.', 'Log 18: whoever reads all of these: the sky is yours.'];
export const cacheLore = n => LORE[Math.max(0, Math.min(LORE.length, n) - 1)];
const rng = seed => { let s = Math.abs(Math.floor(seed)) % 2147483646 + 1; return () => (s = s * 16807 % 2147483647) / 2147483647; };
const qLvl = S => 1 + Math.min(6, Math.floor(S.rep / 120));
export function questOffer(S, rid) {
  const o = S.qoffers[rid]; if (o && o.day === S.day) return o.taken ? null : o.q;
  const rnd = rng(S.day * 977 + hashS(rid) * 131 + (S.qdone || 0) * 7), pick = a => a[Math.floor(rnd() * a.length)], lv = qLvl(S);
  const tgt = pick(REGIONS.filter(r => r.id !== rid)), types = ['courier', 'fetch', 'salvage', 'survey', 'bounty']; if (S.wrecks.length) types.push('rescue', 'rescue');
  const q = { id: uid(), type: pick(types), giver: rid, target: tgt.id, prog: 0, stage: 0 };
  if (q.type === 'courier') q.parcel = pick(['medical crates', 'a sealed letter', 'seed vaults', 'spare reactor coils', 'a music box']);
  if (q.type === 'fetch') { q.good = pick(['fuel', 'alloy', 'rations', 'tech']); q.n = 2 + Math.floor(rnd() * 2) + Math.floor(lv / 3); q.target = rid; }
  if (q.type === 'salvage') q.n = 2 + Math.floor(rnd() * 2);
  if (q.type === 'survey') q.mark = Math.floor(rnd() * 3);
  if (q.type === 'bounty') { const s = pick(S.streamers); q.sid = s.id; q.sname = s.name; q.target = s.region; }
  if (q.type === 'rescue') { const w = pick(S.wrecks); q.wid = w.id; q.wname = w.name; q.target = 'w:' + w.id; }
  const g = region(rid), t = region(q.target) || tgt, dist = Math.hypot(g.x - t.x, g.y - t.y);
  const base = { courier: 120, fetch: 90, salvage: 140, survey: 110, bounty: 260, rescue: 220 }[q.type];
  q.coins = Math.round((base + dist * 0.9 + (q.type === 'fetch' ? q.n * 30 : 0)) * (1 + 0.2 * (lv - 1)) / 10) * 10; q.rep = 8 + Math.round(dist / 18) + (q.type === 'bounty' ? 20 : 0);
  if (rnd() < 0.3) q.bonus = pick(['jammer', 'overclock', 'transponder']);
  S.qoffers[rid] = { day: S.day, q, taken: false }; return q;
}
const islName = id => id === 'market' ? 'Sky Market' : id && id.startsWith('w:') ? 'the wreck site' : (region(id) || {}).name || '?';
export function questInfo(S, q) {
  const G = SETTLERS[q.giver], gn = `${G.name} (${region(q.giver).name})`;
  if (q.type === 'courier') return { title: `Courier: ${q.parcel}`, step: `Deliver ${q.parcel} to ${SETTLERS[q.target].name} on ${islName(q.target)}`, at: q.target };
  if (q.type === 'fetch') { const have = S.inv[q.good] || 0, gd = GOODS[q.good].name; return have >= q.n ? { title: `Supply run: ${gd}`, step: `Bring ${q.n}× ${gd} to ${gn}`, at: q.giver } : { title: `Supply run: ${gd}`, step: `Buy ${q.n}× ${gd} at the Sky Market (${have}/${q.n})`, at: 'market' }; }
  if (q.type === 'salvage') return { title: `Salvage: ${islName(q.target)}`, step: `Recover salvage crates on ${islName(q.target)} (${q.prog}/${q.n})`, at: q.target };
  if (q.type === 'survey') return { title: `Survey: ${MARKS[region(q.target).marks[q.mark]]}`, step: `Walk to the survey beacon at the ${MARKS[region(q.target).marks[q.mark]]} on ${islName(q.target)}`, at: q.target };
  if (q.type === 'bounty') { const s = S.streamers.find(x => x.id === q.sid); return { title: `Bounty: ${q.sname}`, step: s ? `Raid ${q.sname}'s outpost on ${islName(s.region)} and win` : `${q.sname} has vanished`, at: s ? s.region : null }; }
  if (q.type === 'rescue') { if (q.stage) return { title: `Rescue: ${q.wname}`, step: `Bring the survivor home to ${gn}`, at: q.giver }; const w = S.wrecks.find(x => x.id === q.wid); return { title: `Rescue: ${q.wname}`, step: w ? `Find the survivor at the ${q.wname} wreck site` : 'The wreck is gone. Abandon this quest.', at: w ? 'w:' + w.id : null }; }
  return { title: '?', step: '', at: null };
}
function payQuest(S, q) {
  S.coins += q.coins; S.rep += q.rep; S.qdone = (S.qdone || 0) + 1; if (q.bonus) { if (q.bonus === 'transponder') S.heat = Math.max(0, S.heat - 40); else S.boosts[q.bonus] = 1; }
  S.quests = S.quests.filter(x => x !== q); const m = `Quest complete: ${questInfo(S, q).title} — +${q.coins} coins, +${q.rep} rep${q.bonus ? `, +1 ${BLACK_ITEMS[q.bonus].name}` : ''}`; log(S, m, 'good'); return m;
}
export function acceptQuest(S, rid) { const q = questOffer(S, rid); if (!q) return 'No work here today — come back tomorrow'; if (S.quests.length >= 3) return 'Quest log full (3 max) — finish or abandon one'; S.qoffers[rid].taken = true; S.quests.push(q); log(S, `New quest from ${SETTLERS[rid].name}: ${questInfo(S, q).title}`); return null; }
export function abandonQuest(S, id) { S.quests = S.quests.filter(q => q.id !== id); return null; }
export const turnIns = (S, rid) => S.quests.filter(q => (q.type === 'courier' && q.target === rid) || (q.type === 'fetch' && q.giver === rid && (S.inv[q.good] || 0) >= q.n) || (q.type === 'rescue' && q.stage === 1 && q.giver === rid));
export function turnIn(S, id, rid) { const q = turnIns(S, rid).find(x => x.id === id); if (!q) return { err: 'Nothing to hand over' }; if (q.type === 'fetch') S.inv[q.good] -= q.n; return { msg: payQuest(S, q) }; }
export function questEvent(S, kind, d) {
  const out = [];
  S.quests.slice().forEach(q => {
    if (kind === 'salvage' && q.type === 'salvage' && q.target === d.isl) { q.prog++; if (q.prog >= q.n) out.push(payQuest(S, q)); else out.push(`Salvage quest: ${q.prog}/${q.n} crates`); }
    if (kind === 'survey' && q.id === d.qid) out.push(payQuest(S, q));
    if (kind === 'survivor' && q.id === d.qid) { q.stage = 1; out.push(`Survivor aboard! Take them home to ${SETTLERS[q.giver].name}`); log(S, out[out.length - 1]); }
    if (kind === 'raid' && q.type === 'bounty' && q.sid === d.sid && d.success) out.push(payQuest(S, q));
  });
  return out;
}
export function collectCache(S, id) { if (S.caches[id]) return null; const n = Object.keys(S.caches).length + 1; S.caches[id] = n; const c = 30 + 5 * n; S.coins += c; S.rep += 3; let m = `Data cache ${n}/${CACHES.length}: +${c} coins. “${cacheLore(n)}”`; if (n === CACHES.length) { S.coins += 1000; S.rep += 100; m += ' — ALL CACHES FOUND: +1000 coins, +100 rep!'; } log(S, m, 'good'); return m; }
