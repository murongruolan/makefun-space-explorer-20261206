// Deterministic PRNG (Mulberry32) and 2D procedural FBM noise utilities for reproducible worlds & PBR textures.

export function createSeededRng(seed = 20261206) {
  let state = (seed >>> 0) || 1;
  const next = () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return {
    next, range: (min, max) => min + (max - min) * next(),
    int: (min, maxInc) => Math.floor(min + (maxInc - min + 1) * next()),
    pick: (list) => list[Math.floor(next() * list.length) % list.length],
    sign: () => (next() < 0.5 ? -1 : 1),
  };
}

export function hashCoords2D(ix, iy, seed = 1337) {
  let h = (Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(seed, 1442695041)) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

export function valueNoise2D(x, y, seed = 1337) {
  const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy);
  const a = hashCoords2D(ix, iy, seed), b = hashCoords2D(ix + 1, iy, seed), c = hashCoords2D(ix, iy + 1, seed), d = hashCoords2D(ix + 1, iy + 1, seed);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}

export function fbmNoise2D(x, y, octaves = 4, seed = 1337) {
  let sum = 0, amp = 0.5, freq = 1.0, norm = 0;
  for (let i = 0; i < octaves; i++) { sum += amp * valueNoise2D(x * freq, y * freq, seed + i * 97); norm += amp; amp *= 0.5; freq *= 2.03; }
  return sum / (norm || 1);
}
