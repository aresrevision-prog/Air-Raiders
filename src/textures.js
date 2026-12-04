// BLOCKWARS AI — procedural pixel-art block textures + matching normal maps (no image files)
import * as THREE from 'three';

const N = 32;
let seed = 1337; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const clamp = v => Math.max(0, Math.min(1, v));

// each pattern fills value (brightness 0..1) and height (0..1) arrays
const P = {
  grass(v, h) { for (let i = 0; i < N * N; i++) { const r = rnd(); v[i] = 0.78 + r * 0.2; h[i] = r * 0.5; }
    for (let k = 0; k < 90; k++) { const x = rnd() * N | 0, y = rnd() * N | 0, l = 1 + (rnd() * 3 | 0); for (let j = 0; j < l; j++) { const i = ((y + j) % N) * N + x; v[i] = 0.62 + rnd() * 0.1; h[i] = 0.9; } }
    for (let k = 0; k < 14; k++) { const i = (rnd() * N * N) | 0; v[i] = 1; h[i] = 1; } },
  dirt(v, h) { for (let i = 0; i < N * N; i++) { const r = rnd(); v[i] = 0.7 + r * 0.22; h[i] = r * 0.4; }
    for (let k = 0; k < 16; k++) { const x = rnd() * N | 0, y = rnd() * N | 0, b = 0.9 + rnd() * 0.1; for (let dy = 0; dy < 2; dy++) for (let dx = 0; dx < 2; dx++) { const i = ((y + dy) % N) * N + (x + dx) % N; v[i] = b; h[i] = 1; } } },
  stone(v, h) { const pts = Array.from({ length: 9 }, () => [rnd() * N, rnd() * N, 0.78 + rnd() * 0.18]);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { let d1 = 1e9, d2 = 1e9, c = 0;
      pts.forEach(([px, py, b]) => { for (const ox of [-N, 0, N]) for (const oy of [-N, 0, N]) { const d = (x - px - ox) ** 2 + (y - py - oy) ** 2; if (d < d1) { d2 = d1; d1 = d; c = b; } else if (d < d2) d2 = d; } });
      const edge = Math.sqrt(d2) - Math.sqrt(d1), i = y * N + x; v[i] = edge < 1.3 ? 0.52 : c + (rnd() - 0.5) * 0.06; h[i] = edge < 1.3 ? 0 : clamp(0.5 + edge * 0.08); } },
  planks(v, h) { for (let y = 0; y < N; y++) { const board = y >> 3, by = y & 7, shade = [0.88, 0.8, 0.92, 0.84][board];
    for (let x = 0; x < N; x++) { const i = y * N + x, grain = Math.sin((x + board * 9) * 0.55 + Math.sin(y * 0.9) * 1.5) * 0.04;
      v[i] = by === 7 ? 0.5 : shade + grain + (rnd() - 0.5) * 0.04; h[i] = by === 7 ? 0 : 0.7 + grain * 3; }
    if ((y & 7) === 3) [3 + (y >> 3) * 7 % 26, 28 - (y >> 3) * 5 % 20].forEach(x => { v[y * N + x] = 0.45; h[y * N + x] = 1; }); } },
  metal(v, h) { for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const i = y * N + x, e = x === 0 || y === 0 ? 1 : x === N - 1 || y === N - 1 ? -1 : 0;
      v[i] = 0.8 + Math.sin(y * 2.7) * 0.015 + (rnd() - 0.5) * 0.05 + e * 0.08; h[i] = e === 1 ? 1 : e === -1 ? 0 : 0.5; }
    [[4, 4], [27, 4], [4, 27], [27, 27]].forEach(([x, y]) => { for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) { const i = (y + dy) * N + x + dx; v[i] = dx + dy === 0 ? 1 : 0.62; h[i] = 1; } }); },
  brick(v, h) { for (let y = 0; y < N; y++) { const row = y >> 3, off = row % 2 ? 8 : 0;
    for (let x = 0; x < N; x++) { const i = y * N + x, mortar = (y & 7) === 7 || ((x + off) & 15) === 15; v[i] = mortar ? 0.95 : 0.75 + (rnd() - 0.5) * 0.1 + (((x + off) >> 4) % 2) * 0.05; h[i] = mortar ? 0 : 0.8; } } },
  leaves(v, h) { for (let i = 0; i < N * N; i++) { const r = rnd(); v[i] = r < 0.12 ? 0.45 : 0.72 + r * 0.28; h[i] = r < 0.12 ? 0 : r; } },
  sand(v, h) { for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const i = y * N + x, rip = Math.sin(y * 0.8 + Math.sin(x * 0.35) * 1.4); v[i] = 0.86 + rip * 0.04 + (rnd() - 0.5) * 0.08; h[i] = 0.5 + rip * 0.3; } },
  snow(v, h) { for (let i = 0; i < N * N; i++) { const r = rnd(); v[i] = 0.92 + r * 0.08; h[i] = r * 0.3; } for (let k = 0; k < 20; k++) { const i = rnd() * N * N | 0; v[i] = 0.84; h[i] = 0; } },
};

