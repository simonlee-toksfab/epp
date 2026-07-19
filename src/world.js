// Voxel world: chunked storage, procedural terrain, and mesh building.

import * as THREE from "three";
import { Noise } from "./noise.js";
import {
  BLOCK,
  BLOCK_INFO,
  faceTexture,
  getTexture,
  isTransparent,
  isSolid,
} from "./blocks.js";

export const CHUNK_SIZE = 16;
export const WORLD_HEIGHT = 48;
export const SEA_LEVEL = 16;

// Unit-cube faces with outward normals (CCW winding for THREE's front side).
const FACES = [
  { normal: [-1, 0, 0], face: "side", corners: [[0, 1, 0], [0, 0, 0], [0, 0, 1], [0, 1, 1]] },
  { normal: [1, 0, 0], face: "side", corners: [[1, 1, 1], [1, 0, 1], [1, 0, 0], [1, 1, 0]] },
  { normal: [0, -1, 0], face: "bottom", corners: [[0, 0, 1], [0, 0, 0], [1, 0, 0], [1, 0, 1]] },
  { normal: [0, 1, 0], face: "top", corners: [[0, 1, 0], [0, 1, 1], [1, 1, 1], [1, 1, 0]] },
  { normal: [0, 0, -1], face: "side", corners: [[1, 1, 0], [1, 0, 0], [0, 0, 0], [0, 1, 0]] },
  { normal: [0, 0, 1], face: "side", corners: [[0, 1, 1], [0, 0, 1], [1, 0, 1], [1, 1, 1]] },
];
const FACE_UV = [[0, 1], [0, 0], [1, 0], [1, 1]];

const TRANSPARENT_TILES = new Set(["leaves", "glass", "water"]);

function chunkKey(cx, cz) {
  return `${cx},${cz}`;
}

export class World {
  constructor(scene, { seed = 20260719, radius = 6 } = {}) {
    this.scene = scene;
    this.noise = new Noise(seed);
    this.radius = radius; // chunks from origin in each direction
    this.chunks = new Map(); // key -> { blocks: Uint8Array, group: THREE.Group }
    this.materials = new Map(); // tile name -> THREE.Material
    this.group = new THREE.Group();
    scene.add(this.group);
  }

  // ---- storage helpers -------------------------------------------------

  _idx(lx, y, lz) {
    return (y * CHUNK_SIZE + lz) * CHUNK_SIZE + lx;
  }

  getBlock(x, y, z) {
    if (y < 0 || y >= WORLD_HEIGHT) return BLOCK.AIR;
    const cx = Math.floor(x / CHUNK_SIZE);
    const cz = Math.floor(z / CHUNK_SIZE);
    const chunk = this.chunks.get(chunkKey(cx, cz));
    if (!chunk) return BLOCK.AIR;
    const lx = x - cx * CHUNK_SIZE;
    const lz = z - cz * CHUNK_SIZE;
    return chunk.blocks[this._idx(lx, y, lz)];
  }

  _setRaw(x, y, z, type) {
    if (y < 0 || y >= WORLD_HEIGHT) return null;
    const cx = Math.floor(x / CHUNK_SIZE);
    const cz = Math.floor(z / CHUNK_SIZE);
    const chunk = this.chunks.get(chunkKey(cx, cz));
    if (!chunk) return null;
    const lx = x - cx * CHUNK_SIZE;
    const lz = z - cz * CHUNK_SIZE;
    chunk.blocks[this._idx(lx, y, lz)] = type;
    return { cx, cz, lx, lz };
  }

  isSolidAt(x, y, z) {
    return isSolid(this.getBlock(Math.floor(x), Math.floor(y), Math.floor(z)));
  }

