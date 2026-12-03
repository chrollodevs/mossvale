# QLab asset guide

This guide captures the intended visual direction from the supplied references
without using their game assets, characters, maps, or interface. The Mossvale
prototype uses a small selection of third-party sprites for foliage and NPCs;
all other scene art remains original temporary code-drawn art.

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

## Mossvale soundtrack prototype

The project owner supplied two distinct MP3 tracks for the Mossvale prototype.
The source files remain in the repository-level `audio/` folder; runtime
copies are stored at `client/public/audio/music/`:

- `mossvale-theme-01.mp3` — 3:04, 256 kbps.
- `mossvale-theme-02.mp3` — 3:33, 256 kbps.

The original files have different SHA-256 hashes and are treated as separate
tracks. Confirm redistribution rights and retain the original provenance
before shipping a public build.

## Mossvale prototype assets

The Mossvale scene uses original, temporary pixel-art textures drawn by
`client/src/world/pixelArt.ts`. The landscape composition and placement are
defined in `client/src/world/MossvaleWorld.ts`. These code-rendered visuals
are a prototype, not final production art.

Selected runtime sprites from **Pixel Crawler - Free Pack** by **Anokolisa**
are copied under `client/public/assets/third-party/pixel-crawler/` and used
for selected NPCs and woodland foliage. The pack's `Terms.txt` is retained
beside the assets: attribution is optional but appreciated, alterations are
allowed, the assets themselves may not be sold or marketed as a standalone
final product, and functional use in projects (including commercial products)
is allowed. Do not redistribute the pack as a standalone asset product.
Unused source exports should not be copied into runtime assets.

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

