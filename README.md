# Craftbox 🟩

A tiny, self-contained **Minecraft-style voxel game** that runs in the browser.
Procedurally generated terrain, breakable/placeable blocks, first-person physics,
trees, water, and a hotbar — all in a few hundred lines of vanilla JavaScript with
[Three.js](https://threejs.org/).

![Craftbox screenshot](docs/screenshot.png)

## Play

No build step, no install. Because it uses ES modules, it must be served over HTTP
(opening `index.html` via `file://` won't work):

```bash
# from the repo root, pick any static server:
python3 -m http.server 8000
#   ...then open http://localhost:8000/

# or with Node:
npx serve .
```

Then click **Play** to lock the mouse and start.

## Controls

| Input | Action |
| --- | --- |
| `W` `A` `S` `D` | Move |
| `Space` | Jump (or fly up) |
| `Shift` | Sprint (or fly down) |
| Mouse | Look around |
| Left click | Break block |
| Right click | Place block |
| `1`–`7` / scroll | Select block |
| `F` | Toggle fly mode |
| `Esc` | Pause / release mouse |

## Features

- **Procedural terrain** built from seeded Perlin/fBm noise — hills, beaches,
  lakes at sea level, and scattered trees.
- **7 block types** (grass, dirt, stone, wood, planks, brick, glass) with
  **procedurally drawn pixel-art textures** — zero image assets ship with the game.
- **Chunked meshing** with hidden-face culling and cross-chunk boundary handling;
  edits rebuild only the affected chunks.
- **AABB physics** — gravity, jumping, per-axis collision resolution, sprint, and
  a creative fly mode.
- **Raycast block editing** with a targeting highlight; blocks won't be placed
  inside the player.
- **Transparency** handled for water (semi-transparent), glass, and cut-out leaves.

## Project layout

```
index.html          Entry point + import map
src/
  main.js           Renderer, scene, lighting, UI, game loop
  world.js          Chunk storage, terrain generation, mesh building
  player.js         First-person controls, physics, block interaction
  blocks.js         Block registry + procedural texture generation
  noise.js          Seedable Perlin noise + fBm
  style.css         HUD, hotbar, and menu styling
  vendor/           Three.js (vendored, no CDN needed)
```

## How it works

The world is stored as a `Map` of 16×16×48 chunks of block IDs. Terrain height
comes from fractal Brownian motion over Perlin noise (`noise.js`). Each chunk is
meshed by walking its blocks and emitting only the cube faces that border air or a
transparent neighbour, grouping faces by texture into `BufferGeometry` batches
(`world.js`). The player is an axis-aligned box moved one axis at a time against the
voxel grid so collisions resolve cleanly (`player.js`). Breaking and placing use a
short raycast from the camera against the chunk meshes.

Built with [Three.js](https://threejs.org/) r160 (MIT).