  // Player edits: place/break and rebuild affected chunk(s).
  setBlock(x, y, z, type) {
    x = Math.floor(x); y = Math.floor(y); z = Math.floor(z);
    const info = this._setRaw(x, y, z, type);
    if (!info) return;
    const dirty = new Set([chunkKey(info.cx, info.cz)]);
    // Neighboring chunk may need a rebuild if we touched a boundary block.
    if (info.lx === 0) dirty.add(chunkKey(info.cx - 1, info.cz));
    if (info.lx === CHUNK_SIZE - 1) dirty.add(chunkKey(info.cx + 1, info.cz));
    if (info.lz === 0) dirty.add(chunkKey(info.cx, info.cz - 1));
    if (info.lz === CHUNK_SIZE - 1) dirty.add(chunkKey(info.cx, info.cz + 1));
    for (const key of dirty) {
      const chunk = this.chunks.get(key);
      if (chunk) this._buildChunkMesh(chunk);
    }
  }

  // ---- generation ------------------------------------------------------

  generate() {
    for (let cx = -this.radius; cx <= this.radius; cx++) {
      for (let cz = -this.radius; cz <= this.radius; cz++) {
        this._generateChunk(cx, cz);
      }
    }
    // Build meshes after all terrain exists so cross-chunk faces cull correctly.
    for (const chunk of this.chunks.values()) this._buildChunkMesh(chunk);
  }

  heightAt(x, z) {
    const n = this.noise.fbm(x, z, { frequency: 0.012, octaves: 5, gain: 0.5, lacunarity: 2 });
    const h = SEA_LEVEL + 6 + n * 14;
    return Math.max(1, Math.min(WORLD_HEIGHT - 6, Math.floor(h)));
  }

  _generateChunk(cx, cz) {
    const blocks = new Uint8Array(CHUNK_SIZE * CHUNK_SIZE * WORLD_HEIGHT);
    const chunk = { cx, cz, blocks, group: null };
    this.chunks.set(chunkKey(cx, cz), chunk);

    const baseX = cx * CHUNK_SIZE;
    const baseZ = cz * CHUNK_SIZE;
    const treeSpots = [];

    for (let lx = 0; lx < CHUNK_SIZE; lx++) {
      for (let lz = 0; lz < CHUNK_SIZE; lz++) {
        const wx = baseX + lx;
        const wz = baseZ + lz;
        const h = this.heightAt(wx, wz);

        for (let y = 0; y <= h; y++) {
          let type;
          if (y === 0) type = BLOCK.STONE;
          else if (y < h - 3) type = BLOCK.STONE;
          else if (y < h) type = BLOCK.DIRT;
          else {
            // surface block
            if (h <= SEA_LEVEL) type = BLOCK.SAND;
            else type = BLOCK.GRASS;
          }
          blocks[this._idx(lx, y, lz)] = type;
        }
        // Fill water up to sea level over low ground.
        for (let y = h + 1; y <= SEA_LEVEL; y++) {
          blocks[this._idx(lx, y, lz)] = BLOCK.WATER;
        }

        // Occasional trees on grass above the shoreline.
        if (h > SEA_LEVEL + 1) {
          const r = this._hash(wx, wz);
          if (r > 0.985 && lx > 1 && lx < CHUNK_SIZE - 2 && lz > 1 && lz < CHUNK_SIZE - 2) {
            treeSpots.push([lx, h + 1, lz]);
          }
        }
      }
    }

    for (const [lx, y, lz] of treeSpots) this._plantTree(blocks, lx, y, lz);
    return chunk;
  }

  _hash(x, z) {
    let h = (x * 374761393 + z * 668265263) ^ 0x9e3779b9;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  }

  _plantTree(blocks, lx, baseY, lz) {
    const trunk = 4 + Math.floor(this._hash(lx * 7, lz * 13) * 2);
    const topY = baseY + trunk;
    // trunk
    for (let y = baseY; y < topY; y++) {
      if (y >= 0 && y < WORLD_HEIGHT) blocks[this._idx(lx, y, lz)] = BLOCK.WOOD;
    }
    // leaf canopy
    for (let dy = -1; dy <= 1; dy++) {
      const y = topY + dy;
      const rad = dy === 1 ? 1 : 2;
      for (let dx = -rad; dx <= rad; dx++) {
        for (let dz = -rad; dz <= rad; dz++) {
          if (Math.abs(dx) === rad && Math.abs(dz) === rad) continue;
          const x = lx + dx, z = lz + dz;
          if (x < 0 || x >= CHUNK_SIZE || z < 0 || z >= CHUNK_SIZE) continue;
          if (y < 0 || y >= WORLD_HEIGHT) continue;
          const i = this._idx(x, y, z);
          if (blocks[i] === BLOCK.AIR) blocks[i] = BLOCK.LEAVES;
        }
      }
    }
    const capY = topY + 2;
    if (capY < WORLD_HEIGHT) blocks[this._idx(lx, capY, lz)] = BLOCK.LEAVES;
  }

