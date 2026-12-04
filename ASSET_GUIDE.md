# QLab asset guide

This guide captures the intended visual direction from the supplied references
without using their game assets, characters, maps, or interface. The Mossvale
prototype uses selected third-party sprites for foliage and NPCs. Lowharbor
uses supplied Schwarnhild beach props, Pixel Crawler terrain and cottage art,
and the owner-identified lighthouse sprite.

## Visual identity

- Aim for cozy fantasy with a colorful but tasteful palette. Warm villages and
  welcoming interiors can contrast with darker caves, ruins, and dungeons.
- Use a clear top-down or near-top-down view. Prioritize readable walkable
  routes, landmarks, and foreground/background separation.
- Build environments with layered detail—ground variation, paths, water,
  foliage, structures, and small points of interest—without obscuring
  navigation or characters.
- Give characters compact, expressive silhouettes and readable direction and
  action poses. Characters and important objects should remain legible against
  busy terrain.
- Let UI hierarchy be calm and practical: clear status and interaction
  feedback, legible labels, and warm framing where appropriate. Create an
  original layout, icon language, and typography; do not reproduce a reference
  game's UI.
- Establish QLab-specific shapes, motifs, characters, environments, and
  palette choices before content production.

## Pixel-art consistency

- Select and document a logical pixel scale before producing final art.
- Preserve hard pixel edges; avoid accidental blur, uneven scaling, and
  inconsistent outline weight.
- Use a shared palette and controlled value contrast so sprites read on both
  bright and dark terrain.
- Check assets at intended in-game scale, not only enlarged in an editor.
- Keep lighting, perspective, outline treatment, and detail density coherent
  across assets made by different contributors.

## Provisional dimensions and tiles

These are starting hypotheses for a prototype, not locked production
specifications:

- Tile grid: **16 x 16 logical pixels**.
- Character frame: approximately **16 x 24 or 16 x 32 logical pixels**,
  allowing sprites to extend above their ground footprint.
- UI and world sprites: size them to the same logical pixel scale, then use
  integer scaling where practical.
- Tile maps should align to a consistent grid; document intentional
  overhangs, animated tiles, and collision footprints separately.

Validate these choices in a browser with representative terrain and character
sprites before creating a large asset set. Do not upscale or resample source
art in a way that softens pixel edges.

## Folder and file conventions

Future original assets should be organized under `client/public/assets/`:

```text
assets/
  characters/
  environments/
  objects/
  items/
  enemies/
  audio/
  ui/
```

Create a category folder when it receives its first real asset; do not add
empty placeholder folders. Use descriptive lowercase names with hyphens or
underscores consistently, include dimensions or animation details only when
they aid identification, and keep source files alongside exported runtime
files when licensing and repository size allow.

Keep a small manifest or asset record with source/creator, license, attribution
requirements, modifications, and intended use. Do not commit unrelated source
archives or redundant exports.

## Lowharbor coast assets

