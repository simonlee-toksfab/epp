// First-person player: pointer-lock look, AABB physics, and block editing.

import * as THREE from "three";
import { WORLD_HEIGHT } from "./world.js";
import { BLOCK, isSolid } from "./blocks.js";

const PLAYER_WIDTH = 0.6;
const PLAYER_HEIGHT = 1.8;
const EYE_HEIGHT = 1.62;
const GRAVITY = 26;
const JUMP_SPEED = 8.6;
const WALK_SPEED = 5.2;
const SPRINT_SPEED = 8.4;
const FLY_SPEED = 11;
const REACH = 6;

export class Player {
  constructor(camera, world, domElement) {
    this.camera = camera;
    this.world = world;
    this.dom = domElement;

    this.pos = new THREE.Vector3(0.5, WORLD_HEIGHT, 0.5);
    this.vel = new THREE.Vector3();
    this.yaw = 0;
    this.pitch = 0;
    this.onGround = false;
    this.flying = false;
    this.locked = false;

    this.keys = new Set();
    this.selected = 0; // index into hotbar
    this.raycaster = new THREE.Raycaster();
    this.raycaster.far = REACH;

    // Highlight box for the targeted block.
    const geo = new THREE.BoxGeometry(1.001, 1.001, 1.001);
    const edges = new THREE.EdgesGeometry(geo);
    this.highlight = new THREE.LineSegments(
      edges,
      new THREE.LineBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.4 })
    );
    this.highlight.visible = false;
    world.scene.add(this.highlight);

    this._bind();
    this.spawn();
  }

  spawn() {
    const h = this.world.heightAt(0, 0);
    this.pos.set(0.5, h + 3, 0.5);
    this.vel.set(0, 0, 0);
  }

  // ---- input -----------------------------------------------------------

  _bind() {
    this._onKeyDown = (e) => {
      if (!this.locked) return;
      const k = e.code;
      this.keys.add(k);
      if (k === "KeyF") this.flying = !this.flying;
      if (k.startsWith("Digit")) {
        const n = parseInt(k.slice(5), 10) - 1;
        if (n >= 0 && n < this.onHotbarChange.count) this.setSelected(n);
      }
      if (["Space", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(k)) e.preventDefault();
    };
    this._onKeyUp = (e) => this.keys.delete(e.code);
    this._onMouseMove = (e) => {
      if (!this.locked) return;
      const s = 0.0022;
      this.yaw -= e.movementX * s;
      this.pitch -= e.movementY * s;
      const lim = Math.PI / 2 - 0.01;
      this.pitch = Math.max(-lim, Math.min(lim, this.pitch));
    };
    this._onWheel = (e) => {
      if (!this.locked) return;
      const dir = Math.sign(e.deltaY);
      const count = this.onHotbarChange.count;
      this.setSelected((this.selected + dir + count) % count);
    };
    this._onMouseDown = (e) => {
      if (!this.locked) return;
      if (e.button === 0) this.breakBlock();
      else if (e.button === 2) this.placeBlock();
    };

    document.addEventListener("keydown", this._onKeyDown);
    document.addEventListener("keyup", this._onKeyUp);
    document.addEventListener("mousemove", this._onMouseMove);
    document.addEventListener("wheel", this._onWheel, { passive: true });
    this.dom.addEventListener("mousedown", this._onMouseDown);
    this.dom.addEventListener("contextmenu", (e) => e.preventDefault());
  }

  // Overridden by main.js to sync the UI + know hotbar size.
  onHotbarChange = { count: 1 };
  setSelected(i) {
    this.selected = i;
    if (typeof this.onHotbarChange === "function") this.onHotbarChange(i);
  }

  // ---- block editing ---------------------------------------------------

  _target() {
    this.raycaster.setFromCamera(new THREE.Vector2(0, 0), this.camera);
    const hits = this.raycaster.intersectObjects(this.world.meshes(), false);
    for (const hit of hits) {
      if (!hit.face) continue;
      const n = hit.face.normal;
      // Step just inside the hit block along the inverse normal.
      const p = hit.point.clone().addScaledVector(n, -0.5);
      const bx = Math.floor(p.x), by = Math.floor(p.y), bz = Math.floor(p.z);
      if (this.world.getBlock(bx, by, bz) === BLOCK.AIR) continue;
      return {
        block: [bx, by, bz],
        place: [bx + Math.round(n.x), by + Math.round(n.y), bz + Math.round(n.z)],
      };
    }
    return null;
  }

  breakBlock() {
    const t = this._target();
    if (!t) return;
    this.world.setBlock(t.block[0], t.block[1], t.block[2], BLOCK.AIR);
  }

  placeBlock(type) {
    const t = this._target();
    if (!t) return;
    const [px, py, pz] = t.place;
    if (py < 0 || py >= WORLD_HEIGHT) return;
    if (this.world.getBlock(px, py, pz) !== BLOCK.AIR) return;
    // Don't place a block inside the player.
    if (this._intersectsPlayer(px, py, pz)) return;
    this.world.setBlock(px, py, pz, type ?? this.currentBlock());
  }

  currentBlock() {
    return this.hotbar[this.selected];
  }

  _intersectsPlayer(bx, by, bz) {
    const half = PLAYER_WIDTH / 2;
    const minX = this.pos.x - half, maxX = this.pos.x + half;
    const minY = this.pos.y, maxY = this.pos.y + PLAYER_HEIGHT;
    const minZ = this.pos.z - half, maxZ = this.pos.z + half;
    return (
      bx + 1 > minX && bx < maxX &&
      by + 1 > minY && by < maxY &&
      bz + 1 > minZ && bz < maxZ
    );
  }

  // ---- physics ---------------------------------------------------------

  _collides(x, y, z) {
    const half = PLAYER_WIDTH / 2;
    const minX = Math.floor(x - half), maxX = Math.floor(x + half);
    const minY = Math.floor(y), maxY = Math.floor(y + PLAYER_HEIGHT);
    const minZ = Math.floor(z - half), maxZ = Math.floor(z + half);
    for (let bx = minX; bx <= maxX; bx++)
      for (let by = minY; by <= maxY; by++)
        for (let bz = minZ; bz <= maxZ; bz++)
          if (isSolid(this.world.getBlock(bx, by, bz))) return true;
    return false;
  }

  update(dt) {
    // Clamp dt so a tab-out doesn't fling the player through the world.
    dt = Math.min(dt, 0.05);

    // Desired horizontal movement in view space.
    const forward = (this.keys.has("KeyW") ? 1 : 0) - (this.keys.has("KeyS") ? 1 : 0);
    const strafe = (this.keys.has("KeyD") ? 1 : 0) - (this.keys.has("KeyA") ? 1 : 0);
    const sprint = this.keys.has("ShiftLeft") || this.keys.has("ShiftRight");

    const sin = Math.sin(this.yaw), cos = Math.cos(this.yaw);
    // Forward is -Z in view space; convert to world XZ.
    let dx = (-sin * forward + cos * strafe);
    let dz = (-cos * forward - sin * strafe);
    const len = Math.hypot(dx, dz);
    if (len > 0) { dx /= len; dz /= len; }

    if (this.flying) {
      const speed = FLY_SPEED * (sprint ? 1.8 : 1);
      this.vel.x = dx * speed;
      this.vel.z = dz * speed;
      let vy = 0;
      if (this.keys.has("Space")) vy += 1;
      if (this.keys.has("ShiftLeft") || this.keys.has("ShiftRight")) vy -= 1;
      this.vel.y = vy * speed;
    } else {
      const speed = sprint ? SPRINT_SPEED : WALK_SPEED;
      this.vel.x = dx * speed;
      this.vel.z = dz * speed;
      this.vel.y -= GRAVITY * dt;
      if (this.onGround && this.keys.has("Space")) {
        this.vel.y = JUMP_SPEED;
        this.onGround = false;
      }
    }

    this._moveAxis("x", this.vel.x * dt);
    this._moveAxis("z", this.vel.z * dt);
    this._moveAxis("y", this.vel.y * dt);

    // Safety net: never fall out of the world.
    if (this.pos.y < -20) this.spawn();

    this._updateCamera();
    this._updateHighlight();
  }

  _moveAxis(axis, amount) {
    if (amount === 0) return;
    const p = this.pos;
    const prev = p[axis];
    p[axis] = prev + amount;
    if (this._collides(p.x, p.y, p.z)) {
      p[axis] = prev; // blocked → cancel this axis
      if (axis === "y") {
        if (amount < 0) this.onGround = true;
        this.vel.y = 0;
      }
    } else if (axis === "y" && amount < 0) {
      this.onGround = false;
    }
  }

  _updateCamera() {
    this.camera.position.set(this.pos.x, this.pos.y + EYE_HEIGHT, this.pos.z);
    const dir = new THREE.Vector3(
      -Math.sin(this.yaw) * Math.cos(this.pitch),
      Math.sin(this.pitch),
      -Math.cos(this.yaw) * Math.cos(this.pitch)
    );
    this.camera.lookAt(this.camera.position.clone().add(dir));
  }

  _updateHighlight() {
    const t = this._target();
    if (!t) { this.highlight.visible = false; return; }
    this.highlight.visible = true;
    this.highlight.position.set(t.block[0] + 0.5, t.block[1] + 0.5, t.block[2] + 0.5);
  }
}