  // ---- meshing ---------------------------------------------------------

  _material(tile) {
    if (this.materials.has(tile)) return this.materials.get(tile);
    const tex = getTexture(tile);
    const transparent = TRANSPARENT_TILES.has(tile);
    const mat = new THREE.MeshLambertMaterial({
      map: tex,
      transparent,
      alphaTest: transparent && tile !== "water" ? 0.3 : 0,
      opacity: tile === "water" ? 0.72 : 1,
      depthWrite: tile !== "water",
      side: THREE.FrontSide,
    });
    this.materials.set(tile, mat);
    return mat;
  }

  _faceVisible(cur, nb) {
    if (cur === BLOCK.AIR) return false;
    if (nb === BLOCK.AIR) return true;
    if (!isTransparent(nb)) return false; // hidden behind opaque neighbor
    if (isTransparent(cur)) return cur !== nb; // both see-through: only differing types
    return true; // opaque behind a transparent neighbor
  }

  _buildChunkMesh(chunk) {
    if (chunk.group) {
      this.group.remove(chunk.group);
      chunk.group.traverse((o) => o.geometry && o.geometry.dispose());
    }
    const group = new THREE.Group();
    chunk.group = group;

    const baseX = chunk.cx * CHUNK_SIZE;
    const baseZ = chunk.cz * CHUNK_SIZE;
    const buffers = new Map(); // tile -> { pos, norm, uv, idx }

    const push = (tile) => {
      let b = buffers.get(tile);
      if (!b) {
        b = { pos: [], norm: [], uv: [], idx: [] };
        buffers.set(tile, b);
      }
      return b;
    };

    for (let y = 0; y < WORLD_HEIGHT; y++) {
      for (let lz = 0; lz < CHUNK_SIZE; lz++) {
        for (let lx = 0; lx < CHUNK_SIZE; lx++) {
          const cur = chunk.blocks[this._idx(lx, y, lz)];
          if (cur === BLOCK.AIR) continue;
          const wx = baseX + lx, wz = baseZ + lz;

          for (const f of FACES) {
            const nb = this.getBlock(wx + f.normal[0], y + f.normal[1], wz + f.normal[2]);
            if (!this._faceVisible(cur, nb)) continue;

            const tile = faceTexture(cur, f.face);
            const b = push(tile);
            const start = b.pos.length / 3;
            for (let i = 0; i < 4; i++) {
              const c = f.corners[i];
              b.pos.push(wx + c[0], y + c[1], wz + c[2]);
              b.norm.push(f.normal[0], f.normal[1], f.normal[2]);
              b.uv.push(FACE_UV[i][0], FACE_UV[i][1]);
            }
            b.idx.push(start, start + 1, start + 2, start, start + 2, start + 3);
          }
        }
      }
    }

    for (const [tile, b] of buffers) {
      if (b.idx.length === 0) continue;
      const geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.Float32BufferAttribute(b.pos, 3));
      geo.setAttribute("normal", new THREE.Float32BufferAttribute(b.norm, 3));
      geo.setAttribute("uv", new THREE.Float32BufferAttribute(b.uv, 2));
      geo.setIndex(b.idx);
      const mesh = new THREE.Mesh(geo, this._material(tile));
      mesh.frustumCulled = true;
      group.add(mesh);
    }

    this.group.add(group);
  }

  // All meshes, for raycasting.
  meshes() {
    const out = [];
    this.group.traverse((o) => { if (o.isMesh) out.push(o); });
    return out;
  }
}