- **Basic Tileset and Asset Pack / Beach Expansion v1.1** — Schwarnhild,
  [itch.io source](https://schwarnhild.itch.io/basic-tileset-and-asset-pack).
  The supplied `license_and_info.txt` permits commercial and non-commercial
  project use and editing, prohibits reselling or redistributing the assets
  (including modified assets), and says credit is appreciated but optional.
  Runtime files are stored under `client/public/assets/regions/lowharbor/` and
  are used as part of QLab's game. Runtime contributions are the dock, palms,
  rocks, shells, driftwood, crates, barrel, collectibles, and public bus. The
  bright turquoise shoreline atlas is inspected but is not repeated across
  the sea.
- The exact owner-identified lighthouse at
  `beach_expansion_v1.1/464b61c0-397d-4cba-9d38-9d3e6233ccfe.png` is a 128 x
  128 complete sprite and is used with its original pixels.
- Lowharbor cottages and the archive use the complete cottage artwork from
  Pixel Crawler's Village mockup. The inspected pack contains no standalone
  salt-glasshouse, drowned-archive, or Stormspire architecture; prior
  hand-drawn glasshouse, archive, and Stormspire shapes were removed instead
  of being represented as authentic pack art.
- **Public Bus.png** — user-supplied artwork from the project workspace. No
  separate creator or license terms accompanied this image; its use here is
  limited to the requested in-game transport stop.
- **Pixel Crawler NPC idle sprites** — existing project NPC assets used as
  interim, outline-free coastal residents until final character art is supplied.

## 32×32 RPG Animated Free Pack v2

- Local source: `resorces/32x32_rpg_animated_free_pack_v2/`; the pack's
  included `README.txt` documents 32×32 horizontal frames and per-frame
  durations. Its `LICENSE.txt` permits use in games and editing, while
  prohibiting redistribution of the art as files or packs and claiming
  authorship. The local pack does not identify its creator or an external
  source URL, so attribution beyond the pack name is not asserted here.
- QLab registers all eight weapon sheets (Scrap Sword, Neon Katana, Mecha
  Greatsword, Chainsaw Sword, Solar Blade, Void Blade, Vibro Blade, and Plasma
  Cleaver), plus Nature Cape, Storm Cape, and Small Health Potion. Weapon frame
  counts and per-frame durations follow the pack README. Player attack sprites
  use in-memory, one-pixel outline copies; the original pack files stay intact.
  The source pack remains in the project resource directory and is not
  published as a separate asset download.

## Animation requirements

- Define directional conventions (for example down, side, up) consistently.
- Plan idle and movement states before adding tools, attacks, emotes, or
  reactions; add actions only when a game feature needs them.
- Keep frame dimensions and character ground anchors consistent across a
  sequence.
- Use restrained, readable motion. Distinguish idle, locomotion, and action
  silhouettes; do not animate purely to imitate a reference.
- Document frame order, frame rate, loop behavior, and anchor points with
  each spritesheet or in its manifest entry.

## Environment requirements

Plan for reusable ground tiles, transitions/edges, walkable and blocked
surfaces, water, vegetation, landmarks, buildings/interiors, props, caves,
ruins, and dungeons as needs emerge. Provide clear collision/interaction
footprints separate from decorative pixels. Compose areas with navigable
routes and visual landmarks; vary detail density so essential objects remain
visible.

## UI requirements

Prioritize readable text, strong contrast, clear focus/selection states, and
consistent icon meaning. Design panels and interaction feedback for QLab's
own information architecture. Consider resizing and localization before
committing to fixed text widths. Do not copy the arrangement, icons, frames,
or typography of any reference game's interface.

## Licensing and provenance

- Prefer original work, commissioned work with written usage rights, or assets
  with a license compatible with this project and redistribution.
- Record the creator/source URL, exact license and version, required
  attribution, and any modifications before adding third-party assets.
- Do not use assets extracted from commercial games, screenshots, or the
  supplied reference images. References inform direction only.
- If license terms or provenance are unclear, do not add the asset until they
  are resolved. Preserve notices required by the license.

## Trail chest artwork

- Source: user-provided `chatassets/Retro Pixel Treasure Chests.png`.
- No external creator or license metadata was included with the supplied file.
- Runtime crops are lossless, nearest-neighbor source extracts: closed chest
  at `(181, 257)` with source size `596 x 483`; open chest at `(1028, 137)`
  with source size `593 x 603`. Neither crop is resized or recolored.

## Mossvale soundtrack prototype

The project owner supplied two distinct MP3 tracks for the Mossvale prototype.
The source files remain in the repository-level `audio/` folder; runtime
copies are stored at `client/public/audio/music/`:

- `mossvale-theme-01.mp3` — 3:04, 256 kbps.
- `mossvale-theme-02.mp3` — 3:33, 256 kbps.

The original files have different SHA-256 hashes and are treated as separate
tracks. Confirm redistribution rights and retain the original provenance
before shipping a public build.

## Whispering Hollow soundtrack

Two project-owner-supplied original tracks are copied byte-for-byte from the
repository's `Audio/` folder into `client/public/audio/music/`:

- `the-forgotten-sanctuary.wav` — Whispering Hollow and Ashen Ossuary
  exploration; native looping enabled.
- `the-world-beneath.mp3` — active hostile encounters in Whispering Hollow and
  Ashen Ossuary; native looping enabled.

`SoundtrackController` assigns these tracks to dedicated
`whispering-hollow` and `hollow-combat` zones. Both connected scenes share the
same regional zone so room transitions preserve the current track. Other
Mossvale, Merebridge, and interior assignments remain on their existing zones.

## Mossvale prototype assets

The Mossvale scene uses original, temporary pixel-art textures drawn by
`client/src/world/pixelArt.ts`. The landscape composition and placement are
defined in `client/src/world/MossvaleWorld.ts`. These code-rendered visuals
are a prototype, not final production art.

Selected runtime sprites from **Pixel Crawler - Free Pack** by **Anokolisa**
are used for selected NPCs, woodland foliage, and The Copper Ladle's prep
counters, animated grill and pan, static cookware, produce, meat, herbs, and
dining furniture. The pack's `Terms.txt` is retained
beside the assets: attribution is optional but appreciated, alterations are
allowed, the assets themselves may not be sold or marketed as a standalone
final product, and functional use in projects (including commercial products)
is allowed. Do not redistribute the pack as a standalone asset product.
Unused source exports should not be copied into runtime assets.

### Siltglass Aquifer bat

The Siltglass Aquifer uses the **Bat** from **Dark Fantasy Enemies 2D Pixel
Art** by **MonoPixelArt**, from the free version. Source listing:
<https://monopixelart.itch.io/dark-fantasy-enemies-asset-pack>. The creator
allows use in projects, commercial or non-commercial, and prohibits reselling,
redistributing, or modifying the artwork. QLab keeps the eight source PNG
sheets intact in `client/public/assets/enemies/mono-pixel-art/bat/` and uses
them as in-game character animations; do not repackage these files as a
standalone asset pack or edit their pixels. The clean and VFX exports are
provided by the pack; QLab uses the original VFX exports for this bat.

All bat sheets use 64 x 64 frames with no spacing. Frame counts by animation:
Attack1 8, Attack2 11, Die 12, Hurt 5, IdleFly 9, Run 8, Sleep 3, WakeUp 16.
IdleFly and Run loop at 10 and 14 fps; attack and hurt clips play once; Sleep
loops at 7 fps; WakeUp plays once at 16 fps; Die plays once at 12 fps. The
source images are copied without pixel edits or resampling.

A possible future nature tileset was identified for evaluation:

- **Mini Meadow**, by myobln: <https://myobln.itch.io/game-assets>
- The source page describes a 16 x 16 pixel-art nature set with grass, dirt,
  sand, water, shore tiles, and small props under **CC0-1.0**.
- It was reviewed as a candidate, not downloaded or used. Recheck the
  original source page and the included license/readme before adopting any
  files; QLab's palette, world art, and production needs may not fit it.

  The current wayhouse exterior, route-map interior, and enlarged temporary
  character rendering remain presentation prototypes. Character source frames
  are 24 x 32 pixels and currently render at 1.5x; this is a playtest scale, not
  a final asset specification. Reassess it against the chosen coherent art set
  and actual screen framing before locking production dimensions.

## Siltglass Vault assets

### Ashen Ossuary flooring reconstruction

The supplied 1536 x 1024 PNG at `chatassets/a_clean_high_resolution_pixel_art_tileset_image_o.png` is the owner-confirmed flooring reference. It is a custom transparent atlas, not a fixed grid. `scripts/extract-ossuary-tileset.mjs` segments alpha-connected artwork at alpha 40, crops each piece with transparent padding, and records source bounds in
`client/public/assets/environments/ashen-ossuary/asset-manifest.json`. The
original PNG remains untouched. The extraction contains 35 floor panels, 2
  ritual inlays, 6 arena platforms, 34 architecture modules, 6 loose rubble
  pieces, two exact-bound square-stone crops, and two half-size repeat variants
  (87 runtime-ready PNGs total). The manifest records source SHA-256
  `1e0e2a393757fa314177f32c70cf3b8fc0fa6d95f0e45bb2b8647b451cefe303`.
  The original PNG is not modified.

  The floor repeats source panel 05, the square and rectangular block design,
  as a 59 x 57 px tile. The extracted 130 x 127 px panel has a 6px frame trim;
  the remaining 118 x 115 px art is reduced with nearest-neighbor sampling.
  Panel 06 is retained as a second square-stone variation at 54 x 57 px. Moss,
  cracked stone, purple corruption, and blood panels appear as twelve sparse,
  half-scale accents across both chambers. The Warden arena uses the native-size plain stone
platform; the Necromancer arena uses the native-size carved circular ritual
platform, which supplies its stone boundary and central markings without an
enlarged symbol overlay.

  In `EchoingDepthsScene`, floor tiles, small wear accents, and both circular
  arena floor images use consecutive ground layers (-990, -989, -988). The
  circle artwork previously used a fixed depth of 486, which placed its upper
  half over characters whose y depth was lower. Both circles now stay on the
  ground-feature layer while the player and enemies retain their y-based depth
  sorting, keeping every character above the floor. Only the Ossuary scene's
  decorative fire/furnace props, gate art, and loose ritual clutter were
  removed; the cache, red candle ring, boss circle, and functional return
  interaction remain.

### Ashen Ossuary wall architecture

The owner-supplied `chatassets/Gothic Dungeon Wall Tileset.png` is a 1536 x
1024 RGBA atlas. `scripts/extract-ossuary-walls.mjs` identifies its five
alpha-connected wall designs at threshold 40, extracts their exact bounds with
2px transparent padding, and records the source SHA-256 and dimensions in
`client/public/assets/environments/ashen-ossuary/wall-panels/asset-manifest.json`.
The PNGs remain unresized and unrecolored.

`EchoingDepthsScene` uses all five designs in a native-pixel composite strip
along the northern edge. The nine-crop sequence overlaps only the extracted
two-pixel transparent margins to make clean joins; the composite renders at
0.35x and its bottom edge sits on the floor's 57px tile grid at y=171. It spans
the full 1280px world width. A separate invisible collider shares that front
edge and blocks the player only; enemies and projectiles do not use it. The
central and lower areas remain open. Only the four technical world-edge blockers
remain; internal room boundaries and broken partitions
were removed. The return interaction, cache, summoning circle, and six red
candles are preserved.

The image was supplied by the project owner; no separate source license text
was included with it. Keep the supplied source file and the bounds manifest
with the project so its provenance and unmodified artwork remain traceable.

The Necromancer boss uses **Necromancer (Free)** by **CreativeKind** from the
free version of the Dark Fantasy Enemies pack:
<https://creativekind.itch.io/necromancer-free>. The creator permits use in
commercial and non-commercial projects; the artwork may not be resold or
redistributed as an asset. QLab stores the original, unmodified sheet at
`client/public/assets/enemies/creativekind/necromancer/` and serves it as an
in-game character, not as a standalone pack. The source sheet is 2720 x 896 px,
laid out as 17 columns by 7 rows of 160 x 128 px cells: Idle 8, Run 8,
Attack 1 13, Attack 2 13, Attack 3 17, Hurt 5, Death 10. The runtime uses
8 fps for looping idle, 10 fps for run, 14–16 fps for attacks, 16 fps for hurt,
and 12 fps for death. The red projectile animation uses source cells 42–44
from the Attack 1 row; source pixels are not recolored or edited.

The dungeon overhaul reviewed the Pixel Crawler Sawmill sheets. They depict a
large workshop machine and its level upgrades, so they are not used in the
ancient counterweight vault; importing them here would suggest unrelated
industrial machinery rather than improve the dungeon's visual language.

The Siltglass Vault also uses selected, original 16 x 16 static sprites from
**The Dark Ritual starter pack** by **BigWander** (free version):
<https://bigwander.itch.io/the-dark-ritual>. Its listing permits personal and
commercial project use and modification, while prohibiting resale,
repackaging/redistribution (including modified assets), use in templates,
AI training, and crypto/NFT/P2E/meta uses. Credit is requested/encouraged.
QLab includes 26 individually selected PNGs in
`client/public/assets/environments/bigwander/` for in-game decoration. Their
pixel data is unchanged; names were normalized for runtime loading. The props
are static (the source sheet is 160 x 128, 10 x 8 cells at 16 x 16; the
Aseprite project is a single static frame). This pack supplies no environment
tiles and no candle-fire animation. QLab does not include the preview, full
source archive, or full sprite sheet in runtime assets. Keep these individual
sprites as part of the functioning game and do not distribute them as an
asset pack.

The Vault additionally uses the original **Pixel Crawler - Free Pack** furnace
variants (`Bricks_01`, `Stone_03`, `Iron_03`) and `Bonfire_10` spritesheets for
room-specific structure variety and a second ember animation. Runtime slicing
uses 32 x 32 frames: the furnace sheets are 2 x 3 or 3 x 4 grids respectively;
Bonfire_10 is 6 horizontal frames. Source pixels are not resampled.

### Combat equipment and world feedback

The existing weapon set has four distinct roles: Ashwood Staff (18 damage, 58
range, 360 ms cooldown, broad arc), Creekstone Spear (24, 80, 280 ms, narrow
thrust), Bonebound Blade (36, 66, 410 ms, wide arc), and Quartz Edge (44, 74,
340 ms, wide arc). Because reach, arc, cooldown, and knockback vary, raw damage
alone is not a fair comparison. Quartz Edge currently has the strongest
damage/reach combination, while the spear favors quick, accurate spacing. The
Siltglass Maul (30 damage, 62 range, 560 ms cooldown, 365 knockback) is a slower
crush sidegrade with a short stone impact ring. It is crafted from the
Counterweight Shard, three Bone Shards, and four Creekstone; the shard is found
in a once-per-save cache in the Siltglass Vault. It reuses the supported Crush
animation and does not add an unsupported player frame set.

The player outline is generated around transparent neighbors of each tinted
runtime frame, leaving the original opaque character pixels and frame bounds
unchanged. Mossvale, Hollow, and Vault footsteps emit sparse surface-colored
pixel dust alongside the existing surface-aware step sounds. Mossvale NPCs
and nearby non-boss enemies use one brief, approach-triggered bubble at a time;
each speaker has a cooldown and avoids repeating the previous line. Existing
NPC/enemy shadows and idle/wake animations, enemy aggro behavior, hit flashes,
knockback, and combat particles remain on their existing systems.

### Lowharbor Reach reconstruction

Lowharbor's base sand uses one clean 80 x 32 swatch from Pixel Crawler's
`Environment/Tilesets/Floors_Tiles.png`. Alternating it with the warmer packed
ground swatch made the beach read as a striped rug, so the packed-ground road
overlay was removed. The narrow shoreline edge uses a restrained source-art
band. The open-water surface uses a 16 x 16 water-only crop from each of the
four original `Water.aseprite` frames (100 ms each); the changing frames are
cycled across the sea, while the complete 96 x 80 island animation remains a
separate authored feature. These are source-art crops at native pixel scale.

The coastal cottages and archive use the roof/wall art and matching door/window
layer crops from Pixel Crawler's `MockUps/Village.aseprite`; nearby tree, fence,
and garden pixels are excluded from the building crop. The lighthouse uses the exact
128 x 128 source image supplied in the Beach expansion at
`beach_expansion_v1.1/464b61c0-397d-4cba-9d38-9d3e6233ccfe.png`; it is shown
with nearest-neighbor pixel rendering and a separate ground shadow. The Beach
expansion license permits commercial and non-commercial project use, editing,
and requires that the artwork not be resold or redistributed; attribution is
appreciated. Pixel Crawler's Terms.txt permits commercial project use and
optional credit, and prohibits selling or redistributing the pack as a
standalone asset. The runtime copies are used only within QLab.

The inspected pack contains no standalone Stormspire, salt-glasshouse, drowned
archive, or lighthouse tower architecture beyond the owner-identified
lighthouse sprite. Lowharbor's former hand-drawn glasshouse, archive, and
Stormspire building shapes were removed. The existing Stormspire encounter
area remains open for the boss; no substitute tower art was fabricated.

Lowharbor's theme and ambient recordings are supplied project audio copied to
`client/public/audio/music/lowharbor-theme.mp3` and
`client/public/audio/ambient/`. The music file is the supplied “The Path to
the Sunken Ruin”; the ambient files are the supplied sea-waves and seagulls
recordings. No generated or replacement coastal recordings are included.

