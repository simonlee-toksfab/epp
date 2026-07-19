// Craftbox — bootstraps the renderer, world, player, and UI.

import * as THREE from "three";
import { World } from "./world.js";
import { Player } from "./player.js";
import { HOTBAR, BLOCK_INFO, getTextureCanvas, faceTexture } from "./blocks.js";

const canvas = document.getElementById("game");
const overlay = document.getElementById("overlay");
const playBtn = document.getElementById("playBtn");
const hotbarEl = document.getElementById("hotbar");
const fpsEl = document.getElementById("fps");
const coordsEl = document.getElementById("coords");

// ---- renderer / scene ---------------------------------------------------

const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);

const scene = new THREE.Scene();
const SKY = 0x87ceeb;
scene.background = new THREE.Color(SKY);
scene.fog = new THREE.Fog(SKY, 40, 110);

const camera = new THREE.PerspectiveCamera(72, window.innerWidth / window.innerHeight, 0.1, 1000);

const sun = new THREE.DirectionalLight(0xffffff, 1.7);
sun.position.set(0.6, 1, 0.4);
scene.add(sun);
scene.add(new THREE.HemisphereLight(0xbfe3ff, 0x5a4a35, 0.9));
scene.add(new THREE.AmbientLight(0xffffff, 0.25));

// ---- world / player -----------------------------------------------------

const world = new World(scene, { seed: 20260719, radius: 6 });
world.generate();

const player = new Player(camera, world, canvas);
player.hotbar = HOTBAR;

// ---- hotbar UI ----------------------------------------------------------

function buildHotbar() {
  hotbarEl.innerHTML = "";
  HOTBAR.forEach((block, i) => {
    const slot = document.createElement("div");
    slot.className = "slot" + (i === player.selected ? " active" : "");
    slot.dataset.index = i;

    const tile = faceTexture(block, "side");
    const src = getTextureCanvas(tile);
    const c = document.createElement("canvas");
    c.width = c.height = src.width;
    const ctx = c.getContext("2d");
    ctx.imageSmoothingEnabled = false;
    // Draw a checkerboard behind transparent tiles (glass) so they read.
    if (BLOCK_INFO[block].transparent) {
      ctx.fillStyle = "#3a4a55";
      ctx.fillRect(0, 0, c.width, c.height);
    }
    ctx.drawImage(src, 0, 0);

    const num = document.createElement("span");
    num.className = "num";
    num.textContent = i + 1;

    slot.appendChild(c);
    slot.appendChild(num);
    slot.title = BLOCK_INFO[block].name;
    hotbarEl.appendChild(slot);
  });
}

function refreshHotbar(i) {
  [...hotbarEl.children].forEach((el, idx) => el.classList.toggle("active", idx === i));
}

const hotbarHandler = (i) => refreshHotbar(i);
hotbarHandler.count = HOTBAR.length;
player.onHotbarChange = hotbarHandler;
buildHotbar();

// ---- pointer lock / pause ----------------------------------------------

playBtn.addEventListener("click", () => canvas.requestPointerLock());

document.addEventListener("pointerlockchange", () => {
  player.locked = document.pointerLockElement === canvas;
  overlay.classList.toggle("hidden", player.locked);
  if (!player.locked) player.keys.clear();
});

// ---- resize -------------------------------------------------------------

window.addEventListener("resize", () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

// ---- loop ---------------------------------------------------------------

let last = performance.now();
let fpsAccum = 0, fpsFrames = 0;

function animate(now) {
  requestAnimationFrame(animate);
  const dt = (now - last) / 1000;
  last = now;

  if (player.locked) player.update(dt);
  renderer.render(scene, camera);

  // HUD (throttled).
  fpsAccum += dt; fpsFrames++;
  if (fpsAccum >= 0.4) {
    fpsEl.textContent = `${Math.round(fpsFrames / fpsAccum)} fps`;
    fpsAccum = 0; fpsFrames = 0;
    coordsEl.textContent =
      `x: ${player.pos.x.toFixed(1)}  y: ${player.pos.y.toFixed(1)}  z: ${player.pos.z.toFixed(1)}`;
  }
}
requestAnimationFrame(animate);
