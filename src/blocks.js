// Block type registry + procedurally generated pixel-art textures.
// Textures are drawn to small canvases so the game ships with zero image assets.

import * as THREE from "three";

export const BLOCK = {
  AIR: 0,
  GRASS: 1,
  DIRT: 2,
  STONE: 3,
  SAND: 4,
  WOOD: 5,
  LEAVES: 6,
  WATER: 7,
  PLANK: 8,
  GLASS: 9,
  BRICK: 10,
};

// Which blocks you can select in the hotbar, in order.
export const HOTBAR = [
  BLOCK.GRASS,
  BLOCK.DIRT,
  BLOCK.STONE,
  BLOCK.WOOD,
  BLOCK.PLANK,
  BLOCK.BRICK,
  BLOCK.GLASS,
];

// Per-block metadata. `faces` optionally overrides top/bottom/side tiles.
export const BLOCK_INFO = {
  [BLOCK.GRASS]: { name: "Grass", solid: true, faces: { top: "grass_top", bottom: "dirt", side: "grass_side" } },
  [BLOCK.DIRT]: { name: "Dirt", solid: true, tile: "dirt" },
  [BLOCK.STONE]: { name: "Stone", solid: true, tile: "stone" },
  [BLOCK.SAND]: { name: "Sand", solid: true, tile: "sand" },
  [BLOCK.WOOD]: { name: "Wood", solid: true, faces: { top: "wood_top", bottom: "wood_top", side: "wood_side" } },
  [BLOCK.LEAVES]: { name: "Leaves", solid: true, tile: "leaves", transparent: true },
  [BLOCK.WATER]: { name: "Water", solid: false, tile: "water", transparent: true, liquid: true },
  [BLOCK.PLANK]: { name: "Planks", solid: true, tile: "plank" },
  [BLOCK.GLASS]: { name: "Glass", solid: true, tile: "glass", transparent: true },
  [BLOCK.BRICK]: { name: "Brick", solid: true, tile: "brick" },
};

function px(size = 16) {
  const c = document.createElement("canvas");
  c.width = c.height = size;
  const ctx = c.getContext("2d");
  ctx.imageSmoothingEnabled = false;
  return { c, ctx, size };
}

// Deterministic per-pixel noise so textures don't shimmer between reloads.
function speckle(ctx, size, base, variance, density = 1) {
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      // Cheap hash → [0,1)
      let h = (x * 374761393 + y * 668265263) ^ 0x9e3779b9;
      h = (h ^ (h >>> 13)) * 1274126177;
      const r = ((h >>> 0) % 1000) / 1000;
      if (r > density) continue;
      const d = (r - 0.5) * 2 * variance;
      ctx.fillStyle = `rgb(${base[0] + d}, ${base[1] + d}, ${base[2] + d})`;
      ctx.fillRect(x, y, 1, 1);
    }
  }
}

