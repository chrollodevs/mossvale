# Mossvale Stone-Art Style Reference

A reusable pixel-art style guide distilled from the Mossvale town-fountain
refinement. Use it to keep future stone assets — **especially the plaza
flooring** — visually consistent with the established direction. This is a
description of technique only; it does not change any existing asset.

The guiding rule: **handcrafted pixel art, never realistic or illustrated.**
Volume comes from deliberate pixel clusters and coherent color ramps, not from
gradients, blur, or dense noise.

## 1. Pixel scale and cluster size

- Author at 1:1 game pixels (the project renders with `pixelArt: true` and
  `roundPixels: true`, i.e. nearest-neighbour). Never rely on fractional scaling
  for "size"; redraw at the target integer size instead.
- Work in **1px clusters** for edges and detail, **2–4px clusters** for body
  shading. Avoid single-pixel speckle as a texture crutch; group tones into
  readable shapes.
- Keep silhouettes chunky and legible at gameplay zoom. If a detail only reads
  when zoomed in, it is too small — simplify it.

## 2. Color palette and tonal ramps

- Use a **short, ordered ramp** per material (stone uses 6 steps, water 5).
  Each step is a deliberate hue/value shift, not an arbitrary color.
- Stone ramp (dark → light), reused by the fountain:
  `#37352f, #4a473f, #5f5b51, #747066, #8b867a, #a29c8e`.
- Water ramp (dark → light):
  `#2c5654, #356866, #43807c, #5fa39c, #8fd0c4`.
- Outline tone is a **dark warm neutral** drawn from the same family as the
  stone, not pure black: `#2b2822`.
- Lit-edge highlight sits **one step above the lightest ramp entry**:
  `#b4ad9d` for stone.
- Keep the palette muted and earthy so assets sit *beneath* characters, props
  and effects rather than competing with them.

## 3. Light direction

- One consistent light source: **upper-left**.
- Surfaces and edges facing up-left are lighter; faces pointing down-right are
  darker. Apply this rule everywhere on a single asset — never mix directions.
- Top-facing rims and ledges catch the most light; undersides and the lower body
  fall into shadow.

## 4. Outlines (the key craft pass)

- Give **structural silhouettes a clean 1px contour**, not a thick border and
  not an outline on every interior pixel.
- Make the outline **directional**, working with the shading:
  - edges whose outward normal points up-left → **lit rim** (`#b4ad9d`);
  - all other silhouette edges → **dark contour** (`#2b2822`).
- Let the outline follow the real geometry: rounded corners and curved stone
  edges are expressed as short pixel clusters that step around the curve, never
  a smooth anti-aliased arc.
- Use the contour to **separate foreground from background** forms — e.g. the
  pedestal's outline cutting into the basin behind it makes the overlap read.
- Pay special attention to rims, the pedestal, the upper bowl, brackets, and
  every transition between two stone surfaces.

## 5. Rounded stone surfaces via pixel clusters

- Build rounded forms from **superellipse regions** (a `|dx|^p + |dy|^p <= 1`
  test) with a high exponent (~4) for boxy-but-rounded blocks and a low exponent
  (~2) for rounder bowls/knobs.
- **Perturb the radius per pixel** with a hash so edges are irregular and leafy,
  not mechanically smooth.
- Shade each region with a top-left luminance gradient plus a **lower-body
  shadow band** and a small hash-jitter for clustered texture.

## 6. Highlights and shadow placement

- **Shadows** pool *beneath* rims, ledges and overlapping structures (undersides
  of the upper bowl, the basin's lower body, under the pedestal's moulding).
- **Midtones** carry the main stone faces.
- **Warm highlights** sit on up-left-facing planes and along lit rims.
- Add **subtle intermediate tones** between ramp steps at transitions so rounded
  forms feel dimensional without resorting to a gradient.

## 7. Material treatment

- Stone: matte, cool-warm gray-beige; depth from joints/bevels and directional
  light, never from shine.
- Water: a separate cool ramp; **dark edge** where it meets stone, **lighter
  toward the top** (catching sky light); motion shown with travelling highlight
  beads and expanding ripple rings, not by redrawing the whole surface.

## 8. What makes this style read as "good pixel art"

- Restraint: a small palette, few clusters, no noise.
- Consistency: one light direction, one ramp logic across the whole asset.
- Intentional edges: the outline is designed, directional, and structural.
- Readability at 1:1: the form is legible at gameplay zoom without zooming in.
- Life without clutter: animation (for water) is calm and continuous, using a
  few moving highlights rather than heavy per-frame redraws.

## Applying this to the plaza flooring (later task)

When the floor is eventually refined, **preserve its exact stone arrangement,
tile structure, dimensions and layout**. Change only the artistic treatment:
rebuild the paving with the same directional 1px outline logic, the muted stone
ramp, top-left light, lower-joint shadow, and clustered (not speckled) texture
described above, so the floor and the fountain read as one coherent stone family.