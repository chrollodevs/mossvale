---
name: mossvale-pixelfx
description: Use pixelfx (patch-gg/pixelfx) as a technical and artistic reference for Mossvale's Phaser 3.90 + TypeScript pixel-art VFX, animations and sprite sheets. Covers the repo's architecture (code-driven effects, two-buffer color+light, seeded determinism, acts), how to render/export Aseprite-style sprite sheets, how to port effects to Phaser 3.90/TS, when to use sheets vs procedural effects, Mossvale's server-authoritative and depth/collision/origin constraints, and MIT licensing/attribution. Use when adding or improving combat VFX, weapon/enemy/boss effects, shockwaves, projectiles, fire/explosions/lightning/magic/nature/water/weather, pickups, UI feedback, or any Mossvale effect/animation/sprite-sheet task.
license: MIT (reference repo); see NOTICE for adapted portions
---

# Mossvale + pixelfx

`pixelfx` is an external reference library (MIT) of 244 code-driven pixel-art effects. Use it as a
**reference and source of technique**, not as a runtime dependency inside Mossvale. This skill explains
its architecture, how to render/adapt effects, and Mossvale's hard constraints. **Always consult the
actual source files** in a pixelfx checkout; this summary is a map, not a substitute.

## Source & local checkout

- Repo: `https://github.com/patch-gg/pixelfx` (package `pixelfx`, MIT, Node >=18, no runtime deps).
- Keep reference material **outside** Mossvale's runtime assets. Clone next to the project (not into
  `client/public`):
  `git clone --depth 1 https://github.com/patch-gg/pixelfx` (e.g. into a scratch/`reference` folder
  that is git-ignored). Do not copy the whole repo into Mossvale.
- Tools are plain Node (no install): `node tools/render.mjs <id>` writes `records/<id>/contact.png` —
  open it; the contact sheet is how you "see" every effect. `--sheet` exports a sprite sheet + JSON,
  `--gif`/`--mp4` show motion, `node tools/list.mjs <words>` searches, `node tools/check.mjs <id>`
  catches spills/seams/unseeded randomness/slow frames.

## Architecture (what the code actually does)

- One effect = one file `src/fx/<category>/<name>.js`, no images, imports only `src/core`.
- **Two buffers per frame** (`src/core/fx.js` `createFrame`): `color` (opaque/dithered/translucent
  pixels) and `light` (additive glow). `composite()` merges color over a background then adds light.
  Hot things read as hot because of the light buffer.
- **Two effect kinds:**
  - *Simulated* — `export function create(o)` → `{ update(dt), draw(p), drawBack?(p) }`; steps real
    particles/debris/lights (120 Hz sub-stepping in `createFx`). Most one-shots (impacts, explosions).
  - *Pure* — `export function draw(p, t, o)` (+ `drawBack`); the frame is a function of `t` alone, so
    loops are seamless. Auras, portals, beams, water, critters.
- **Determinism:** every random value comes from a seeded `Rng(o.seed)`; never `Math.random()`/`Date`.
- **Local space:** (0,0) is the anchor (feet / impact point / torch base / muzzle); +x right, +y down,
  1 unit = 1 px. The `Painter` places/mirrors (`flip`)/rotates (`angle`) the effect. Directional effects
  face right; ground effects stand on y=0.
- **Palettes:** any effect takes `palette` (dark→bright hex ramp). `src/core/color.js` `PAL` has ~30
  ramps (fire, ember, lava, smoke, dust, ice, water, electric, volt, poison, holy, heal, arcane, shadow,
  blood, earth, stone, gold, leaf, wood, metal, bone, neon, cyber, matrix, candy, night). Recolor without
  touching code: `--opts '{"palette":["#102","#215","#43a","#8cf","#fff"]}'`. `fit(ramp,n)` resamples.
- **Painter API** (`src/core/painter.js`): `dot/px`, `disc`, `line/polyline`, `beam`, `circle/ellipse/
  ring/arc`, `rect/poly/tri`, `glow/glowLine/glowRing`, `shade(x0,y0,x1,y1,fn)` (per-pixel), `blend`
  (translucent), `sprite`, `text`, `mask/outline`. Color fades use a 4x4 Bayer threshold; light is additive.
- **Particles/sim** (`src/core/sim.js`, `particles.js`): `Particles`, `Bits`, `Lights`, `Blazes`, types
  `P.{SPARK,MOTE,STREAK,FLAKE,VAPOUR,DUST,STAR,EMBER,SMOKE,FIRE,BRAND,GRIT}`, flags `PF.{SMOKES,BIG,BACK}`,
  helpers `sparkle/flare/band/crystal`, `GRAVITY`, `FIRE_RAMP`, `SMOKE_RAMP`; closed-form `fly()` for
  scrubbable/loopable motion.
- **Acts** (`src/core/act.js`, `rig.js`): a hit needs a body. `export const act` declares wind-up poses
  (before t=0), a release pose, `hits:[{t, stop, shake, amp, push, straw}]` (hit-stop seconds), and
  recovery. `src/fx/moves/` chains effects into full attacks (arrow shot, dash strike, ground pound…).
  The 24x38 stock character is a neutral 3D skeleton rendered to pixels; `skeleton(pose)`/`posedParts`.

## Categories (ids to search)

moves, fire, explosions, water, ice, lightning, scifi, melee, impacts, projectiles, spawn (spawn/death),
arcane, holy, shadow, status, nature, weather, ui, pickups, transitions, critters. ~11-14 effects each.
Read `docs/CATALOG.md` for the full list; `docs/AUTHORING.md` for the contract and quality bar.

