// Seedable 2D Perlin noise + a small fractal-brownian-motion helper.
// Self-contained, no dependencies.

function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export class Noise {
  constructor(seed = 1337) {
    const rand = mulberry32(seed);
    const p = new Uint8Array(256);
    for (let i = 0; i < 256; i++) p[i] = i;
    // Fisher–Yates shuffle
    for (let i = 255; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      const t = p[i];
      p[i] = p[j];
      p[j] = t;
    }
    this.perm = new Uint8Array(512);
    for (let i = 0; i < 512; i++) this.perm[i] = p[i & 255];
  }

  static fade(t) {
    return t * t * t * (t * (t * 6 - 15) + 10);
  }

  static lerp(a, b, t) {
    return a + t * (b - a);
  }

  static grad(hash, x, y) {
    // 8 gradient directions
    const h = hash & 7;
    const u = h < 4 ? x : y;
    const v = h < 4 ? y : x;
    return ((h & 1) ? -u : u) + ((h & 2) ? -2 * v : 2 * v);
  }

  // Perlin noise in roughly [-1, 1]
  noise2D(x, y) {
    const perm = this.perm;
    const X = Math.floor(x) & 255;
    const Y = Math.floor(y) & 255;
    x -= Math.floor(x);
    y -= Math.floor(y);
    const u = Noise.fade(x);
    const v = Noise.fade(y);

    const a = perm[X] + Y;
    const b = perm[X + 1] + Y;

    return Noise.lerp(
      Noise.lerp(Noise.grad(perm[a], x, y), Noise.grad(perm[b], x - 1, y), u),
      Noise.lerp(Noise.grad(perm[a + 1], x, y - 1), Noise.grad(perm[b + 1], x - 1, y - 1), u),
      v
    );
  }

  // Fractal Brownian Motion — layered noise for natural terrain.
  fbm(x, y, { octaves = 4, frequency = 1, amplitude = 1, lacunarity = 2, gain = 0.5 } = {}) {
    let sum = 0;
    let amp = amplitude;
    let freq = frequency;
    let norm = 0;
    for (let i = 0; i < octaves; i++) {
      sum += amp * this.noise2D(x * freq, y * freq);
      norm += amp;
      amp *= gain;
      freq *= lacunarity;
    }
    return sum / norm; // roughly [-1, 1]
  }
}
