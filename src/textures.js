// Air Raiders — procedural high-res surface textures + normal maps (no image files)
import * as THREE from 'three';

const N = 128;
let seed = 1337; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const clamp = v => Math.max(0, Math.min(1, v));
// tileable value noise with octaves
function noiseField(oct = 4, base = 4) {
  const f = new Float32Array(N * N);
  for (let o = 0; o < oct; o++) {
    const g = base << o, grid = Array.from({ length: g * g }, rnd), amp = 1 / (1 << o);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const gx = x / N * g, gy = y / N * g, x0 = Math.floor(gx), y0 = Math.floor(gy), tx = gx - x0, ty = gy - y0, sx = tx * tx * (3 - 2 * tx), sy = ty * ty * (3 - 2 * ty);
      const v = (i, j) => grid[((j % g) * g) + (i % g)];
      const a = v(x0, y0) + (v(x0 + 1, y0) - v(x0, y0)) * sx, b = v(x0, y0 + 1) + (v(x0 + 1, y0 + 1) - v(x0, y0 + 1)) * sx;
      f[y * N + x] += (a + (b - a) * sy) * amp;
    }
  }
  let mn = 1e9, mx = -1e9; f.forEach(v => { mn = Math.min(mn, v); mx = Math.max(mx, v); }); for (let i = 0; i < f.length; i++) f[i] = (f[i] - mn) / (mx - mn);
  return f;
}
const P = {
  metal(v, h) { const n = noiseField(5, 4), g = noiseField(3, 2), P2 = 64;
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const i = y * N + x, px = x % P2, py = y % P2, seam = px < 2 || py < 2, edge = px < 4 || py < 4 || px > P2 - 3 || py > P2 - 3;
      v[i] = seam ? 0.42 : 0.74 + n[i] * 0.1 - g[i] * 0.12 + (edge ? 0.05 : 0) + Math.sin(y * 1.7) * 0.008; h[i] = seam ? 0 : edge ? 0.75 : 0.6 + n[i] * 0.06; }
    for (const [rx, ry] of [[8, 8], [56, 8], [8, 56], [56, 56]]) for (const ox of [0, 64]) for (const oy of [0, 64]) for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) if (dx * dx + dy * dy <= 4) { const i = (ry + oy + dy) * N + rx + ox + dx; v[i] = 0.86 - (dx + dy) * 0.03; h[i] = 1; } },
  stone(v, h) { const n = noiseField(6, 3), c = noiseField(2, 6);
    for (let i = 0; i < N * N; i++) { const crack = Math.abs(c[i] - 0.5) < 0.02; v[i] = 0.55 + n[i] * 0.38 - (crack ? 0.25 : 0); h[i] = crack ? 0 : n[i]; } },
  grass(v, h) { const n = noiseField(6, 4), b = noiseField(2, 8);
    for (let i = 0; i < N * N; i++) { const r = rnd(); v[i] = 0.62 + n[i] * 0.3 + (r < 0.06 ? 0.1 : 0) - b[i] * 0.08; h[i] = n[i] * 0.6 + r * 0.4; } },
  dirt(v, h) { const n = noiseField(6, 4); for (let i = 0; i < N * N; i++) { const r = rnd(); v[i] = 0.58 + n[i] * 0.32 + (r < 0.03 ? 0.15 : 0); h[i] = n[i] * 0.7 + (r < 0.03 ? 0.3 : 0); } },
  sand(v, h) { const n = noiseField(5, 3); for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const i = y * N + x, rip = Math.sin((y + n[i] * 22) * 0.35); v[i] = 0.82 + rip * 0.04 + (rnd() - 0.5) * 0.08; h[i] = 0.5 + rip * 0.25; } },
  snow(v, h) { const n = noiseField(5, 3); for (let i = 0; i < N * N; i++) { v[i] = 0.9 + n[i] * 0.1; h[i] = n[i] * 0.5; } },
  planks(v, h) { const n = noiseField(4, 4); for (let y = 0; y < N; y++) { const board = y >> 5, by = y & 31;
    for (let x = 0; x < N; x++) { const i = y * N + x, grain = Math.sin((x + board * 37) * 0.18 + n[i] * 6) * 0.05; v[i] = by > 29 ? 0.45 : 0.72 + board % 2 * 0.06 + grain + n[i] * 0.08; h[i] = by > 29 ? 0 : 0.7 + grain * 2; } } },
  brick(v, h) { const n = noiseField(5, 4); for (let y = 0; y < N; y++) { const row = y >> 4, off = row % 2 ? 16 : 0;
    for (let x = 0; x < N; x++) { const i = y * N + x, mortar = (y & 15) > 13 || ((x + off) & 31) > 29; v[i] = mortar ? 0.92 : 0.66 + n[i] * 0.22; h[i] = mortar ? 0 : 0.8; } } },
  leaves(v, h) { const n = noiseField(6, 6); for (let i = 0; i < N * N; i++) { v[i] = 0.5 + n[i] * 0.45; h[i] = n[i]; } },
};