function build(kind) {
  const v = new Float32Array(N * N), h = new Float32Array(N * N); P[kind](v, h);
  const col = document.createElement('canvas'), nrm = document.createElement('canvas'); col.width = col.height = nrm.width = nrm.height = N;
  const cg = col.getContext('2d'), ng = nrm.getContext('2d'), ci = cg.createImageData(N, N), ni = ng.createImageData(N, N);
  const H = (x, y) => h[((y + N) % N) * N + ((x + N) % N)];
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const i = y * N + x, g = Math.round(clamp(v[i]) * 255); ci.data.set([g, g, g, 255], i * 4);
    const dx = (H(x - 1, y) - H(x + 1, y)) * 2.2, dy = (H(x, y - 1) - H(x, y + 1)) * 2.2, l = Math.hypot(dx, dy, 1);
    ni.data.set([(dx / l * 0.5 + 0.5) * 255, (-dy / l * 0.5 + 0.5) * 255, (1 / l * 0.5 + 0.5) * 255, 255], i * 4);
  }
  cg.putImageData(ci, 0, 0); ng.putImageData(ni, 0, 0);
  const t = new THREE.CanvasTexture(col), n = new THREE.CanvasTexture(nrm);
  [t, n].forEach(x => { x.magFilter = THREE.NearestFilter; x.minFilter = THREE.NearestMipmapLinearFilter; x.wrapS = x.wrapT = THREE.RepeatWrapping; x.anisotropy = 4; });
  t.colorSpace = THREE.SRGBColorSpace;
  return { map: t, normalMap: n };
}
const cache = {};
export const blockTex = kind => cache[kind] || (cache[kind] = build(kind));

// pick a texture family from a block colour
export function classify(hex) {
  const c = new THREE.Color(hex), hsl = {}; c.getHSL(hsl); const { h, s, l } = hsl, deg = h * 360;
  if (s < 0.13) return l > 0.82 ? 'snow' : l < 0.42 ? 'metal' : 'stone';
  if ((deg < 14 || deg > 340) && s > 0.4) return 'brick';
  if (deg >= 14 && deg < 52) return l < 0.5 ? 'planks' : l > 0.68 ? 'sand' : 'dirt';
  if (deg >= 52 && deg < 70) return 'sand';
  if (deg >= 70 && deg < 170) return l < 0.33 ? 'leaves' : 'grass';
  return 'metal';
}

// animated water normal map
export function waterNormal() {
  const S = 128, cv = document.createElement('canvas'); cv.width = cv.height = S; const g = cv.getContext('2d'), im = g.createImageData(S, S);
  const hgt = (x, y) => Math.sin(x / S * Math.PI * 8) * 0.5 + Math.sin((x + y) / S * Math.PI * 6) * 0.35 + Math.sin((y * 1.7 - x) / S * Math.PI * 4) * 0.4 + Math.sin(y / S * Math.PI * 14) * 0.15;
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const dx = hgt(x - 1, y) - hgt(x + 1, y), dy = hgt(x, y - 1) - hgt(x, y + 1), l = Math.hypot(dx, dy, 0.35); im.data.set([(dx / l * 0.5 + 0.5) * 255, (dy / l * 0.5 + 0.5) * 255, (0.35 / l * 0.5 + 0.5) * 255, 255], (y * S + x) * 4); }
  g.putImageData(im, 0, 0); const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(40, 40); return t;
}