## Adapting to Phaser 3.90 + TypeScript

Two viable paths; choose per effect.

1. **Sprite sheet (preferred for one-shots and most Mossvale VFX).**
   `node tools/render.mjs <id> --sheet` → transparent PNG grid + Aseprite-style JSON
   (`frames`, `meta.pixelfx{fps,loop,columns,pivot,...}`). Import into Phaser with the **atlas loader**
   (`this.load.atlas(key, png, json)`), set origin to `meta.pixelfx.pivot`, play at `meta.pixelfx.fps`,
   nearest-neighbor/no-mipmaps (`pixelArt:true`). Glow is baked as color+alpha (reads additive on dark
   scenes). Register sheets under `client/public/assets/...` and load in the scene `preload`. Reuse
   Phaser's existing animation registration pattern (see `client/src/world/packAssets.ts`,
   `createPackAnimations`, and `createPixelTexture` in `client/src/world/pixelArt.ts`).
2. **Port the code (for effects that must follow a moving target or recolor at runtime).**
   Copy `src/core` + the effect file into a TS module; keep the two-buffer idea, the 4x4 Bayer threshold
   and palette-ramp lookups. Render the JS original and the port side by side to confirm they match.
   In Phaser, either upload the composited RGBA to a `CanvasTexture` each frame, or draw into a
   `Phaser.GameObjects.RenderTexture`. Prefer a small fixed pool of reusable effect instances.

Never paste pixelfx's stock character art into Mossvale; use Mossvale's own sprites and read only the
timing (`act`/`meta.pixelfx.act`: windup, recovery, hits[].t/freeze).

## When to use sprite sheets vs procedural

- **Sprite sheet:** fixed-camera one-shots (impacts, explosions, pickups, UI numbers, spawn/death),
  effects that don't need per-instance runtime color, and anything shipped to non-JS engines.
- **Procedural/port:** effects that track a moving entity, need runtime recolor/tint per cast, or must
  react to live gameplay state. Also use procedural for looping ambient (water, fire, fireflies) where a
  long sheet is wasteful.
- When unsure, start with a sheet; port only if tracking/recolor requirements appear.

## Mossvale integration constraints (mandatory)

- **Server-authoritative:** combat/damage stay on the server (`server/src/rooms/MossvaleRoom.ts`,
  `shared/src/enemies.ts`, `shared/src/multiplayer.ts`). VFX are **cosmetic and local**, generated from
  meaningful gameplay events/messages the client already receives. Do **not** sync every particle/frame
  and do **not** move authority to the client to simplify an effect.
- **A visual must never imply an attack that the combat system did not execute**, and must match the
  real damage timing/hitbox. Read the weapon/enemy attack code first (see atlas).
- **Preserve presentation invariants:** tree/prop depth = `setDepth(y)` (base-y sorting), texture origins
  (base 0.5/0.92, canopy 0.5/1), placement, collision (`addObstacle`), player occlusion. Effects that
  overlay the world must respect depth and not alter collision/movement.
- **Palette identity:** keep Mossvale's warm, cozy palette; use pixelfx ramps recolored to Mossvale hues
  rather than the default neon ramps.
- **Performance:** pool effect instances/sprites; avoid per-frame allocations and hundreds of live
  sprites; no ground-texture rebuild during play (see `MossvaleWorld.ts`).
- **No unrelated refactors** during effect work; preserve all uncommitted work; no commits/pushes unless
  asked.

## Creating original effects inspired by pixelfx (do not copy assets)

1. Write a one-line art direction (what, how it moves, palette, timing).
2. Find the 2-3 closest effects (`node tools/list.mjs`), read their files, and borrow **techniques**
   (Particles/Bits for sparks/smoke/debris, `p.disc` for translucent volumes, `cycle`/`tileFbm` for
   seamless loops, top-left light + hard ramp steps, 1-2 frame white hero frame, fast-in/slow-out easing).
3. Draft 3-5 variants (`node tools/new.mjs <cat>/<name>`), render, and judge contact sheets like a picky
   pixel artist; fix the worst thing and re-render (>=3 rounds). `check.mjs` must pass.
4. Recreate **generic motifs only** — never a specific game's sprites, characters or logos.
5. Add an `act` if a character is involved; keep hit keys on the effect's own constants.

## Licensing & attribution

- pixelfx is **MIT** (code + effects), commercial use allowed. `LICENSE`: Copyright (c) 2026 Patch and
  Hugo Duprez. `NOTICE.md`: `src/core/sim.js` + some effects adapt Hugo Duprez's Sprite Fusion VFX (MIT);
  `src/core/act.js` adapts Hollow Crown (MIT, rehan-remade). The `gallery/fonts` Patch Pixel font is
  **not** MIT — do not ship it.
- If you adapt a specific recipe, keep a two-line credit at the top of the Mossvale file:
  `// Adapted from pixelfx <category>/<name> (https://github.com/patch-gg/pixelfx), MIT License.`
  Record any shipped pixelfx-derived asset's provenance in the project asset manifest.

## Future sessions

Read the real source in a pixelfx checkout before relying on this map. Start at `README.md`,
`docs/AUTHORING.md`, `docs/CATALOG.md`, `src/core/{fx,painter,color,sim,particles,act}.js`, and the
reference effects `src/fx/melee/sword-slash.js`, `src/fx/ice/frost-nova.js`,
`src/fx/explosions/small-explosion.js`.