const TEXTURE_BUILDERS = {
  dirt() {
    const { c, ctx, size } = px();
    ctx.fillStyle = "#7a5a3a";
    ctx.fillRect(0, 0, size, size);
    speckle(ctx, size, [122, 90, 58], 26);
    return c;
  },
  grass_top() {
    const { c, ctx, size } = px();
    ctx.fillStyle = "#5aa03c";
    ctx.fillRect(0, 0, size, size);
    speckle(ctx, size, [90, 160, 60], 30);
    return c;
  },
  grass_side() {
    const { c, ctx, size } = px();
    // dirt base
    ctx.fillStyle = "#7a5a3a";
    ctx.fillRect(0, 0, size, size);
    speckle(ctx, size, [122, 90, 58], 24);
    // grassy top band
    ctx.fillStyle = "#5aa03c";
    ctx.fillRect(0, 0, size, 5);
    speckle(ctx, size, [90, 160, 60], 26, 0.4);
    // drips
    ctx.fillStyle = "#5aa03c";
    for (let x = 0; x < size; x += 3) ctx.fillRect(x, 5, 2, 2);
    return c;
  },
  stone() {
    const { c, ctx, size } = px();
    ctx.fillStyle = "#8a8a8a";
    ctx.fillRect(0, 0, size, size);
    speckle(ctx, size, [138, 138, 138], 22);
    ctx.fillStyle = "rgba(60,60,60,0.5)";
    ctx.fillRect(2, 6, 6, 1);
    ctx.fillRect(9, 11, 5, 1);
    return c;
  },
  sand() {
    const { c, ctx, size } = px();
    ctx.fillStyle = "#e0d29a";
    ctx.fillRect(0, 0, size, size);
    speckle(ctx, size, [224, 210, 154], 18);
    return c;
  },
  wood_side() {
    const { c, ctx, size } = px();
    ctx.fillStyle = "#6b4e2e";
    ctx.fillRect(0, 0, size, size);
    ctx.fillStyle = "#5a3f24";
    for (let x = 1; x < size; x += 4) ctx.fillRect(x, 0, 1, size);
    speckle(ctx, size, [107, 78, 46], 16, 0.5);
    return c;
  },
  wood_top() {
    const { c, ctx, size } = px();
    ctx.fillStyle = "#8a6a3e";
    ctx.fillRect(0, 0, size, size);
    ctx.strokeStyle = "#6b4e2e";
    for (let r = 2; r < size; r += 3) {
      ctx.beginPath();
      ctx.arc(size / 2, size / 2, r, 0, Math.PI * 2);
      ctx.stroke();
    }
    return c;
  },
  leaves() {
    const { c, ctx, size } = px();
    ctx.clearRect(0, 0, size, size);
    ctx.fillStyle = "#3f7f2e";
    ctx.fillRect(0, 0, size, size);
    speckle(ctx, size, [63, 127, 46], 34);
    // punch a few holes for a leafy look
    for (let i = 0; i < 14; i++) {
      const h = (i * 2654435761) >>> 0;
      ctx.clearRect(h % size, (h >> 4) % size, 1, 1);
    }
    return c;
  },
  water() {
    const { c, ctx, size } = px();
    ctx.fillStyle = "#3a70c8";
    ctx.fillRect(0, 0, size, size);
    speckle(ctx, size, [58, 112, 200], 20, 0.5);
    return c;
  },
  plank() {
    const { c, ctx, size } = px();
    ctx.fillStyle = "#b6884c";
    ctx.fillRect(0, 0, size, size);
    ctx.fillStyle = "#8a6636";
    for (let y = 0; y < size; y += 4) ctx.fillRect(0, y, size, 1);
    ctx.fillRect(7, 0, 1, 4);
    ctx.fillRect(3, 4, 1, 4);
    ctx.fillRect(11, 8, 1, 4);
    speckle(ctx, size, [182, 136, 76], 12, 0.4);
    return c;
  },
  glass() {
    const { c, ctx, size } = px();
    ctx.clearRect(0, 0, size, size);
    ctx.strokeStyle = "rgba(210,235,255,0.9)";
    ctx.lineWidth = 1;
    ctx.strokeRect(0.5, 0.5, size - 1, size - 1);
    ctx.strokeStyle = "rgba(210,235,255,0.35)";
    ctx.beginPath();
    ctx.moveTo(3, size - 3);
    ctx.lineTo(size - 3, 3);
    ctx.stroke();
    return c;
  },
  brick() {
    const { c, ctx, size } = px();
    ctx.fillStyle = "#9a4a3a";
    ctx.fillRect(0, 0, size, size);
    ctx.fillStyle = "#d8d0c4"; // mortar
    for (let y = 0; y < size; y += 4) ctx.fillRect(0, y, size, 1);
    for (let y = 0; y < size; y += 8) {
      ctx.fillRect(4, y, 1, 4);
      ctx.fillRect(12, y + 4, 1, 4);
    }
    speckle(ctx, size, [154, 74, 58], 14, 0.4);
    return c;
  },
};

const _textureCache = new Map();

export function getTexture(name) {
  if (_textureCache.has(name)) return _textureCache.get(name);
  const builder = TEXTURE_BUILDERS[name];
  if (!builder) throw new Error(`Unknown texture: ${name}`);
  const canvas = builder();
  const tex = new THREE.CanvasTexture(canvas);
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestMipmapNearestFilter;
  tex.colorSpace = THREE.SRGBColorSpace;
  _textureCache.set(name, tex);
  return tex;
}

export function getTextureCanvas(name) {
  const builder = TEXTURE_BUILDERS[name];
  if (!builder) throw new Error(`Unknown texture: ${name}`);
  return builder();
}

// Resolve the tile name for a given block + face ("top" | "bottom" | "side").
export function faceTexture(block, face) {
  const info = BLOCK_INFO[block];
  if (!info) return null;
  if (info.faces) return info.faces[face] || info.faces.side;
  return info.tile;
}

export function isTransparent(block) {
  if (block === BLOCK.AIR) return true;
  const info = BLOCK_INFO[block];
  return !!(info && info.transparent);
}

export function isSolid(block) {
  if (block === BLOCK.AIR) return false;
  const info = BLOCK_INFO[block];
  return !!(info && info.solid);
}