function build(kind) {
  const v = new Float32Array(N * N), h = new Float32Array(N * N); P[kind](v, h);
  const col = document.createElement('canvas'), nrm = document.createElement('canvas'); col.width = col.height = nrm.width = nrm.height = N;
  const cg = col.getContext('2d'), ng = nrm.getContext('2d'), ci = cg.createImageData(N, N), ni = ng.createImageData(N, N);
  const H = (x, y) => h[((y + N) % N) * N + ((x + N) % N)];
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const i = y * N + x, g = Math.round(clamp(v[i]) * 255); ci.data.set([g, g, g, 255], i * 4);
    const dx = (H(x - 1, y) - H(x + 1, y)) * 3, dy = (H(x, y - 1) - H(x, y + 1)) * 3, l = Math.hypot(dx, dy, 1);
    ni.data.set([(dx / l * 0.5 + 0.5) * 255, (-dy / l * 0.5 + 0.5) * 255, (1 / l * 0.5 + 0.5) * 255, 255], i * 4);
  }
  cg.putImageData(ci, 0, 0); ng.putImageData(ni, 0, 0);
  const t = new THREE.CanvasTexture(col), n = new THREE.CanvasTexture(nrm);
  [t, n].forEach(x => { x.wrapS = x.wrapT = THREE.RepeatWrapping; x.anisotropy = 8; x.generateMipmaps = true; x.minFilter = THREE.LinearMipmapLinearFilter; x.magFilter = THREE.LinearFilter; });
  t.colorSpace = THREE.SRGBColorSpace;
  return { map: t, normalMap: n };
}
const cache = {};
export const blockTex = kind => cache[kind] || (cache[kind] = build(kind));

export function classify(hex) {
  const c = new THREE.Color(hex), hsl = {}; c.getHSL(hsl); const { h, s, l } = hsl, deg = h * 360;
  if (s < 0.13) return l > 0.82 ? 'snow' : l < 0.42 ? 'metal' : 'stone';
  if ((deg < 14 || deg > 340) && s > 0.4) return 'brick';
  if (deg >= 14 && deg < 52) return l < 0.5 ? 'planks' : l > 0.68 ? 'sand' : 'dirt';
  if (deg >= 52 && deg < 70) return 'sand';
  if (deg >= 70 && deg < 170) return l < 0.33 ? 'leaves' : 'grass';
  return 'metal';
}

export function waterNormal() {
  const S = 128, cv = document.createElement('canvas'); cv.width = cv.height = S; const g = cv.getContext('2d'), im = g.createImageData(S, S);
  const hgt = (x, y) => Math.sin(x / S * Math.PI * 8) * 0.5 + Math.sin((x + y) / S * Math.PI * 6) * 0.35 + Math.sin((y * 1.7 - x) / S * Math.PI * 4) * 0.4 + Math.sin(y / S * Math.PI * 14) * 0.15;
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const dx = hgt(x - 1, y) - hgt(x + 1, y), dy = hgt(x, y - 1) - hgt(x, y + 1), l = Math.hypot(dx, dy, 0.35); im.data.set([(dx / l * 0.5 + 0.5) * 255, (dy / l * 0.5 + 0.5) * 255, (0.35 / l * 0.5 + 0.5) * 255, 255], (y * S + x) * 4); }
  g.putImageData(im, 0, 0); const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(40, 40); return t;
}

// soft cloud puff sprite texture
let puff = null;
export function cloudPuff() {
  if (puff) return puff; const S = 128, c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d');
  for (let k = 0; k < 9; k++) { const x = S / 2 + (Math.random() - 0.5) * S * 0.35, y = S / 2 + (Math.random() - 0.5) * S * 0.25, r = S * (0.22 + Math.random() * 0.18);
    const gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, 'rgba(255,255,255,0.55)'); gr.addColorStop(0.6, 'rgba(250,252,255,0.25)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, S, S); }
  puff = new THREE.CanvasTexture(c); puff.colorSpace = THREE.SRGBColorSpace; return puff;
}
