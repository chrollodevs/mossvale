import Phaser from "phaser";

import type { FootstepSurface } from "../audio/GameAudioController";
import { EnvironmentMotion } from "../systems/EnvironmentMotion";
import type { GatherableResource } from "../systems/GatheringSystem";
import { createPackBuildingTextures } from "./BuildingComposer";
import { createMossvaleTextures, createPixelTexture, PAVING_TILE } from "./pixelArt";
import { mossvaleRiverObstacles } from "../../../shared/src/worldCollision.js";

const TILE_SIZE = 16;
const GROUND_CELL_SIZE = 4;
const MAP_COLUMNS = 180;
const MAP_ROWS = 130;
const WORLD_WIDTH = MAP_COLUMNS * TILE_SIZE;
const WORLD_HEIGHT = MAP_ROWS * TILE_SIZE;
const BRIDGE_Y = 900;
const BRIDGE_WIDTH = 240;

export interface EnemySpawnPoint {
  readonly id: string;
  readonly kind:
    | "scout"
    | "stalker"
    | "warden"
    | "mage"
    | "orc_raider"
    | "orc_rogue"
    | "orc_warrior"
    | "hollow_overlord"
    | "echo_skirmisher"
    | "echo_archivist"
    | "echo_guardian"
    | "echo_warden"
    | "necromancer"
    | "cave_bat";
  readonly x: number;
  readonly y: number;
}

interface Point {
  readonly x: number;
  readonly y: number;
}

export interface SupplyCache {
  readonly id: string;
  readonly position: Point;
  readonly visual: Phaser.GameObjects.Image;
  readonly items: readonly {
    readonly itemId:
      | "creekstone"
      | "creek_crystal"
      | "bone_shard"
      | "herbal_salve"
      | "portable_workbench";
    readonly quantity: number;
  }[];
}

interface WorldProps {
  readonly blockers: Phaser.Physics.Arcade.StaticGroup;
  readonly motion: EnvironmentMotion;
  readonly curiosityStone: Phaser.GameObjects.Image;
  readonly vegetation: readonly Phaser.GameObjects.Image[];
  readonly gardenVisual: Phaser.GameObjects.Image;
  readonly signVisual: Phaser.GameObjects.Image;
  readonly bridgeVisual: Phaser.GameObjects.Image;
  readonly creekWaymark: Phaser.GameObjects.Image;
  readonly groveWaymark: Phaser.GameObjects.Image;
  readonly returningRoadMark: Phaser.GameObjects.Image;
  readonly revealReturningRoad: () => void;
  readonly gatherableResources: readonly GatherableResource[];
  readonly supplyCaches: readonly SupplyCache[];
  readonly houseDoor: Point;
  readonly crookedLanternDoor: Point;
  readonly sign: Point;
  readonly townBoard: Point;
  readonly bridgeKeeperPos: Point;
  readonly workshopStation: Point;
  readonly weaponRackStation: Point;
  readonly barbecueGrill: Point;
  readonly ancientWaystone: Point;
  readonly campFirePos: Point;
  readonly eastPassExit: Point;
  readonly westPassExit: Point;
  readonly enemySpawns: readonly EnemySpawnPoint[];
  readonly lightPools: readonly Phaser.GameObjects.Image[];
  readonly fireflyGlows: readonly FireflyGlow[];
  readonly width: number;
  readonly height: number;
}

export interface FireflyGlow {
  readonly body: Phaser.GameObjects.Image;
  readonly glow: Phaser.GameObjects.Image;
  readonly phase: number;
}

const paths: readonly (readonly Point[])[] = [
  // New inn approach joins the existing north trail to the town-square route.
  [
    { x: 990, y: 400 },
    { x: 990, y: 540 },
    { x: 960, y: 620 },
    { x: 760, y: 740 },
  ],
  // West woodland path -> Homestead -> Noura -> Town Square
  [
    { x: 360, y: 416 }, { x: 394, y: 424 }, { x: 428, y: 420 },
  ],
  [
    { x: 200, y: 980 },
    { x: 240, y: 760 },
    { x: 280, y: 610 },
    { x: 360, y: 500 },
    { x: 360, y: 416 },
  ],
  // Homestead -> Noura -> Town Square -> Market -> Bridge -> East Woods -> Ruins -> Whispering Hollow
  [
    { x: 360, y: 495 },
    { x: 580, y: 585 },
    { x: 760, y: 740 },
    { x: 960, y: 890 },
    { x: 1380, y: 900 },
    { x: 1680, y: 900 },
    { x: 2040, y: 895 },
    { x: 2260, y: 760 },
    { x: 2460, y: 520 },
    { x: 2840, y: 520 },
  ],
  // Town Square -> Bram's Workshop & House -> South Meadow
  [
    { x: 980, y: 1000 },
    { x: 820, y: 1150 },
    { x: 640, y: 1290 },
    { x: 410, y: 1295 },
  ],
  [
    { x: 640, y: 1300 },
    { x: 560, y: 1500 },
    { x: 470, y: 1700 },
    { x: 380, y: 1890 },
  ],
  // South Meadow -> Southern Crystal Ridge & Creek Bend
  [
    { x: 560, y: 1500 },
    { x: 820, y: 1630 },
    { x: 1120, y: 1750 },
    { x: 1460, y: 1830 },
    { x: 1660, y: 1760 },
  ],
  // Town Square -> Residential Quarter (Pella's Studio & Jessie's Cottage)
  [
    { x: 1180, y: 1000 },
    { x: 1180, y: 1160 },
    { x: 1020, y: 1355 },
    { x: 1360, y: 1335 },
  ],
  // Workshop <-> Pella's Studio cross-road
  [
    { x: 640, y: 1290 },
    { x: 840, y: 1345 },
    { x: 1020, y: 1355 },
  ],
  // East Camp -> East Woods Clearing
  [
    { x: 2140, y: 895 },
    { x: 2240, y: 1120 },
    { x: 2380, y: 1340 },
  ],
  // Old Grove waymarks trail
  [
    { x: 260, y: 560 },
    { x: 260, y: 420 },
    { x: 260, y: 320 },
  ],
];

function hash(column: number, row: number): number {
  let value = Math.imul(column + 17, 374761393);
  value = Math.imul(value ^ (row + 53), 668265263);
  value = Math.imul(value ^ (value >>> 13), 1274126177);
  return (value ^ (value >>> 16)) >>> 0;
}

function motionPhase(x: number, y: number): number {
  return (hash(Math.round(x), Math.round(y)) % 6283) / 1000;
}

// Deterministic smooth value noise in [0,1]. Interpolates a coarse hash lattice
// with smoothstep so neighbouring cells share tone, forming soft organic patches
// instead of per-cell checkerboard noise. `scale` is the patch size in cells.
function valueNoise(x: number, y: number, scale: number): number {
  const gx = x / scale;
  const gy = y / scale;
  const x0 = Math.floor(gx);
  const y0 = Math.floor(gy);
  const fx = gx - x0;
  const fy = gy - y0;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);
  const n00 = (hash(x0, y0) % 1024) / 1024;
  const n10 = (hash(x0 + 1, y0) % 1024) / 1024;
  const n01 = (hash(x0, y0 + 1) % 1024) / 1024;
  const n11 = (hash(x0 + 1, y0 + 1) % 1024) / 1024;
  const nx0 = n00 + (n10 - n00) * sx;
  const nx1 = n01 + (n11 - n01) * sx;
  return nx0 + (nx1 - nx0) * sy;
}

// 4x4 ordered (Bayer) dither matrix, normalised thresholds in (0,1).
const BAYER4 = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5] as const;

// Grass tone field: three incommensurate octaves sampled at a per-cell jittered
// position so region borders are irregular (never axis-aligned rectangles).
function grassField(column: number, row: number): number {
  const jx = ((hash(column, row) % 1024) / 1024 - 0.5) * 0.8;
  const jy = ((hash(row + 101, column + 57) % 1024) / 1024 - 0.5) * 0.8;
  const x = column + jx;
  const y = row + jy;
  return (
    valueNoise(x, y, 11) * 0.6 +
    valueNoise(x, y, 5) * 0.28 +
    valueNoise(x, y, 2.5) * 0.12
  );
}

// Pick a ramp index for `field` with ordered dithering between the two nearest
// tones. This removes flat single-tone plateaus and hard cell-aligned borders
// (the source of the "square patch" look) while staying crisp pixel art.
function ditheredRampIndex(
  field: number,
  length: number,
  column: number,
  row: number,
): number {
  const pos = field * (length - 1);
  let index = Math.floor(pos);
  const frac = pos - index;
  const shift = (hash(Math.floor(column / 8), Math.floor(row / 8)) % 4) * 4;
  const bayer = BAYER4[(shift + (row & 3) * 4 + (column & 3)) & 15] ?? 0;
  const threshold = (bayer + 0.5) / 16;
  if (frac > threshold && index < length - 1) index += 1;
  return index;
}

function distanceToSegment(point: Point, start: Point, end: Point): number {
  const deltaX = end.x - start.x;
  const deltaY = end.y - start.y;
  const lengthSquared = deltaX * deltaX + deltaY * deltaY;
  const projection =
    lengthSquared === 0
      ? 0
      : Phaser.Math.Clamp(
          ((point.x - start.x) * deltaX + (point.y - start.y) * deltaY) /
            lengthSquared,
          0,
          1,
        );
  const nearestX = start.x + projection * deltaX;
  const nearestY = start.y + projection * deltaY;

  return Phaser.Math.Distance.Between(
    point.x,
    point.y,
    nearestX,
    nearestY,
  );
}

function distanceFromPath(point: Point): number {
  let nearest = Number.POSITIVE_INFINITY;

  for (const path of paths) {
    for (let index = 1; index < path.length; index += 1) {
      const start = path[index - 1];
      const end = path[index];

      if (start !== undefined && end !== undefined) {
        nearest = Math.min(nearest, distanceToSegment(point, start, end));
      }
    }
  }

  return nearest;
}

function riverCenterAt(y: number): number {
  return 1820 + Math.sin(y / 210) * 92 + Math.sin(y / 95) * 24;
}

function isWaterTile(col: number, row: number): boolean {
  const cx = col * TILE_SIZE + TILE_SIZE / 2;
  const cy = row * TILE_SIZE + TILE_SIZE / 2;
  return Math.abs(cx - riverCenterAt(cy)) < 46;
}

function isBridgeTile(x: number, y: number): boolean {
  const bridgeCenter = riverCenterAt(BRIDGE_Y);

  return (
    Math.abs(y - BRIDGE_Y) <= 38 &&
    Math.abs(x - bridgeCenter) <= BRIDGE_WIDTH / 2
  );
}

// Single source of truth for the Mossvale town-square footprint. Both the
// ground renderer (visual paving) and getMossvaleSurfaceAt (footstep surface)
// call this, so the stone you see is always the stone you hear — no 32px
// classification/visual mismatch is possible.
//
// The square is an ENGINEERED, deliberately-planned medieval town plaza: a clean
// axis-aligned rectangle laid out against the real town plan, not an organic
// clearing. Its bounds are chosen from the actual building/prop coordinates:
//   - North edge y=672: extends modestly behind the Crooked Lantern tavern and
//     the Briarwood hotel (fronts at y~766, rears at y~690) so the square wraps
//     just behind those two large north buildings without a dramatic enlargement.
//   - South edge y=1024: just past the fountain (center y=900) and the point
//     where the south paths fork (y~1000) — no long empty apron below town.
//   - West edge x=864 / East edge x=1664: the whole square is shifted modestly
//     east toward the bridge (river at x~1820) and away from the player's house
//     on the west, keeping the same 800px width and clean rectangular shape.
// The rectangle is still immediately readable, but each corner is shaped to its
// surroundings with subtle, wide curves (not four identical rounds, not an oval):
//   - NW/NE/SW: gentle wide curves (open ground / paths nearby).
//   - SE (river-facing, river west edge ~x1660 at y1024): kept SHARP so the
//     paving never curves toward or into the river; separation is preserved.
const PLAZA_MIN_X = 864;
const PLAZA_MAX_X = 1664;
const PLAZA_MIN_Y = 672;
const PLAZA_MAX_Y = 1024;
// Per-corner curve radii (px). SE is intentionally 0 (sharp, river side).
const PLAZA_R_NW = 72;
const PLAZA_R_NE = 80;
const PLAZA_R_SW = 96;
const PLAZA_R_SE = 0;

// Rounded-rectangle test with independent per-corner radii. Shared by the
// ground renderer (paving clip) and getMossvaleSurfaceAt so the visible stone
// and the footstep surface always match, including the curved corners.
function isPlazaTile(x: number, y: number): boolean {
  if (x < PLAZA_MIN_X || x >= PLAZA_MAX_X || y < PLAZA_MIN_Y || y >= PLAZA_MAX_Y) {
    return false;
  }
  // NW corner.
  if (x < PLAZA_MIN_X + PLAZA_R_NW && y < PLAZA_MIN_Y + PLAZA_R_NW) {
    const dx = PLAZA_MIN_X + PLAZA_R_NW - x;
    const dy = PLAZA_MIN_Y + PLAZA_R_NW - y;
    return dx * dx + dy * dy <= PLAZA_R_NW * PLAZA_R_NW;
  }
  // NE corner.
  if (x >= PLAZA_MAX_X - PLAZA_R_NE && y < PLAZA_MIN_Y + PLAZA_R_NE) {
    const dx = x - (PLAZA_MAX_X - PLAZA_R_NE);
    const dy = PLAZA_MIN_Y + PLAZA_R_NE - y;
    return dx * dx + dy * dy <= PLAZA_R_NE * PLAZA_R_NE;
  }
  // SW corner.
  if (x < PLAZA_MIN_X + PLAZA_R_SW && y >= PLAZA_MAX_Y - PLAZA_R_SW) {
    const dx = PLAZA_MIN_X + PLAZA_R_SW - x;
    const dy = y - (PLAZA_MAX_Y - PLAZA_R_SW);
    return dx * dx + dy * dy <= PLAZA_R_SW * PLAZA_R_SW;
  }
  // SE corner (sharp: radius 0 → no rounding).
  if (PLAZA_R_SE > 0 && x >= PLAZA_MAX_X - PLAZA_R_SE && y >= PLAZA_MAX_Y - PLAZA_R_SE) {
    const dx = x - (PLAZA_MAX_X - PLAZA_R_SE);
    const dy = y - (PLAZA_MAX_Y - PLAZA_R_SE);
    return dx * dx + dy * dy <= PLAZA_R_SE * PLAZA_R_SE;
  }
  return true;
}

export function getMossvaleSurfaceAt(x: number, y: number): FootstepSurface {
  if (isBridgeTile(x, y)) {
    return "wood";
  }
  if (isPlazaTile(x, y)) {
    return "stone";
  }
  const inSunkenRuins = x >= 2336 && x <= 2624 && y >= 416 && y <= 624;
  if (inSunkenRuins) {
    return "stone";
  }
  const hearthWear =
    ((x - 854) / 48) ** 2 + ((y - 650) / 28) ** 2 <= 1;
  if (hearthWear) {
    return "dirt";
  }
  if (distanceFromPath({ x, y }) < 27) {
    return "dirt";
  }
  return "grass";
}

function fillGroundCell(
  context: CanvasRenderingContext2D,
  column: number,
  row: number,
): void {
  const x = column * GROUND_CELL_SIZE;
  const y = row * GROUND_CELL_SIZE;
  const center = {
    x: x + GROUND_CELL_SIZE / 2,
    y: y + GROUND_CELL_SIZE / 2,
  };
  const seed = hash(column, row);
  const edgeVariation = (seed % 9) - 4;
  const pathDistance = distanceFromPath(center) + edgeVariation;

  if (pathDistance < 27) {
    // Warm, polished pixel-art dirt: a base tone plus one coherent tonal layer
    // per cell (no speckle grain, no cracks). Craftsmanship without visual noise.
    const pathColors = ["#ad8251", "#b18452", "#b98c57", "#a47a4e"];
    context.fillStyle =
      pathColors[seed % pathColors.length] ?? pathColors[0] ?? "#ad8251";
    context.fillRect(x, y, GROUND_CELL_SIZE, GROUND_CELL_SIZE);

    // A single soft highlight or shadow patch, coherently placed (2px cluster).
    const layer = hash(column + 5, row + 9);
    if (layer % 3 === 0) {
      context.fillStyle = "#c09560";
      context.fillRect(x, y, 2, 1);
    } else if (layer % 3 === 1) {
      context.fillStyle = "#9b754b";
      context.fillRect(x + 1, y + 2, 2, 1);
    }

    // Very rare small stone (substantially reduced from the noisy first pass).
    if (seed % 29 === 0) {
      context.fillStyle = "#8d6a45";
      context.fillRect(x + 1, y + 1, 2, 1);
      context.fillStyle = "#c2a074";
      context.fillRect(x + 1, y, 2, 1);
    }
    return;
  }

  const clearingDistance =
    ((center.x - 840) / 92) ** 2 + ((center.y - 628) / 62) ** 2;
  const clearingEdge = 1 + ((seed % 9) - 4) / 90;
  if (clearingDistance <= clearingEdge) {
    const wornGround =
      ((center.x - 854) / 48) ** 2 + ((center.y - 650) / 28) ** 2 <= 1;
    if (wornGround) {
      const earthColors = ["#96754d", "#a17e51", "#8d6c48", "#a78355"];
      context.fillStyle =
        earthColors[seed % earthColors.length] ?? "#96754d";
      context.fillRect(x, y, GROUND_CELL_SIZE, GROUND_CELL_SIZE);
      if (seed % 17 === 0) {
        context.fillStyle = "#6c694b";
        context.fillRect(x + 1, y + 1, 2, 1);
      }
    } else {
      const clearingGrass = ["#5b7949", "#617f4d", "#567548", "#66814f"];
      context.fillStyle =
        clearingGrass[seed % clearingGrass.length] ?? "#5b7949";
      context.fillRect(x, y, GROUND_CELL_SIZE, GROUND_CELL_SIZE);
      if (seed % 23 === 0) {
        context.fillStyle = "#8f9857";
        context.fillRect(x + 1, y + 1, 2, 1);
      }
    }
    return;
  }

  const inSunkenRuins =
    center.x >= 2336 && center.x <= 2624 && center.y >= 416 && center.y <= 624;
  if (inSunkenRuins) {
    // Broken, moss-softened paving distinguishes the old ruin court from the
    // living woodland around it without covering the established footpaths.
    const ruinSeed = hash(Math.floor(column / 4), Math.floor(row / 4));
    const stoneColors = ["#777a6c", "#858575", "#6c7467", "#92907d"];
    context.fillStyle =
      stoneColors[ruinSeed % stoneColors.length] ?? "#777a6c";
    context.fillRect(x, y, GROUND_CELL_SIZE, GROUND_CELL_SIZE);
    if (ruinSeed % 7 === 0) {
      context.fillStyle = "#52664d";
      context.fillRect(x, y + 1, 3, 2);
      context.fillStyle = "#a3a087";
      context.fillRect(x + 3, y, 1, 1);
    } else if (ruinSeed % 11 === 0) {
      context.fillStyle = "#596052";
      context.fillRect(x + 1, y, 1, 4);
    }
    return;
  }

  const inEastWoods =
    center.x >= 1952 && center.x <= 2320 && center.y >= 80 && center.y <= 1536;
  const inSouthMeadow =
    center.x >= 320 && center.x <= 880 && center.y >= 1280 && center.y <= 1940;
  // Biome ramps keep each region's identity; two extra intermediate tones per
  // ramp let the coherent field blend smoothly without banding.
  const grassColors = inEastWoods
    ? ["#456b46", "#4d744b", "#527a4e", "#496c48", "#55794d", "#5a7f50"]
    : inSouthMeadow
      ? ["#66824d", "#6f8a50", "#718951", "#5f7b49", "#7a8c53", "#82945a"]
      : ["#4f7848", "#557f4b", "#5a844e", "#547c4a", "#5d8750", "#52794b"];
  const field = grassField(column, row);
  // Ordered-dither between the two nearest ramp tones instead of hard floor():
  // this breaks up flat single-tone plateaus and the axis-aligned cell borders
  // that otherwise read as square patches.
  const toneIndex = ditheredRampIndex(field, grassColors.length, column, row);
  context.fillStyle = grassColors[toneIndex] ?? "#557f4b";
  context.fillRect(x, y, GROUND_CELL_SIZE, GROUND_CELL_SIZE);

  // Soften the grass↔path border: grass cells just outside the path receive a
  // small coherent dab of path-toned pixels (deterministic) so the edge feathers
  // organically into the grass instead of ending on a hard line.
  if (pathDistance < 27 + GROUND_CELL_SIZE * 2 && seed % 2 === 0) {
    const pathTone = ["#ad8251", "#b18452", "#b98c57"][seed % 3] ?? "#ad8251";
    context.fillStyle = pathTone;
    const ex = x + (seed % 3);
    const ey = y + ((seed >> 2) % 3);
    context.fillRect(ex, ey, 2, 1);
    if ((seed & 4) === 0) {
      context.fillRect(ex + 1, ey + 1, 1, 1);
    }
  }

  // Grass tufts, clustered by the coherent field (denser in lush patches).
  const tileSeed = hash(Math.floor(column / 4), Math.floor(row / 4));
  const tuftChance = field > 0.62 ? 9 : field < 0.34 ? 26 : 16;
  if (column % 4 === 1 && row % 4 === 1 && tileSeed % tuftChance === 0) {
    const bladeDark = inEastWoods ? "#3f6a45" : "#447046";
    const bladeMid = inEastWoods ? "#5f8f4e" : "#5f9450";
    const bladeLit = inEastWoods ? "#9cbb63" : "#9cbe63";
    // Two crossed, taller blades so tufts read clearly at gameplay zoom.
    context.fillStyle = bladeDark;
    context.fillRect(x, y + 1, 2, 4);
    context.fillRect(x + 3, y, 2, 5);
    context.fillStyle = bladeMid;
    context.fillRect(x + 1, y + 2, 1, 3);
    context.fillRect(x + 4, y + 1, 1, 4);
    // Bright sunlit tips catch the eye without adding noise.
    context.fillStyle = bladeLit;
    context.fillRect(x + 3, y, 1, 2);
    context.fillRect(x + 4, y, 1, 1);
  }

  // Tiny wildflowers, gathered into natural patches by a separate low-frequency
  // field. Palette varies by biome; kept sparse so open grass still breathes.
  const flowerField = valueNoise(column, row, 5);
  if (flowerField > 0.6 && seed % 67 === 0) {
    const petals = inEastWoods
      ? ["#c9b6e6", "#9fc0e0", "#e7d7f2"]
      : inSouthMeadow
        ? ["#f2e08a", "#f0b060", "#f4f0e0", "#e88a8a"]
        : ["#f4f0e0", "#f2d45a", "#e89ab0", "#bcd0f0"];
    const fx = x + (seed % 3);
    const fy = y + 1 + (seed % 2);
    // 3px plus-shaped bloom with a warm center so flowers pop at zoom.
    context.fillStyle = petals[seed % petals.length] ?? "#f4f0e0";
    context.fillRect(fx, fy, 3, 1);
    context.fillRect(fx + 1, fy - 1, 1, 3);
    context.fillStyle = "#f7e39a";
    context.fillRect(fx + 1, fy, 1, 1);
  }

  // Scattered fallen leaves / low vegetation, most common in the East Woods.
  if (inEastWoods && seed % 43 === 0) {
    context.fillStyle = ["#9c7a40", "#7f8a46", "#b06a3a"][seed % 3] ?? "#9c7a40";
    context.fillRect(x + (seed % 3), y + ((seed >> 2) % 3), 2, 1);
    context.fillRect(x + 1 + (seed % 2), y + 1 + ((seed >> 2) % 2), 1, 1);
  } else if (!inEastWoods && !inSouthMeadow && seed % 67 === 0) {
    context.fillStyle = "rgba(39, 67, 43, 0.28)";
    context.fillRect(x + 1, y + 2, 2, 1);
  }
}

function buildHarmonizedWaterTileset(
  waterImg: HTMLImageElement | HTMLCanvasElement,
): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = waterImg.width;
  canvas.height = waterImg.height;
  const ctx = canvas.getContext("2d");
  if (ctx === null) {
    return canvas;
  }
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(waterImg, 0, 0);
  const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const d = imgData.data;
  for (let i = 0; i < d.length; i += 4) {
    if ((d[i + 3] ?? 0) === 0) continue;
    const r = d[i] ?? 0;
    const g = d[i + 1] ?? 0;
    const b = d[i + 2] ?? 0;
    // Remap Water_tiles.png vibrant island green (51,118,4) -> Mossvale grass (#557f4b)
    if (g > r + 35 && b < 40) {
      const px = (i / 4) % canvas.width;
      const py = Math.floor(i / 4 / canvas.width);
      const tone = hash(px, py) % 3;
      d[i] = tone === 0 ? 79 : tone === 1 ? 85 : 90;
      d[i + 1] = tone === 0 ? 120 : tone === 1 ? 127 : 132;
      d[i + 2] = tone === 0 ? 72 : tone === 1 ? 75 : 78;
    }
  }
  ctx.putImageData(imgData, 0, 0);
  return canvas;
}

function pickWaterBankTile(col: number, row: number): { sx: number; sy: number } | null {
  const wN = row > 0 && isWaterTile(col, row - 1);
  const wS = row < MAP_ROWS - 1 && isWaterTile(col, row + 1);
  const wW = col > 0 && isWaterTile(col - 1, row);
  const wE = col < MAP_COLUMNS - 1 && isWaterTile(col + 1, row);

  // Cardinal and outer corner transitions using the 5x5 (0..4, 0..4) island tileset
  if (wN && wW) return { sx: 16, sy: 0 };
  if (wN && wE) return { sx: 48, sy: 0 };
  if (wS && wW) return { sx: 0, sy: 48 };
  if (wS && wE) return { sx: 64, sy: 48 };
  if (wN) return { sx: 32, sy: 0 };
  if (wS) return { sx: 32, sy: 64 };
  if (wW) return { sx: 0, sy: 32 };
  if (wE) return { sx: 64, sy: 32 };

  // Diagonal inner-corner transitions
  const wNW = col > 0 && row > 0 && isWaterTile(col - 1, row - 1);
  const wNE = col < MAP_COLUMNS - 1 && row > 0 && isWaterTile(col + 1, row - 1);
  const wSW = col > 0 && row < MAP_ROWS - 1 && isWaterTile(col - 1, row + 1);
  const wSE = col < MAP_COLUMNS - 1 && row < MAP_ROWS - 1 && isWaterTile(col + 1, row + 1);
  if (wNW) return { sx: 16, sy: 16 };
  if (wNE) return { sx: 48, sy: 16 };
  if (wSW) return { sx: 16, sy: 48 };
  if (wSE) return { sx: 48, sy: 48 };

  return null;
}

function createGroundTexture(scene: Phaser.Scene): void {
  createPixelTexture(
    scene,
    "mossvale-ground",
    WORLD_WIDTH,
    WORLD_HEIGHT,
    (context) => {
      for (let row = 0; row < WORLD_HEIGHT / GROUND_CELL_SIZE; row += 1) {
        for (let column = 0; column < WORLD_WIDTH / GROUND_CELL_SIZE; column += 1) {
          fillGroundCell(context, column, row);
        }
      }

      // Stamp harmonized 16x16 Water_tiles.png river & shoreline transitions
      if (scene.textures.exists("pack-water-tiles")) {
        const rawWaterImg = scene.textures.get("pack-water-tiles").getSourceImage();
        if (
          rawWaterImg instanceof HTMLImageElement ||
          rawWaterImg instanceof HTMLCanvasElement
        ) {
          const waterImg = buildHarmonizedWaterTileset(rawWaterImg);
          context.imageSmoothingEnabled = false;
          for (let row = 0; row < MAP_ROWS; row += 1) {
            const cy = row * TILE_SIZE + TILE_SIZE / 2;
            const centerCol = Math.floor(riverCenterAt(cy) / TILE_SIZE);
            const minCol = Math.max(0, centerCol - 7);
            const maxCol = Math.min(MAP_COLUMNS - 1, centerCol + 7);
            for (let col = minCol; col <= maxCol; col += 1) {
              const tx = col * TILE_SIZE;
              const ty = row * TILE_SIZE;
              const tileSeed = hash(col, row);
              if (isWaterTile(col, row)) {
                // Smooth continuous water tiles (y=112, subtle ripple variants)
                const wx = tileSeed % 3 === 0 ? 32 : 16;
                const wy = tileSeed % 11 === 0 ? 80 : 112;
                context.drawImage(waterImg, wx, wy, 16, 16, tx, ty, 16, 16);
              } else {
                const bank = pickWaterBankTile(col, row);
                if (bank !== null) {
                  const variantOffset = (tileSeed % 2) * 96;
                  context.drawImage(
                    waterImg,
                    bank.sx + variantOffset,
                    bank.sy,
                    16,
                    16,
                    tx,
                    ty,
                    16,
                    16,
                  );
                }
              }
            }
          }
        }
      }

      // Original Mossvale paving: ONE coherent running-bond stone floor across
      // the whole rectangle. No decorative perimeter fringe, no separate zones —
      // the plaza meets the surrounding grass/dirt on a clean geometric edge.
      if (scene.textures.exists("pack-floors-tiles")) {
        const floorImg = scene.textures.get("pack-floors-tiles").getSourceImage();
        const pavingImg = scene.textures.exists("mossvale-paving")
          ? scene.textures.get("mossvale-paving").getSourceImage()
          : null;
        if (
          floorImg instanceof HTMLImageElement ||
          floorImg instanceof HTMLCanvasElement
        ) {
          context.imageSmoothingEnabled = false;

          // Clip the paving to the rounded-rectangle footprint so the curved
          // corners are cut cleanly (the grass/dirt painted beneath shows
          // through), while the 32px stone scale stays unchanged. SE radius is 0
          // (sharp, river side) so arcTo draws a crisp corner there.
          context.save();
          context.beginPath();
          context.moveTo(PLAZA_MIN_X + PLAZA_R_NW, PLAZA_MIN_Y);
          context.lineTo(PLAZA_MAX_X - PLAZA_R_NE, PLAZA_MIN_Y);
          context.arcTo(PLAZA_MAX_X, PLAZA_MIN_Y, PLAZA_MAX_X, PLAZA_MIN_Y + PLAZA_R_NE, PLAZA_R_NE);
          context.lineTo(PLAZA_MAX_X, PLAZA_MAX_Y - PLAZA_R_SE);
          context.arcTo(PLAZA_MAX_X, PLAZA_MAX_Y, PLAZA_MAX_X - PLAZA_R_SE, PLAZA_MAX_Y, PLAZA_R_SE);
          context.lineTo(PLAZA_MIN_X + PLAZA_R_SW, PLAZA_MAX_Y);
          context.arcTo(PLAZA_MIN_X, PLAZA_MAX_Y, PLAZA_MIN_X, PLAZA_MAX_Y - PLAZA_R_SW, PLAZA_R_SW);
          context.lineTo(PLAZA_MIN_X, PLAZA_MIN_Y + PLAZA_R_NW);
          context.arcTo(PLAZA_MIN_X, PLAZA_MIN_Y, PLAZA_MIN_X + PLAZA_R_NW, PLAZA_MIN_Y, PLAZA_R_NW);
          context.closePath();
          context.clip();

          // Fill the footprint with 32px running-bond paving tiles.
          for (let ty = PLAZA_MIN_Y; ty < PLAZA_MAX_Y; ty += PAVING_TILE) {
            for (let tx = PLAZA_MIN_X; tx < PLAZA_MAX_X; tx += PAVING_TILE) {
              const tileIndex = hash(tx, ty) % 12;
              const pcol = tileIndex % 6;
              const prow = Math.floor(tileIndex / 6);
              if (
                pavingImg instanceof HTMLImageElement ||
                pavingImg instanceof HTMLCanvasElement
              ) {
                context.drawImage(
                  pavingImg,
                  pcol * PAVING_TILE,
                  prow * PAVING_TILE,
                  PAVING_TILE,
                  PAVING_TILE,
                  tx,
                  ty,
                  PAVING_TILE,
                  PAVING_TILE,
                );
              } else {
                // Fallback: legacy stone-brick tiles from Floors_Tiles cols 16..18
                const sx = tileIndex % 5 === 0 ? 288 : tileIndex % 2 === 0 ? 256 : 272;
                const sy = tileIndex % 3 === 0 ? 32 : 16;
                context.drawImage(floorImg, sx, sy, 16, 16, tx, ty, PAVING_TILE, PAVING_TILE);
              }
            }
          }
          context.restore();
        }
      }

      // Natural plaza-edge transition: a restrained, irregular feather of earthy
      // pixels where the paving meets dirt (near path mouths) and fine grass
      // blades creeping toward the stone elsewhere. Stamped ONLY on the outer
      // boundary (never across the interior floor). The river-facing east edge is
      // left sharp and untouched, and path entrances keep their shape.
      {
        const dirtTones = ["#9c8a5f", "#8a7a52", "#a6956a"] as const;
        const grassTones = ["#4f7848", "#557f4b", "#5a844e"] as const;
        const grassLit = "#9cbe63" as const;
        const feather = (bx: number, by: number, ox: number, oy: number): void => {
          const s = hash(bx * 3 + 1, by * 5 + 2);
          if (s % 3 === 0) {
            return; // gaps so it never reads as a continuous border
          }
          const px = bx + ox;
          const py = by + oy;
          if (distanceFromPath({ x: px, y: py }) < 24) {
            // Soil accumulated against the old paving: a tiny earthy cluster.
            context.fillStyle = dirtTones[s % 3]!;
            context.fillRect(px, py, 1, 1);
            if ((s & 4) === 0) {
              context.fillRect(px + ox, py + oy, 1, 1);
            }
          } else {
            // Grass slowly reclaiming the edge: a fine blade creeping outward.
            context.fillStyle = grassTones[s % 3]!;
            context.fillRect(px, py, 1, 1);
            context.fillRect(px + ox, py + oy, 1, 1);
            if ((s & 8) === 0) {
              context.fillStyle = grassLit;
              context.fillRect(px + ox * 2, py + oy * 2, 1, 1);
            }
          }
        };
        for (let x = PLAZA_MIN_X + PLAZA_R_NW; x <= PLAZA_MAX_X - PLAZA_R_NE; x += 4) {
          feather(x, PLAZA_MIN_Y, 0, -1); // north edge (outward up)
          feather(x, PLAZA_MAX_Y, 0, 1); // south edge (outward down)
        }
        for (let y = PLAZA_MIN_Y + PLAZA_R_NW; y <= PLAZA_MAX_Y - PLAZA_R_SW; y += 4) {
          feather(PLAZA_MIN_X, y, -1, 0); // west edge (outward left)
          // East edge (x = PLAZA_MAX_X) is the river side — intentionally skipped.
        }
      }

      // Continuous orange planter (soil interior) tracing the inside land-facing
      // edge, painted into the static ground texture. Raised plants are sprites.
      paintPlazaPlanter(context);

      // Stamp Pixel Crawler Dungeon_Tiles flagstones under the Sunken Ruins
      if (scene.textures.exists("pack-dungeon-tiles")) {
        const dImg = scene.textures.get("pack-dungeon-tiles").getSourceImage();
        if (dImg instanceof HTMLImageElement || dImg instanceof HTMLCanvasElement) {
          context.imageSmoothingEnabled = false;
          for (let ty = 416; ty < 624; ty += TILE_SIZE) {
            for (let tx = 2336; tx < 2624; tx += TILE_SIZE) {
              const seed = hash(tx, ty);
              const atBorder =
                tx === 2336 || tx === 2608 || ty === 416 || ty === 608;
              if (atBorder && seed % 2 === 0) {
                continue;
              }
              const sx = seed % 2 === 0 ? 64 : 80;
              context.drawImage(dImg, sx, 16, 16, 16, tx, ty, 16, 16);
            }
          }
        }
      }
    },
  );
}

function drawWaymark(context: CanvasRenderingContext2D, mark: number): void {
  context.fillStyle = "#3e493d";
  context.fillRect(4, 9, 20, 17);
  context.fillRect(6, 5, 16, 21);
  context.fillStyle = "#849080";
  context.fillRect(7, 7, 14, 17);
  context.fillStyle = "#a9aa88";
  context.fillRect(9, 8, 8, 13);
  context.fillStyle = "#525e50";
  context.fillRect(18, 12, 2, 10);
  context.fillStyle = mark === 2 ? "#bd866b" : "#c5a76c";

  if (mark === 0) {
    context.fillRect(13, 10, 2, 10);
    context.fillRect(10, 13, 8, 2);
    context.fillRect(11, 12, 2, 4);
    context.fillRect(15, 13, 3, 2);
  } else if (mark === 1) {
    context.fillRect(10, 12, 9, 2);
    context.fillRect(14, 9, 2, 9);
    context.fillRect(12, 17, 7, 2);
  } else {
    context.fillRect(9, 12, 11, 2);
    context.fillRect(12, 10, 2, 9);
    context.fillRect(16, 14, 2, 6);
  }
}

function addReturningRoad(
  scene: Phaser.Scene,
): {
  readonly creekWaymark: Phaser.GameObjects.Image;
  readonly groveWaymark: Phaser.GameObjects.Image;
  readonly returningRoadMark: Phaser.GameObjects.Image;
  readonly revealReturningRoad: () => void;
} {
  createPixelTexture(scene, "mossvale-waymark-creek", 28, 30, (context) =>
    drawWaymark(context, 0),
  );
  createPixelTexture(scene, "mossvale-waymark-grove", 28, 30, (context) =>
    drawWaymark(context, 1),
  );
  createPixelTexture(scene, "mossvale-waymark-returning", 28, 30, (context) =>
    drawWaymark(context, 2),
  );

  const creekWaymark = scene.add
    .image(260, 420, "mossvale-waymark-creek")
    .setOrigin(0.5, 0.9)
    .setDepth(420)
    .setScale(1.15);
  const groveWaymark = scene.add
    .image(260, 320, "mossvale-waymark-grove")
    .setOrigin(0.5, 0.9)
    .setDepth(320)
    .setScale(1.15);
  const returningRoad = scene.add.graphics().setDepth(-900).setVisible(false);
  returningRoad.lineStyle(15, 0x997149, 0.92);
  returningRoad.beginPath();
  returningRoad.moveTo(260, 320);
  returningRoad.lineTo(250, 282);
  returningRoad.lineTo(222, 248);
  returningRoad.lineTo(200, 220);
  returningRoad.strokePath();
  returningRoad.lineStyle(2, 0xc49b63, 0.72);
  returningRoad.beginPath();
  returningRoad.moveTo(260, 320);
  returningRoad.lineTo(250, 282);
  returningRoad.lineTo(222, 248);
  returningRoad.lineTo(200, 220);
  returningRoad.strokePath();

  const returningRoadMark = scene.add
    .image(200, 220, "mossvale-waymark-returning")
    .setOrigin(0.5, 0.9)
    .setDepth(220)
    .setScale(1.25)
    .setVisible(false);
  const locationLabel = scene.add
    .text(200, 187, "OLD GROVE", {
      color: "#e5d2a3",
      fontFamily: "Georgia, serif",
      fontSize: "9px",
      fontStyle: "bold",
      stroke: "#28392f",
      strokeThickness: 3,
      letterSpacing: 1,
    })
    .setOrigin(0.5)
    .setDepth(260)
    .setVisible(false);

  return {
    creekWaymark,
    groveWaymark,
    returningRoadMark,
    revealReturningRoad: () => {
      returningRoad.setVisible(true);
      returningRoadMark.setVisible(true);
      locationLabel.setVisible(true);
    },
  };
}

function addWaterRibbons(
  scene: Phaser.Scene,
  motion: EnvironmentMotion,
): void {
  const ribbonCount = 12;

  for (let index = 0; index < ribbonCount; index += 1) {
    const startY = (index * WORLD_HEIGHT) / ribbonCount;
    const offsetX = index % 2 === 0 ? -14 : 14;
    const ribbon = scene.add
      .image(riverCenterAt(startY) + offsetX, startY, "mossvale-water-ribbon")
      .setDepth(-999);

    motion.addFlow(ribbon, {
      startY,
      speed: 11 + (index % 3) * 2,
      offsetX,
      phase: motionPhase(index, startY),
      worldHeight: WORLD_HEIGHT,
      centerAtY: riverCenterAt,
    });
  }
}

function addObstacle(
  scene: Phaser.Scene,
  group: Phaser.Physics.Arcade.StaticGroup,
  x: number,
  y: number,
  width: number,
  height: number,
): void {
  const obstacle = scene.add.rectangle(x, y, width, height, 0, 0);
  scene.physics.add.existing(obstacle, true);
  obstacle.setVisible(false);
  group.add(obstacle);
}

function addRiverCollision(
  scene: Phaser.Scene,
  blockers: Phaser.Physics.Arcade.StaticGroup,
): void {
  // Consume the shared, presentation-independent river geometry so the client
  // and the authoritative server block exactly the same tiles.
  for (const obstacle of mossvaleRiverObstacles()) {
    addObstacle(scene, blockers, obstacle.x, obstacle.y, obstacle.width, obstacle.height);
  }
}

function addTree(
  scene: Phaser.Scene,
  blockers: Phaser.Physics.Arcade.StaticGroup,
  motion: EnvironmentMotion,
  x: number,
  y: number,
  kind: "oak" | "pine" | "blossom" | "ancient",
): void {
  const variation = hash(x, y) % 3;
  const treeScale = variation === 0 ? 1.2 : variation === 1 ? 1.08 : 0.98;
  scene.add
    .image(x, y, `mossvale-tree-${kind}-base`)
    .setOrigin(0.5, 0.92)
    .setScale(treeScale, treeScale)
    .setDepth(y);
  const canopy = scene.add
    .image(x, y - 1.6, `mossvale-tree-${kind}-canopy`)
    .setOrigin(0.5, 1)
    .setScale(treeScale, treeScale)
    .setTint(kind === "oak" && variation === 0 ? 0xe5f0bd : 0xffffff)
    .setDepth(y);
  motion.addSway(canopy, {
    phase: motionPhase(x, y),
    frequency: 0.42 + (hash(x, y) % 18) / 100,
    amplitudeX: 1.3,
    amplitudeY: 0.6,
  });
  addObstacle(scene, blockers, x, y - 7, 15, 16);

  if (kind === "blossom") {
    [-1, 1].forEach((direction, index) => {
      const startX = x + direction * 13;
      const startY = y - 42 - index * 9;
      const petal = scene.add.image(startX, startY, "mossvale-petal");
      petal.setAlpha(0.72);
      petal.setDepth(y + 1);
      scene.tweens.add({
        targets: petal,
        x: startX + direction * 7,
        y: startY + 13,
        alpha: 0.08,
        duration: 3200 + index * 500,
        delay: index * 1300,
        repeat: -1,
      });
    });
  }
}

// Deterministic ground vegetation in two levels:
//  - Ordinary grassland (default, dominant): short grass + small leafy plants,
//    kept low and irregularly spaced so the terrain artwork stays visible.
//  - Dense overgrown zones (selective): packed, overlapping clusters with only
//    occasional tall grass for height. Tall grass lives almost only in these.
// Placement is hash-seeded (deterministic) and strictly limited to grass, never
// water, paths, bridges, the Copper Ladle deck, or object/interaction locations.
const VEGETATION_SHORT = [
  "mossvale-grass-tuft",
  "mossvale-grass-tuft",
  "mossvale-grass-tuft",
  "mossvale-leafy-plant",
  "mossvale-wildflower",
] as const;

// Dense pool: still mostly short grass/leafy, with tall grass clearly rarer.
const VEGETATION_DENSE = [
  "mossvale-grass-tuft",
  "mossvale-leafy-plant",
  "mossvale-grass-tuft",
  "mossvale-leafy-plant",
  "mossvale-tall-grass",
] as const;

// Strict surface/object test shared by ground vegetation and fireflies. A point
// is blocked unless it is open grass, away from paths, water, the bridge, the
// Copper Ladle deck, and object/interaction locations.
const GROUND_EXCLUSION_RADIUS = 44;
function isGroundBlocked(px: number, py: number, exclusions: readonly Point[]): boolean {
  if (getMossvaleSurfaceAt(px, py) !== "grass") {
    return true;
  }
  if (distanceFromPath({ x: px, y: py }) < 34) {
    return true;
  }
  // Water: river tiles plus a margin so nothing sits on the bank edge.
  const col = Math.floor(px / TILE_SIZE);
  const row = Math.floor(py / TILE_SIZE);
  if (isWaterTile(col, row) || Math.abs(px - riverCenterAt(py)) < 64) {
    return true;
  }
  if (isBridgeTile(px, py)) {
    return true;
  }
  // Copper Ladle deck footprint (venue center 1480,360).
  if (px > 1180 && px < 1780 && py > 230 && py < 545) {
    return true;
  }
  for (const point of exclusions) {
    const dx = px - point.x;
    const dy = py - point.y;
    if (dx * dx + dy * dy < GROUND_EXCLUSION_RADIUS * GROUND_EXCLUSION_RADIUS) {
      return true;
    }
  }
  return false;
}

function addGroundVegetation(
  scene: Phaser.Scene,
  exclusions: readonly Point[],
): Phaser.GameObjects.Image[] {
  const placed: Phaser.GameObjects.Image[] = [];
  const step = 40;

  const isBlocked = (px: number, py: number): boolean =>
    isGroundBlocked(px, py, exclusions);

  const placeTuft = (px: number, py: number, seed: number, dense: boolean): void => {
    const pool = dense ? VEGETATION_DENSE : VEGETATION_SHORT;
    const key = pool[(seed >> 12) % pool.length] ?? pool[0]!;
    // Do not scale up to fake density; keep individual vegetation low.
    const scale = 0.82 + ((seed >> 16) % 26) / 100;
    const tuft = scene.add
      .image(px, py, key)
      .setOrigin(0.5, 1)
      .setScale(scale)
      .setAlpha(0.88)
      .setDepth(py);
    placed.push(tuft);
  };

  for (let y = step; y < WORLD_HEIGHT; y += step) {
    for (let x = step; x < WORLD_WIDTH; x += step) {
      const seed = hash(x, y);
      // Jitter position so the grid never reads as a lattice.
      const px = x + (seed % step) - step / 2;
      const py = y + ((seed >> 3) % step) - step / 2;
      if (isBlocked(px, py)) {
        continue;
      }

      // Large, irregular overgrowth blobs (with natural clearings between them)
      // plus extra overgrowth toward the extreme map edges. The high threshold
      // keeps dense zones selective rather than uniform.
      const over = valueNoise(px / 240, py / 240, 2);
      const edgeDist = Math.min(px, WORLD_WIDTH - px, py, WORLD_HEIGHT - py);
      const edgeOver = edgeDist < 150 ? 1 - edgeDist / 150 : 0;
      const dense = over + edgeOver * 0.55 > 0.8;

      const base = grassField(Math.floor(px / 24), Math.floor(py / 24));
      const accept = dense ? 0.95 : Math.min(0.6, base * 0.55 + 0.12);
      if (((seed >> 6) & 0xff) / 255 > accept) {
        continue;
      }

      placeTuft(px, py, seed, dense);

      // Dense zones pack extra overlapping tufts close together (not larger
      // sprites) for a compact, cramped overgrown read.
      if (dense) {
        const extra = 2 + ((seed >> 9) % 3);
        for (let i = 0; i < extra; i += 1) {
          const s = hash(x + i * 7 + 1, y + i * 13 + 3);
          const ox = px + ((s % 20) - 10);
          const oy = py + (((s >> 4) % 14) - 7);
          if (isBlocked(ox, oy)) {
            continue;
          }
          placeTuft(ox, oy, s, true);
        }
      }
    }
  }
  return placed;
}

// Continuous perimeter garden — ONE single terracotta planter that traces the
// plaza's land-facing outline (north, west and south edges plus the NW/SW corner
// arcs), set slightly INSIDE the paving. The planter is a single stroked band with
// rounded joins (proper continuous corners, no pot shapes or seams), split into
// runs only where a dirt path enters the plaza. The river/bridge-facing east side
// is left unplanted. Foliage sprites are packed densely along the same runs so the
// planting reads as one connected garden. Low and decorative — no collision added.
const PLAZA_PLANTER_INSET = 8; // band centreline; outer edge ~1.5px inside footprint
const PLAZA_PLANTER_WIDTH = 16; // substantial band so the foliage reads clearly

// Ordered centreline points of the FULL closed land-facing outline (all four edges
// and every corner, including the NE corner and the east side up to the bridge).
// Inset inward by PLAZA_PLANTER_INSET. Entrances (dirt paths + bridge) are opened
// later by plazaPlanterRuns via the distanceFromPath test.
function plazaPlanterOutline(): Point[] {
  const d = PLAZA_PLANTER_INSET;
  const left = PLAZA_MIN_X + d;
  const right = PLAZA_MAX_X - d;
  const top = PLAZA_MIN_Y + d;
  const bottom = PLAZA_MAX_Y - d;
  const rNW = Math.max(4, PLAZA_R_NW - d);
  const rNE = Math.max(4, PLAZA_R_NE - d);
  const rSW = Math.max(4, PLAZA_R_SW - d);
  const rSE = Math.max(0, PLAZA_R_SE - d); // 0 -> sharp SE corner
  const pts: Point[] = [];
  const push = (x: number, y: number): void => {
    pts.push({ x, y });
  };
  // Top edge: east -> west.
  const topStartX = right - rNE;
  const topEndX = left + rNW;
  const topSteps = Math.max(1, Math.round((topStartX - topEndX) / 8));
  for (let i = 0; i <= topSteps; i += 1) {
    push(topStartX + (topEndX - topStartX) * (i / topSteps), top);
  }
  // NW corner arc: 270deg -> 180deg.
  const nwCx = left + rNW;
  const nwCy = top + rNW;
  for (let i = 1; i <= 6; i += 1) {
    const a = ((270 - (90 * i) / 6) * Math.PI) / 180;
    push(nwCx + Math.cos(a) * rNW, nwCy + Math.sin(a) * rNW);
  }
  // West edge: north -> south.
  const leftStartY = top + rNW;
  const leftEndY = bottom - rSW;
  const leftSteps = Math.max(1, Math.round((leftEndY - leftStartY) / 8));
  for (let i = 1; i <= leftSteps; i += 1) {
    push(left, leftStartY + (leftEndY - leftStartY) * (i / leftSteps));
  }
  // SW corner arc: 180deg -> 90deg.
  const swCx = left + rSW;
  const swCy = bottom - rSW;
  for (let i = 1; i <= 8; i += 1) {
    const a = ((180 - (90 * i) / 8) * Math.PI) / 180;
    push(swCx + Math.cos(a) * rSW, swCy + Math.sin(a) * rSW);
  }
  // Bottom edge: west -> east.
  const botStartX = left + rSW;
  const botEndX = right - rSE;
  const botSteps = Math.max(1, Math.round((botEndX - botStartX) / 8));
  for (let i = 1; i <= botSteps; i += 1) {
    push(botStartX + (botEndX - botStartX) * (i / botSteps), bottom);
  }
  // SE corner arc: 90deg -> 0deg (rSE may be 0 -> a single sharp point).
  if (rSE > 0) {
    const seCx = right - rSE;
    const seCy = bottom - rSE;
    for (let i = 1; i <= 6; i += 1) {
      const a = ((90 - (90 * i) / 6) * Math.PI) / 180;
      push(seCx + Math.cos(a) * rSE, seCy + Math.sin(a) * rSE);
    }
  }
  // East edge: south -> north (covers the NE corner approach and the bridge side).
  const rightStartY = bottom - rSE;
  const rightEndY = top + rNE;
  const rightSteps = Math.max(1, Math.round((rightStartY - rightEndY) / 8));
  for (let i = 1; i <= rightSteps; i += 1) {
    push(right, rightStartY + (rightEndY - rightStartY) * (i / rightSteps));
  }
  // NE corner arc: 0deg -> -90deg (back up to the top edge start).
  const neCx = right - rNE;
  const neCy = top + rNE;
  for (let i = 1; i <= 6; i += 1) {
    const a = ((0 - (90 * i) / 6) * Math.PI) / 180;
    push(neCx + Math.cos(a) * rNE, neCy + Math.sin(a) * rNE);
  }
  return pts;
}

// Split the outline into continuous runs, breaking wherever a dirt path enters.
function plazaPlanterRuns(): Point[][] {
  const runs: Point[][] = [];
  let current: Point[] = [];
  for (const p of plazaPlanterOutline()) {
    if (distanceFromPath(p) < 26) {
      if (current.length > 1) runs.push(current);
      current = [];
    } else {
      current.push(p);
    }
  }
  if (current.length > 1) runs.push(current);
  return runs;
}

// Paint the continuous orange planter (with a recessed soil interior) into the
// static ground texture. The raised plants are separate sprites (addPlazaPerimeterGarden)
// that grow up out of this planter, so no flat green is painted here.
function paintPlazaPlanter(context: CanvasRenderingContext2D): void {
  const runs = plazaPlanterRuns();
  if (runs.length === 0) {
    return;
  }
  const w = PLAZA_PLANTER_WIDTH;
  const grad = context.createLinearGradient(0, PLAZA_MIN_Y, 0, PLAZA_MAX_Y);
  grad.addColorStop(0, "#d98a5e"); // lit top
  grad.addColorStop(1, "#8f4a2e"); // shaded base
  context.lineJoin = "round";
  context.lineCap = "round";
  for (const run of runs) {
    const trace = (): void => {
      context.beginPath();
      context.moveTo(run[0]!.x, run[0]!.y);
      for (let i = 1; i < run.length; i += 1) {
        context.lineTo(run[i]!.x, run[i]!.y);
      }
    };
    // 1. Dark outer contour.
    trace();
    context.lineWidth = w + 2;
    context.strokeStyle = "#3a2a22";
    context.stroke();
    // 2. Terracotta body (directional top-lit gradient).
    trace();
    context.lineWidth = w;
    context.strokeStyle = grad;
    context.stroke();
    // 3. Recessed soil interior (the raised plants grow out of this).
    trace();
    context.lineWidth = w - 5;
    context.strokeStyle = "#4a3524";
    context.stroke();
  }
}

// Resample a polyline to evenly spaced points (by arc length) so planting density
// is identical on straight edges and around the rounded corners. The raw outline
// samples corners far more sparsely than straights, which previously left corners
// underfilled; resampling fixes that.
function resampleRun(run: readonly Point[], step: number): Point[] {
  if (run.length === 0) {
    return [];
  }
  const out: Point[] = [run[0]!];
  let dist = 0;
  for (let i = 1; i < run.length; i += 1) {
    const a = run[i - 1]!;
    const b = run[i]!;
    const segLen = Math.hypot(b.x - a.x, b.y - a.y);
    if (segLen <= 0) {
      continue;
    }
    let pos = 0;
    for (;;) {
      const remaining = step - dist;
      const avail = segLen - pos;
      if (avail < remaining) {
        dist += avail;
        break;
      }
      pos += remaining;
      const t = pos / segLen;
      out.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
      dist = 0;
    }
  }
  return out;
}

// Place dense, raised ornamental plants (oak-style sprites) along the planter runs
// so their overlapping leaf masses merge into one continuous, dimensional garden.
// A low filler layer merges the lower bodies and hides the soil; curved sections
// get extra clusters so corners are especially lush. No collision is added.
function addPlazaPerimeterGarden(scene: Phaser.Scene): void {
  const large = ["mossvale-garden-plant-a", "mossvale-garden-plant-b", "mossvale-garden-plant-c"];
  const fillerKey = "mossvale-garden-filler";
  if (!scene.textures.exists(large[0]!) || !scene.textures.exists(fillerKey)) {
    return;
  }
  const STEP = 12; // even spacing (px) between tall plants, straights and corners alike
  let i = 0;

  const placeFiller = (x: number, y: number, seed: number): void => {
    const s = hash(seed * 53 + 7, seed * 29 + 3);
    const img = scene.add.image(x, y, fillerKey).setOrigin(0.5, 0.9).setDepth(y);
    if ((s & 1) === 1) {
      img.setFlipX(true);
    }
    img.setScale(0.85 + (s % 5) * 0.05);
  };

  for (const run of plazaPlanterRuns()) {
    const samples = resampleRun(run, STEP);
    for (let j = 0; j < samples.length; j += 1) {
      const p = samples[j]!;
      i += 1;
      const s = hash(i * 37 + 11, i * 19 + 5);
      const key = large[s % large.length] ?? large[0]!;
      // Occasional taller "accent" plants break the uniform top line so the garden
      // reads as organic rather than a row of equal spheres.
      const accent = s % 7 === 0;
      const rise = ((s >> 3) % 4) + (accent ? 4 : 0); // 0..3px, +4 on accents
      const img = scene.add.image(p.x, p.y - rise, key).setOrigin(0.5, 0.92).setDepth(p.y);
      if ((s & 1) === 1) {
        img.setFlipX(true);
      }
      img.setScale(0.8 + (s % 7) * 0.04 + (accent ? 0.06 : 0)); // 0.80..1.10

      const prev = samples[j - 1];
      const next = samples[j + 1];

      // Connecting filler midway to the next plant merges lower bodies + covers soil.
      if (next) {
        placeFiller((p.x + next.x) / 2, (p.y + next.y) / 2 + 2, i);
      }

      // Extra lushness where the run curves (corners): flanking fillers that follow
      // the curve and bridge the straight sections into the corner seamlessly.
      if (prev && next) {
        const d1x = p.x - prev.x;
        const d1y = p.y - prev.y;
        const d2x = next.x - p.x;
        const d2y = next.y - p.y;
        const cross = Math.abs(d1x * d2y - d1y * d2x);
        if (cross > 6) {
          const len = Math.hypot(d2x, d2y) || 1;
          const nx = -d2y / len;
          const ny = d2x / len;
          placeFiller(p.x + nx * 5, p.y + ny * 5 + 2, i + 101);
          placeFiller(p.x - nx * 5, p.y - ny * 5 + 2, i + 211);
        }
      }
    }
  }
}

// Dense green fringe hugging the OUTSIDE of the plaza paving. Reuses the same
// vegetation pools and the strict isGroundBlocked test (so it never touches
// stone, dirt paths, water, the bridge, the Copper Ladle deck or object/entry
// points), and is deliberately kept off the river/bridge-facing east side. The
// result is a lush, irregular, corner-weighted boundary — never a uniform hedge.
const PLAZA_FRINGE_BAND = 56;
function addPlazaPerimeterVegetation(
  scene: Phaser.Scene,
  exclusions: readonly Point[],
): Phaser.GameObjects.Image[] {
  const placed: Phaser.GameObjects.Image[] = [];
  const step = 16;
  const minX = PLAZA_MIN_X - PLAZA_FRINGE_BAND;
  const maxX = PLAZA_MAX_X + PLAZA_FRINGE_BAND;
  const minY = PLAZA_MIN_Y - PLAZA_FRINGE_BAND;
  const maxY = PLAZA_MAX_Y + PLAZA_FRINGE_BAND;
  // Plaza corners, used to thicken the planting where two edges meet.
  const corners: readonly Point[] = [
    { x: PLAZA_MIN_X, y: PLAZA_MIN_Y },
    { x: PLAZA_MAX_X, y: PLAZA_MIN_Y },
    { x: PLAZA_MIN_X, y: PLAZA_MAX_Y },
    { x: PLAZA_MAX_X, y: PLAZA_MAX_Y },
  ];

  // Low tuft / leafy ground cover (the dense front of the strip). Slender grass
  // and elongated leaf shapes only — no bulky rounded bushes.
  const placeTuft = (px: number, py: number, seed: number): void => {
    const key = VEGETATION_DENSE[(seed >> 12) % VEGETATION_DENSE.length] ?? VEGETATION_DENSE[0]!;
    const scale = 0.82 + ((seed >> 16) % 26) / 100;
    const tuft = scene.add
      .image(px, py, key)
      .setOrigin(0.5, 1)
      .setScale(scale)
      .setAlpha(0.92)
      .setDepth(py);
    placed.push(tuft);
  };
  const isFree = (px: number, py: number): boolean =>
    !isPlazaTile(px, py) && px <= PLAZA_MAX_X - 2 && !isGroundBlocked(px, py, exclusions);

  for (let y = minY; y <= maxY; y += step) {
    for (let x = minX; x <= maxX; x += step) {
      const seed = hash(x, y);
      const px = x + (seed % step) - step / 2;
      const py = y + ((seed >> 3) % step) - step / 2;

      // Must sit on grass just OUTSIDE the paving, never on the stone.
      if (isPlazaTile(px, py)) {
        continue;
      }
      const dx = Math.max(PLAZA_MIN_X - px, 0, px - PLAZA_MAX_X);
      const dy = Math.max(PLAZA_MIN_Y - py, 0, py - PLAZA_MAX_Y);
      const outside = Math.max(dx, dy);
      if (outside <= 2 || outside > PLAZA_FRINGE_BAND) {
        continue;
      }
      // Keep the river-facing / bridge-facing east side completely free.
      if (px > PLAZA_MAX_X - 2) {
        continue;
      }
      if (!isFree(px, py)) {
        continue;
      }

      // Thicken planting near the corners for a lush, natural read.
      let nearCorner = false;
      for (const corner of corners) {
        const cdx = px - corner.x;
        const cdy = py - corner.y;
        if (cdx * cdx + cdy * cdy < 96 * 96) {
          nearCorner = true;
          break;
        }
      }
      // Near-continuous coverage: almost every free candidate is planted.
      const accept = nearCorner ? 1 : 0.92;
      if (((seed >> 6) & 0xff) / 255 > accept) {
        continue;
      }
      placeTuft(px, py, seed);

      // Overlapping companions knit the slender tufts into one continuous,
      // lawn-like green mass (no bulky rounded bushes).
      const extra = (nearCorner ? 4 : 3) + ((seed >> 9) % 2);
      for (let i = 0; i < extra; i += 1) {
        const s = hash(x + i * 7 + 1, y + i * 13 + 3);
        const ox = px + ((s % 20) - 10);
        const oy = py + (((s >> 4) % 14) - 7);
        if (isFree(ox, oy)) {
          placeTuft(ox, oy, s);
        }
      }
    }
  }
  return placed;
}

function addPackTree(
  scene: Phaser.Scene,
  blockers: Phaser.Physics.Arcade.StaticGroup,
  x: number,
  y: number,
  frame: number,
): void {
  if (!scene.textures.exists("pack-tree-model-01")) {
    return;
  }
  scene.add
    .image(x, y, "pack-tree-model-01", frame)
    .setOrigin(0.5, 0.92)
    .setDepth(y);
  addObstacle(scene, blockers, x, y - 9, 20, 18);
}

function addBush(
  scene: Phaser.Scene,
  blockers: Phaser.Physics.Arcade.StaticGroup,
  motion: EnvironmentMotion,
  x: number,
  y: number,
): void {
  const bush = scene.add.image(x, y, "mossvale-bush");
  bush.setOrigin(0.5, 0.88);
  bush.setDepth(y);
  motion.addSway(bush, {
    phase: motionPhase(x, y),
    frequency: 0.6 + (hash(y, x) % 16) / 100,
    amplitudeX: 0.7,
    amplitudeY: 0.4,
  });
  addObstacle(scene, blockers, x, y - 5, 22, 11);
}

function addLantern(
  scene: Phaser.Scene,
  blockers: Phaser.Physics.Arcade.StaticGroup,
  motion: EnvironmentMotion,
  x: number,
  y: number,
): void {
  const lantern = scene.add.image(x, y, "mossvale-lantern");
  lantern.setOrigin(0.5, 0.94);
  lantern.setDepth(y);
  const light = scene.add
    .image(x, y - 40, "mossvale-lantern-light")
    .setDepth(y + 1)
    .setAlpha(0.62);
  motion.addSway(light, {
    phase: motionPhase(x, y),
    frequency: 2.2,
    amplitudeY: 0.4,
    alphaMin: 0.46,
    alphaMax: 0.72,
  });
  addObstacle(scene, blockers, x, y - 3, 8, 7);
}

function addGroundProps(
  scene: Phaser.Scene,
  blockers: Phaser.Physics.Arcade.StaticGroup,
  motion: EnvironmentMotion,
): Phaser.GameObjects.Image {
  const trees = [
    // NW Woodland & Player Homestead Perimeter
    [110, 140, "pine"],
    [210, 110, "oak"],
    [140, 270, "oak"],
    [480, 150, "pine"],
    [570, 210, "oak"],
    [690, 120, "oak"],
    [700, 245, "pine"],
    [740, 330, "blossom"],
    [720, 480, "oak"],
    [1300, 140, "pine"],
    [70, 310, "oak"],
    [85, 480, "pine"],
    [650, 310, "blossom"],
    [740, 410, "oak"],
    // North of Town Square & Hotel
    // Kept clear for The Copper Ladle patio and customer approach.
    // West Outskirts & South Meadow & Southern Crystal Ridge
    [140, 720, "pine"],
    [130, 960, "pine"],
    [180, 1180, "oak"],
    [240, 1420, "pine"],
    [260, 1660, "oak"],
    [190, 1880, "pine"],
    [540, 1930, "blossom"],
    [640, 1780, "pine"],
    [820, 1640, "ancient"],
    [980, 1920, "oak"],
    [1320, 1940, "ancient"],
    [1640, 1920, "pine"],
    // Residential Quarter & South-East Town
    [940, 1640, "blossom"],
    [1190, 1620, "oak"],
    [1480, 1580, "blossom"],
    [1580, 1240, "oak"],
    // East Woods & Sunken Ruins Perimeter
    [2060, 240, "oak"],
    [2140, 540, "pine"],
    [2080, 1080, "oak"],
    [2180, 1380, "ancient"],
    [2480, 1480, "pine"],
    [2680, 1340, "oak"],
    [2700, 960, "ancient"],
    [2720, 680, "pine"],
    [2320, 220, "ancient"],
    [2640, 210, "oak"],
    // East Woods: a loose canopy frames the old trail and leaves the route open.
    [1940, 500, "oak"],
    [2020, 360, "pine"],
    [2110, 300, "ancient"],
    [2230, 350, "oak"],
    [2290, 430, "pine"],
  ] as const;

  trees.forEach(([x, y, kind]) => {
    addTree(scene, blockers, motion, x, y, kind);
  });

  const bushes = [
    [155, 220],
    [260, 160],
    [590, 170],
    [620, 440],
    [230, 560],
    [110, 610],
    [195, 840],
    [350, 1040],
    [1560, 1320],
    [2040, 980],
    [2280, 1140],
    [2580, 880],
    // Compact understory groups frame the old grove trail and riverside bends.
    [300, 610], [385, 635], [1780, 1060], [1860, 1120], [2480, 500],
  ] as const;

  bushes.forEach(([x, y]) => {
    addBush(scene, blockers, motion, x, y);
  });

  const groundPlants = [
    [185, 515, "mossvale-flowers"],
    [210, 385, "mossvale-fern"],
    [335, 510, "mossvale-flowers"],
    [600, 465, "mossvale-fern"],
    [205, 750, "mossvale-fern"],
    [1290, 1350, "pack-purple-flower"],
    [1430, 1350, "pack-purple-flower"],
    [1140, 1440, "mossvale-flowers"],
    [510, 1580, "mossvale-fern"],
    [2220, 1040, "pack-mushroom-cluster"],
    [360, 880, "pack-mushroom-cluster"],
    [2310, 790, "pack-purple-flower"],
    [700, 680, "mossvale-flowers"], [990, 540, "mossvale-fern"],
    [1750, 980, "mossvale-flowers"], [1900, 1210, "mossvale-fern"],
    [2460, 760, "mossvale-flowers"], [1520, 520, "pack-fern-herb"],
    // A planted border connects the inn garden edge to the cook-off patio.
    [1240, 310, "pack-gold-flower"], [1248, 465, "pack-red-flower"],
    [1782, 290, "pack-blue-flower"], [1778, 470, "pack-fern-herb"],
    [1030, 520, "pack-red-flower"], [1120, 500, "pack-gold-flower"],
  ] as const;

  groundPlants.forEach(([x, y, texture]) => {
    const texKey = scene.textures.exists(texture) ? texture : "mossvale-flowers";
    const plant = scene.add.image(x, y, texKey);
    plant.setOrigin(0.5, 0.88);
    plant.setDepth(y);
    motion.addSway(plant, {
      phase: motionPhase(x, y),
      frequency: 0.8 + (hash(y, x) % 15) / 100,
      amplitudeX: 0.7,
      amplitudeY: 0.7,
    });
  });

  const rocks = [
    [80, 375],
    [295, 290],
    [545, 495],
    [760, 260],
    [110, 780],
    [560, 1140],
    [1040, 1710],
    [1250, 1860],
    [1510, 1740],
    [1590, 1880],
    [2240, 620],
    [2590, 720],
  ] as const;

  let curiosityStone: Phaser.GameObjects.Image | null = null;
  rocks.forEach(([x, y], index) => {
    const usePackBoulder =
      index >= 5 && scene.textures.exists("pack-boulder-grey");
    const tex = usePackBoulder
      ? index % 2 === 0
        ? "pack-boulder-grey"
        : "pack-rock-grey"
      : "mossvale-rock";
    const rock = scene.add.image(x, y, tex);
    rock.setOrigin(0.5, 0.85);
    rock.setDepth(y);
    if (index === 2) {
      curiosityStone = rock;
    }

    if (index % 2 === 0 || usePackBoulder) {
      addObstacle(scene, blockers, x, y - 5, 24, 14);
    }
  });

  [
    [riverCenterAt(340) - 66, 340],
    [riverCenterAt(520) + 66, 520],
    [riverCenterAt(740) - 64, 740],
    [riverCenterAt(1060) - 66, 1060],
    [riverCenterAt(1260) + 66, 1260],
    [riverCenterAt(1520) - 64, 1520],
  ].forEach(([x, y], index) => {
    if (x !== undefined && y !== undefined) {
      const reedTex = scene.textures.exists("pack-cattails")
        ? "pack-cattails"
        : "mossvale-reeds";
      const reeds = scene.add.image(x, y, reedTex);
      reeds.setOrigin(0.5, 0.9);
      reeds.setDepth(y);
      reeds.setFlipX(index % 2 === 1);
    }
  });

  // Eight plaza lanterns set just inside the paving edges, near (but not on) the
  // corners, in a symmetric arrangement about the fountain centre (1264, 862):
  // a north/south pair inset from the top and bottom edges, and a west/east pair
  // inset from the left and right edges. All are kept out of the path mouths
  // (west y791-845; south forks x927-981 and x1153-1207), the building fronts,
  // the stalls and the fountain, so the lamps frame and light the square.
  const plazaLampPositions = [
    [1120, 716], // north pair (inset from the top edge)
    [1408, 716],
    [908, 770], // west pair (inset from the left edge, clear of the path mouth)
    [908, 922],
    [1120, 980], // south pair (inset from the bottom edge, clear of the forks)
    [1408, 980],
    [1620, 770], // east pair (inset from the right edge, away from the bridge)
    [1620, 922],
  ] as const;
  // Lamps beyond the plaza (homestead, east camp, residential quarter) keep the
  // wider world lit using the same redesigned lantern.
  const outerLampPositions = [
    [418, 416],
    [1980, 860],
    [1305, 1335],
    [965, 1365],
    [560, 1265],
  ] as const;
  [...plazaLampPositions, ...outerLampPositions].forEach(([x, y]) => {
    if (x !== undefined && y !== undefined) {
      addLantern(scene, blockers, motion, x, y);
    }
  });

  if (curiosityStone === null) {
    throw new Error("Mossvale's curiosity stone was not created.");
  }

  return curiosityStone;
}

function addGatherableResources(
  scene: Phaser.Scene,
): readonly GatherableResource[] {
  const resources: readonly Omit<GatherableResource, "visual">[] = [
    // Herbs & Glowmoss
    {
      id: "moss-by-the-path",
      itemId: "glowmoss",
      quantity: 2,
      position: { x: 690, y: 550 },
      textureKey: "pack-fern-herb",
      tint: 0xb9d687,
    },
    {
      id: "shaded-grove-moss",
      itemId: "glowmoss",
      quantity: 3,
      position: { x: 295, y: 340 },
      textureKey: "mossvale-fern",
      tint: 0xb9d687,
    },
    {
      id: "west-ridge-mint",
      itemId: "meadow_herb",
      quantity: 2,
      position: { x: 215, y: 920 },
      textureKey: "pack-fern-herb",
    },
    {
      id: "south-meadow-mint",
      itemId: "meadow_herb",
      quantity: 2,
      position: { x: 355, y: 1580 },
      textureKey: "pack-fern-herb",
    },
    {
      id: "south-green-mint",
      itemId: "meadow_herb",
      quantity: 2,
      position: { x: 875, y: 1510 },
      textureKey: "pack-fern-herb",
    },
    {
      id: "east-woods-mint",
      itemId: "meadow_herb",
      quantity: 2,
      position: { x: 2210, y: 1180 },
      textureKey: "pack-fern-herb",
    },
    {
      id: "east-trail-mint",
      itemId: "meadow_herb",
      quantity: 2,
      position: { x: 1990, y: 610 },
      textureKey: "pack-fern-herb",
    },
    {
      id: "east-woods-glowmoss",
      itemId: "glowmoss",
      quantity: 2,
      position: { x: 2075, y: 470 },
      textureKey: "pack-mushroom-cluster",
      tint: 0xb9d687,
    },
    {
      id: "ruins-moss",
      itemId: "glowmoss",
      quantity: 3,
      position: { x: 2360, y: 580 },
      textureKey: "mossvale-fern",
      tint: 0xb9d687,
    },

    // Wildflowers (varied colors & natural outdoor placement, never inside town plaza)
    {
      id: "west-path-wildflowers",
      itemId: "wildflower",
      quantity: 2,
      position: { x: 225, y: 690 },
      textureKey: "pack-gold-flower",
    },
    {
      id: "old-path-wildflowers",
      itemId: "wildflower",
      quantity: 2,
      position: { x: 330, y: 660 },
      textureKey: "pack-blue-flower",
    },
    {
      id: "homestead-red-flowers",
      itemId: "wildflower",
      quantity: 2,
      position: { x: 465, y: 490 },
      textureKey: "pack-red-flower",
    },
    {
      id: "jessie-meadow-purple",
      itemId: "wildflower",
      quantity: 2,
      position: { x: 1470, y: 1410 },
      textureKey: "pack-purple-flower",
    },
    {
      id: "south-meadow-wildflowers",
      itemId: "wildflower",
      quantity: 3,
      position: { x: 470, y: 1640 },
      textureKey: "pack-gold-flower",
    },
    {
      id: "south-meadow-bluebells",
      itemId: "wildflower",
      quantity: 2,
      position: { x: 320, y: 1765 },
      textureKey: "pack-blue-flower",
    },
    {
      id: "south-meadow-poppies",
      itemId: "wildflower",
      quantity: 2,
      position: { x: 565, y: 1840 },
      textureKey: "pack-red-flower",
    },
    {
      id: "east-clearing-wildflowers",
      itemId: "wildflower",
      quantity: 2,
      position: { x: 2360, y: 1260 },
      textureKey: "pack-purple-flower",
    },
    {
      id: "east-ridge-bluebells",
      itemId: "wildflower",
      quantity: 2,
      position: { x: 2240, y: 560 },
      textureKey: "pack-blue-flower",
    },

    // Stones & Minerals
    {
      id: "bridge-creekstone",
      itemId: "creekstone",
      quantity: 2,
      position: { x: 1650, y: 985 },
      textureKey: "pack-rock-grey",
    },
    {
      id: "far-bank-creekstone",
      itemId: "creekstone",
      quantity: 3,
      position: { x: 2010, y: 990 },
      textureKey: "pack-rock-grey",
    },
    {
      id: "east-trail-creekstone",
      itemId: "creekstone",
      quantity: 3,
      position: { x: 2260, y: 890 },
      textureKey: "pack-brown-mineral",
    },
    {
      id: "south-ridge-ore-west",
      itemId: "creekstone",
      quantity: 3,
      position: { x: 960, y: 1730 },
      textureKey: "pack-brown-mineral",
    },
    {
      id: "south-ridge-ore-east",
      itemId: "creekstone",
      quantity: 3,
      position: { x: 1360, y: 1760 },
      textureKey: "pack-rock-grey",
    },
    {
      id: "south-creek-stones",
      itemId: "creekstone",
      quantity: 2,
      position: { x: 1675, y: 1650 },
      textureKey: "pack-rock-grey",
    },

    // Rare Gems & Crystals (Southern Crystal Ridge & Sunken Ruins)
    {
      id: "south-quartz-1",
      itemId: "creek_crystal",
      quantity: 1,
      position: { x: 1145, y: 1835 },
      textureKey: "pack-crystal-spire",
    },
    {
      id: "south-quartz-2",
      itemId: "creek_crystal",
      quantity: 2,
      position: { x: 1475, y: 1875 },
      textureKey: "pack-crystal-small",
    },
    {
      id: "south-bend-quartz",
      itemId: "creek_crystal",
      quantity: 1,
      position: { x: 1645, y: 1840 },
      textureKey: "pack-crystal-small",
    },
    {
      id: "ruins-quartz",
      itemId: "creek_crystal",
      quantity: 2,
      position: { x: 2560, y: 470 },
      textureKey: "pack-crystal-spire",
    },
  ];

  return resources.map((resource) => {
    const fallbackTex =
      resource.itemId === "glowmoss" || resource.itemId === "meadow_herb"
        ? "mossvale-fern"
        : resource.itemId === "creekstone" || resource.itemId === "creek_crystal"
          ? "mossvale-rock"
          : "mossvale-flowers";
    const resolvedTex =
      resource.textureKey !== undefined && scene.textures.exists(resource.textureKey)
        ? resource.textureKey
        : fallbackTex;
    const scale =
      resolvedTex === "pack-red-flower" ||
      resolvedTex === "pack-blue-flower" ||
      resolvedTex === "pack-gold-flower"
        ? 1.5
        : resolvedTex === "pack-crystal-spire" || resolvedTex === "pack-crystal-small"
          ? 1.05
          : 1.15;
    const visual = scene.add
      .image(resource.position.x, resource.position.y, resolvedTex)
      .setOrigin(0.5, 0.9)
      .setDepth(resource.position.y)
      .setScale(scale);

    if (resource.itemId === "glowmoss") {
      visual.setRotation(Math.PI / 2);
    }

    if (resource.tint !== undefined) {
      visual.setTint(resource.tint);
    }

    return { ...resource, visual };
  });
}

function addFireflies(
  scene: Phaser.Scene,
  motion: EnvironmentMotion,
  exclusions: readonly Point[],
): FireflyGlow[] {
  // A small fixed pool of reusable sprites (created once, never per-frame) that
  // drift via the existing EnvironmentMotion sway system: gentle irregular
  // motion, vertical bob, brightness pulse and fade, all per-instance phased.
  // Each insect also gets a soft additive glow ABOVE the night tint so it reads
  // as a tiny living light against the dark; the glow follows the body and is
  // faded by the scene's light level (invisible by day).
  const maxFireflies = 150;
  const step = 96;
  const glows: FireflyGlow[] = [];
  let count = 0;

  for (let y = step; y < WORLD_HEIGHT && count < maxFireflies; y += step) {
    for (let x = step; x < WORLD_WIDTH && count < maxFireflies; x += step) {
      const seed = hash(x * 5 + 1, y * 3 + 7);
      const px = x + (seed % step) - step / 2;
      const py = y + ((seed >> 3) % step) - step / 2;
      // Only above open grassy areas: never water, paths, bridge, buildings,
      // the Copper Ladle, or object/interaction points.
      if (isGroundBlocked(px, py, exclusions)) {
        continue;
      }

      // Density varies with the environment: more in lush/overgrown patches,
      // fewer in ordinary open grassland. Never uniformly populated.
      const lush = valueNoise(px / 240, py / 240, 2);
      const base = grassField(Math.floor(px / 24), Math.floor(py / 24));
      const accept = 0.18 + base * 0.35 + (lush > 0.6 ? (lush - 0.6) * 0.9 : 0);
      if (((seed >> 6) & 0xff) / 255 > accept) {
        continue;
      }

      const scale = 0.8 + ((seed >> 16) % 45) / 100;
      const firefly = scene.add
        .image(px, py - 8, "mossvale-firefly")
        .setOrigin(0.5)
        .setScale(scale)
        .setDepth(py)
        .setAlpha(0.2);
      const phase = ((seed >> 2) % 628) / 100;
      motion.addSway(firefly, {
        phase,
        frequency: 0.5 + ((seed >> 8) % 55) / 100,
        amplitudeX: 7 + ((seed >> 12) % 9),
        amplitudeY: 3 + ((seed >> 18) % 5),
        alphaMin: 0.1,
        alphaMax: 0.5 + ((seed >> 22) % 25) / 100,
      });
      // Soft additive halo above the night tint; follows the body, faded by day.
      const glow = scene.add
        .image(px, py - 8, "mossvale-light-pool")
        .setScale(0.34 + (scale - 0.8) * 0.3)
        .setDepth(9401)
        .setBlendMode(Phaser.BlendModes.ADD)
        .setAlpha(0);
      glows.push({ body: firefly, glow, phase });
      count += 1;
    }
  }
  return glows;
}

function addCottageAndGarden(
  scene: Phaser.Scene,
  blockers: Phaser.Physics.Arcade.StaticGroup,
): {
  readonly signVisual: Phaser.GameObjects.Image;
  readonly gardenVisual: Phaser.GameObjects.Image;
} {
  const cottageX = 360;
  const cottageY = 200;
  const structures = scene.textures.exists("pack-village-structures")
    ? scene.textures.get("pack-village-structures").getSourceImage()
    : null;
  if (structures instanceof HTMLImageElement || structures instanceof HTMLCanvasElement) {
    if (!scene.textures.exists("mossvale-player-cottage")) {
      const texture = scene.textures.createCanvas("mossvale-player-cottage", 204, 235);
      if (texture !== null) {
        texture.getContext().imageSmoothingEnabled = false;
        texture.getContext().drawImage(structures, 26, 15, 204, 235, 0, 0, 204, 235);
        texture.refresh();
      }
    }
  }
  if (scene.textures.exists("mossvale-player-cottage")) {
    scene.add.image(250, cottageY, "mossvale-player-cottage")
      .setOrigin(0, 0).setDepth(cottageY + 235);
    // Block the rear and side walls, then leave only the narrow front doorway open.
    addObstacle(scene, blockers, 352, 350, 188, 14);
    addObstacle(scene, blockers, 258, 386, 12, 58);
    addObstacle(scene, blockers, 446, 386, 12, 58);
    addObstacle(scene, blockers, 331, 425, 146, 10);
    addObstacle(scene, blockers, 447, 425, 14, 10);
  } else {
    scene.add.image(cottageX, 380, "mossvale-cottage-body").setOrigin(0.5, 1).setDepth(380);
    scene.add.image(cottageX, 380, "mossvale-cottage-roof").setOrigin(0.5, 1).setDepth(381);
    addObstacle(scene, blockers, cottageX, 334, 132, 72);
  }

  const garden = scene.add.image(502, 410, "mossvale-garden");
  garden.setOrigin(0.5, 1);
  garden.setDepth(410);
  addObstacle(scene, blockers, 502, 380, 136, 48);
  // A small planted border makes the cottage entrance read as tended space.
  for (const [x, y, key] of [
    [425, 398, "mossvale-flowers"], [575, 398, "mossvale-fern"],
    [444, 444, "pack-gold-flower"], [554, 444, "pack-blue-flower"],
  ] as const) {
    const plant = scene.add.image(x, y, scene.textures.exists(key) ? key : "mossvale-flowers")
      .setOrigin(0.5, 0.9).setDepth(y);
    if (key.startsWith("pack-")) plant.setScale(1.2);
  }

  const signVisual = scene.add.image(260, 560, "mossvale-sign");
  signVisual.setOrigin(0.5, 0.9);
  signVisual.setDepth(560);

  return { signVisual, gardenVisual: garden };
}

function addMerebridgeEntrance(scene: Phaser.Scene, blockers: Phaser.Physics.Arcade.StaticGroup): void {
  if (!scene.textures.exists("pack-merebridge-gate")) {
    throw new Error("Merebridge's Pixel Crawler gateway art is unavailable.");
  }

  scene.add.image(150, 438, "pack-merebridge-gate")
      .setOrigin(0.5, 1)
      .setScale(1.65)
      .setDepth(438);
    // Leave the archway itself clear so the player can stand in its threshold.
    addObstacle(scene, blockers, 132, 416, 8, 36);
    addObstacle(scene, blockers, 168, 416, 8, 36);

    const wardlight = scene.add.sprite(150, 360, "merebridge-spells-blue")
      .setScale(0.62)
      .setAlpha(0.62)
      .setDepth(440);
    if (scene.anims.exists("merebridge-aether-pulse")) {
      wardlight.play("merebridge-aether-pulse");
    }

  const sign = scene.add.image(224, 449, "mossvale-sign")
    .setOrigin(0.5, 0.9)
    .setDepth(449);
  scene.add.text(sign.x, 405, "MEREBRIDGE\nWARD", {
    color: "#f0d8a4",
    fontFamily: "Georgia, serif",
    fontSize: "8px",
    fontStyle: "bold",
    align: "center",
    lineSpacing: -2,
    stroke: "#172720",
    strokeThickness: 3,
  }).setOrigin(0.5, 1).setDepth(450);
}

function addBridge(scene: Phaser.Scene): Phaser.GameObjects.Image {
  const bridge = scene.add.image(
    riverCenterAt(BRIDGE_Y),
    BRIDGE_Y,
    "mossvale-bridge",
  );
  bridge.setDepth(BRIDGE_Y - 10);
  return bridge;
}

function addTownDistricts(
  scene: Phaser.Scene,
  blockers: Phaser.Physics.Arcade.StaticGroup,
  motion: EnvironmentMotion,
): { readonly townBoard: Point; readonly barbecueGrill: Point; readonly crookedLanternDoor: Point } {
  // This crop is the complete, artist-authored Crooked Lantern Inn from the
  // Pixel Crawler village composition, kept at native pixel scale.
  if (!scene.textures.exists("mossvale-crooked-lantern-inn") && scene.textures.exists("pack-village-structures")) {
    const source = scene.textures.get("pack-village-structures").getSourceImage();
    if (source instanceof HTMLImageElement || source instanceof HTMLCanvasElement) {
      const texture = scene.textures.createCanvas("mossvale-crooked-lantern-inn", 310, 250);
      if (texture !== null) {
        texture.getContext().imageSmoothingEnabled = false;
        texture.getContext().drawImage(source, 330, 0, 310, 250, 0, 0, 310, 250);
        texture.refresh();
      }
    }
  }
  const innX = 820;
  const innY = 145;
  const crookedLanternDoor = { x: innX + 170, y: innY + 255 };
  if (scene.textures.exists("mossvale-crooked-lantern-inn")) {
    const inn = scene.add.image(innX, innY, "mossvale-crooked-lantern-inn")
      .setOrigin(0, 0).setDepth(innY + 250);
    inn.setName("mossvale-crooked-lantern-inn");
    // Match the building footprint while keeping its south-facing doorway clear.
    addObstacle(scene, blockers, innX + 12, innY + 180, 14, 134);
    addObstacle(scene, blockers, innX + 298, innY + 180, 14, 134);
    addObstacle(scene, blockers, innX + 155, innY + 115, 280, 14);
    addObstacle(scene, blockers, innX + 82, innY + 245, 148, 12);
    addObstacle(scene, blockers, innX + 258, innY + 245, 112, 12);
    scene.add.text(innX + 155, innY - 18, "THE CROOKED LANTERN INN", {
      color: "#f0d8a4", fontFamily: "Georgia, serif", fontSize: "11px", fontStyle: "bold",
      stroke: "#172720", strokeThickness: 4, letterSpacing: 1,
    }).setOrigin(0.5, 1).setDepth(651);
  }
  // 1. The Crooked Lantern Tavern (north-west edge of Town Square)
  const tavernTex = scene.textures.exists("pack-tavern")
    ? "pack-tavern"
    : "mossvale-tavern";
  const tavern = scene.add
    .image(1020, 775, tavernTex)
    .setOrigin(0.5, 1)
    .setDepth(756);
  addObstacle(scene, blockers, tavern.x, 730, 176, 72);
  scene.add
    .text(1020, 780, "THE CROOKED LANTERN", {
      color: "#f0d8a4",
      fontFamily: "Georgia, serif",
      fontSize: "8px",
      fontStyle: "bold",
      stroke: "#172720",
      strokeThickness: 3,
      letterSpacing: 1,
    })
    .setOrigin(0.5)
    .setDepth(792);

  // Woodland hearth north-west of the plaza. The tree ring frames the clearing
  // but leaves its southern stone approach open for players and townspeople.
  addTree(scene, blockers, motion, 744, 606, "oak");
  addTree(scene, blockers, motion, 948, 606, "oak");

  // Two separate fires make this a social cooking spot: the grill stays the
  // recipe station while the small bonfire anchors the seating area.
  const barbecueGrill = { x: 836, y: 628 };
  if (scene.textures.exists("pack-grill")) {
    const grill = scene.add
      .sprite(barbecueGrill.x, barbecueGrill.y, "pack-grill", 0)
      .setOrigin(0.5, 0.85)
      .setScale(1.12)
      .setDepth(barbecueGrill.y);
    if (scene.anims.exists("pack-grill-burn")) {
      grill.play("pack-grill-burn");
    }
    addObstacle(scene, blockers, barbecueGrill.x, barbecueGrill.y - 8, 48, 25);
  }
  if (scene.textures.exists("pack-bonfire")) {
    const bonfire = scene.add
      .sprite(878, 662, "pack-bonfire", 0)
      .setOrigin(0.5, 0.85)
      .setDepth(662);
    if (scene.anims.exists("pack-bonfire-burn")) {
      bonfire.play("pack-bonfire-burn");
    }
    addObstacle(scene, blockers, 878, 654, 34, 14);
  }
  if (scene.textures.exists("pack-cooker-tripod")) {
    scene.add
      .image(878, 662, "pack-cooker-tripod")
      .setOrigin(0.5, 1)
      .setScale(0.8)
      .setDepth(663);
  }
  if (scene.textures.exists("pack-pan-cooking")) {
    const pan = scene.add
      .sprite(878, 636, "pack-pan-cooking", 0)
      .setOrigin(0.5)
      .setScale(0.8)
      .setDepth(665);
    if (scene.anims.exists("pack-pan-sizzle")) {
      pan.play("pack-pan-sizzle");
    }
  }
  if (scene.textures.exists("pack-smoke")) {
    const smoke = scene.add
      .sprite(878, 636, "pack-smoke", 0)
      .setOrigin(0.5, 1)
      .setAlpha(0.48)
      .setDepth(661);
    if (scene.anims.exists("pack-smoke-rise")) {
      smoke.play("pack-smoke-rise");
    }
  }
  if (scene.textures.exists("pack-wooden-bench")) {
    for (const [x, y] of [[790, 684], [916, 684]] as const) {
      scene.add
        .image(x, y, "pack-wooden-bench")
        .setOrigin(0.5, 0.85)
        .setDepth(y);
      addObstacle(scene, blockers, x, y - 5, 38, 10);
    }
  }
  scene.add
    .text(barbecueGrill.x, 554, "TAVERN HEARTH", {
      color: "#f2c98a",
      fontFamily: "Georgia, serif",
      fontSize: "7px",
      fontStyle: "bold",
      stroke: "#172720",
      strokeThickness: 3,
      letterSpacing: 1,
    })
    .setOrigin(0.5)
    .setDepth(792);

  // 2. Briarwood Inn — Mossvale's Town Hotel (north-east edge of Town Square)
  const hotelTex = scene.textures.exists("pack-hotel")
    ? "pack-hotel"
    : "mossvale-tavern";
  const hotel = scene.add
    .image(1500, 775, hotelTex)
    .setOrigin(0.5, 1)
    .setDepth(756);
  addObstacle(scene, blockers, hotel.x, 728, 192, 76);
  scene.add
    .text(1500, 780, "BRIARWOOD INN", {
      color: "#f5dfb2",
      fontFamily: "Georgia, serif",
      fontSize: "8px",
      fontStyle: "bold",
      stroke: "#172720",
      strokeThickness: 3,
      letterSpacing: 1,
    })
    .setOrigin(0.5)
    .setDepth(792);

  // 3. Town Plaza Fountain — the central landmark: a handcrafted medieval stone
  // fountain with a two-tier basin and gently animated flowing water. Positioned
  // at the heart of the square, clear of the path mouths and the noticeboard.
  const well = scene.add
    .sprite(1264, 862, "mossvale-fountain")
    .setOrigin(0.5, 0.92)
    .setDepth(862);
  if (scene.anims.exists("mossvale-fountain-flow")) {
    well.play("mossvale-fountain-flow");
  }
  addObstacle(scene, blockers, well.x, well.y - 14, 70, 30);

  const townBoardPos = { x: 980, y: 860 };
  scene.add
    .image(townBoardPos.x, townBoardPos.y, "mossvale-sign")
    .setOrigin(0.5, 0.9)
    .setDepth(townBoardPos.y);
  addObstacle(scene, blockers, townBoardPos.x, townBoardPos.y - 4, 16, 10);

  // 4. Market Stalls (paved Market Terrace east of Town Square)
  const stallA = scene.add
    .image(1535, 845, "mossvale-market-stall-a")
    .setOrigin(0.5, 0.88)
    .setDepth(838);
  addObstacle(scene, blockers, stallA.x, stallA.y - 10, 68, 26);

  const stallB = scene.add
    .image(1535, 955, "mossvale-market-stall-b")
    .setOrigin(0.5, 0.88)
    .setDepth(948);
  addObstacle(scene, blockers, stallB.x, stallB.y - 10, 68, 26);

  // 5. Bram's Smithy House (South-West District, on its own plot west of his Workshop)
  const bramHouseTex = scene.textures.exists("pack-house-bram")
    ? "pack-house-bram"
    : "mossvale-town-house-ochre";
  const jessieHouseTex = scene.textures.exists("pack-house-jessie")
    ? "pack-house-jessie"
    : "mossvale-town-house-blue";
  const pellaHouseTex = scene.textures.exists("pack-house-pella")
    ? "pack-house-pella"
    : "mossvale-town-house-ochre";

  const bramHouse = scene.add
    .image(410, 1270, bramHouseTex)
    .setOrigin(0.5, 1)
    .setDepth(1254);
  addObstacle(scene, blockers, bramHouse.x, 1234, 120, 58);

  // 6. Pella's Studio (Residential Quarter, south of Town Square)
  const pellaHouse = scene.add
    .image(1020, 1340, pellaHouseTex)
    .setOrigin(0.5, 1)
    .setDepth(1324);
  addObstacle(scene, blockers, pellaHouse.x, 1304, 116, 58);

  // 7. Jessie's Cottage (Residential Quarter, sunny eastern plot)
  const jessieHouse = scene.add
    .image(1360, 1310, jessieHouseTex)
    .setOrigin(0.5, 1)
    .setDepth(1294);
  addObstacle(scene, blockers, jessieHouse.x, 1274, 116, 58);
  scene.add
    .text(1360, 1318, "JESSIE'S COTTAGE", {
      color: "#e6d7b6",
      fontFamily: "Georgia, serif",
      fontSize: "8px",
      fontStyle: "bold",
      stroke: "#172720",
      strokeThickness: 3,
    })
    .setOrigin(0.5)
    .setDepth(1326);

  // 8. Seating — crafted benches. The four old north-row plaza chairs are
  // removed; seating now sits in a symmetric arc framing the central fountain,
  // pulled inward from the corners. Positions are mirrored about the fountain
  // centre (1264, 862) so the square reads as one composed space.
  const benchTex = scene.textures.exists("pack-wooden-bench")
    ? "pack-wooden-bench"
    : "mossvale-bench";
  const residentialBenches = [
    [1360, 1352],
    [1085, 1365],
    [410, 1312],
  ] as const;
  residentialBenches.forEach(([bx, by]) => {
    scene.add
      .image(bx, by, benchTex)
      .setOrigin(0.5, 0.85)
      .setScale(benchTex === "pack-wooden-bench" ? 0.72 : 1)
      .setDepth(by);
    addObstacle(scene, blockers, bx, by - 5, 42, 14);
  });
  // Plaza seating: four identical (never mirrored) benches, pulled inward to
  // frame the fountain. The artwork keeps one consistent orientation everywhere;
  // placement alone makes them read naturally.
  const plazaSeating = [
    [1168, 800], // north-west of fountain
    [1360, 800], // north-east of fountain
    [1168, 924], // south-west of fountain
    [1360, 924], // south-east of fountain
  ] as const;
  plazaSeating.forEach(([bx, by]) => {
    scene.add
      .image(bx, by, "mossvale-bench")
      .setOrigin(0.5, 0.85)
      .setDepth(by);
    addObstacle(scene, blockers, bx, by - 5, 56, 12);
  });

  // The orange planter is painted into the ground texture (paintPlazaPlanter);
  // the raised ornamental plants that grow out of it are placed here as sprites.
  addPlazaPerimeterGarden(scene);

  if (scene.textures.exists("pack-flowerbox")) {
    // Flowerboxes are placed only at the residential plots. The two boxes that
    // used to flank the Briarwood Inn's OLD position (x~1300, y775) were removed
    // with the inn's move — they read as floating rectangular leftovers.
    const boxes = [
      [1322, 1310],
      [1398, 1310],
      [982, 1340],
      [372, 1270],
    ] as const;
    boxes.forEach(([fx, fy]) => {
      scene.add
        .image(fx, fy, "pack-flowerbox")
        .setOrigin(0.5, 0.85)
        .setDepth(fy + 1);
    });
  }

  return { townBoard: townBoardPos, barbecueGrill, crookedLanternDoor };
}

function addWorkshopPavilion(
  scene: Phaser.Scene,
  blockers: Phaser.Physics.Arcade.StaticGroup,
): { readonly workbench: Point; readonly weaponRack: Point } {
  const cx = 640;
  const cy = 1280;

  scene.add
    .image(cx, cy - 4, "mossvale-workshop-pad")
    .setOrigin(0.5)
    .setDepth(-880);

  const benchTex = scene.textures.exists("pack-workbench-station")
    ? "pack-workbench-station"
    : "mossvale-workbench";
  const workbench = scene.add
    .image(cx - 32, cy - 12, benchTex)
    .setOrigin(0.5, 0.85)
    .setScale(benchTex === "pack-workbench-station" ? 0.9 : 1)
    .setDepth(cy - 12);

  const anvilTex = scene.textures.exists("pack-anvil-station")
    ? "pack-anvil-station"
    : "mossvale-anvil";
  const anvil = scene.add
    .image(cx + 30, cy - 8, anvilTex)
    .setOrigin(0.5, 0.85)
    .setScale(anvilTex === "pack-anvil-station" ? 0.82 : 1)
    .setDepth(cy - 8);

  addObstacle(scene, blockers, workbench.x, workbench.y - 10, 54, 24);
  addObstacle(scene, blockers, anvil.x, anvil.y - 10, 56, 26);

  // A separate rack keeps Bram's shop physically distinct from the craft bench.
  const rackX = cx + 92;
  const rackY = cy - 16;
  scene.add.image(rackX, rackY, "mossvale-weapon-rack")
    .setOrigin(0.5, 0.85)
    .setDepth(rackY);
  for (const [offset, weapon] of [
    [-12, "weapon-creekstone_spear"],
    [0, "weapon-bonebound_blade"],
    [12, "weapon-quartz_edge"],
  ] as const) {
    if (scene.textures.exists(weapon)) {
      scene.add.image(rackX + offset, rackY - 15, weapon)
        .setOrigin(0.5, 0.9)
        .setScale(0.55)
        .setDepth(rackY - 2);
    }
  }
  addObstacle(scene, blockers, rackX, rackY - 8, 48, 22);

  // Stacked shipping pieces and a tool rest sit at the rear edge, leaving the
  // approach to Bram and the two stations open.
  for (const [x, y, key] of [
    [cx - 100, cy + 25, "mossvale-workshop-crate"],
    [cx + 116, cy + 25, "mossvale-workshop-barrel"],
  ] as const) {
    const prop = scene.add.image(x, y, key).setOrigin(0.5, 0.9).setDepth(y);
    addObstacle(scene, blockers, x, y - 5, prop.width * 0.72, prop.height * 0.45);
  }

  if (scene.textures.exists("pack-bonfire")) {
    const bonfire = scene.add
      .sprite(cx + 58, cy + 8, "pack-bonfire", 0)
      .setScale(1.5)
      .setDepth(cy + 8);
    if (scene.anims.exists("pack-bonfire-burn")) {
      bonfire.play("pack-bonfire-burn");
    }
    addObstacle(scene, blockers, cx + 58, cy + 8, 26, 20);
  }

  scene.add
    .text(cx, cy - 60, "MOSSVALE WORKSHOP", {
      color: "#f0d8a4",
      fontFamily: "Georgia, serif",
      fontSize: "9px",
      fontStyle: "bold",
      stroke: "#172720",
      strokeThickness: 3,
      letterSpacing: 1,
    })
    .setOrigin(0.5)
    .setDepth(cy + 20);

  return {
    workbench: { x: cx - 32, y: cy - 64 },
    weaponRack: { x: rackX, y: cy - 64 },
  };
}

function addCopperLadleVenue(scene: Phaser.Scene, blockers: Phaser.Physics.Arcade.StaticGroup): void {
  // Shift the cook-off west to give its deck a clean, continuous river-side margin.
  const x = 1480, y = 360;

  const pad = scene.add.graphics().setDepth(-870);
  pad.fillStyle(0x47372b, 0.24).fillEllipse(x, y + 35, 640, 365);
  pad.fillStyle(0x806547, 0.98).fillRoundedRect(x - 292, y - 124, 584, 300, 28);
  pad.lineStyle(5, 0xc18a50, 0.98).strokeRoundedRect(x - 292, y - 124, 584, 300, 28);
  pad.fillStyle(0xb49a70, 0.98).fillRoundedRect(x - 278, y - 110, 556, 272, 22);
  for (let row = 0; row < 9; row++) {
    const plankY = y - 96 + row * 30;
    pad.lineStyle(2, row % 2 ? 0x8c7554 : 0xc8af83, 0.72)
      .lineBetween(x - 267, plankY, x + 267, plankY);
    pad.fillStyle(0x76593d, 0.28).fillRect(x - 258, plankY + 7, 4, 2);
    pad.fillStyle(0x76593d, 0.28).fillRect(x + 252, plankY + 18, 4, 2);
  }
  scene.add.text(x, y - 166, "THE COPPER LADLE", {
    fontFamily: "Georgia, serif", fontSize: "22px", fontStyle: "bold", color: "#f0d8a4",
    stroke: "#172720", strokeThickness: 4, letterSpacing: 1,
  }).setOrigin(0.5).setDepth(y - 166);
  scene.add.text(x, y - 143, "MOSSVALE'S FRIENDLY COOK-OFF", {
    fontFamily: "Georgia, serif", fontSize: "11px", color: "#f4e8c8", letterSpacing: 1,
    stroke: "#172720", strokeThickness: 3,
  }).setOrigin(0.5).setDepth(y - 143);

  // Four separate prep bays use the pack's counter, cookware and produce atlases.
  const stations = [
    { sx: -120, sy: -40, number: 1 }, { sx: 120, sy: -40, number: 2 },
    { sx: -120, sy: 85, number: 3 }, { sx: 120, sy: 85, number: 4 },
  ] as const;
  for (const station of stations) {
    const stationX = x + station.sx;
    const stationY = y + station.sy;
    if (scene.textures.exists("pack-ladle-prep-counter")) {
      scene.add.image(stationX, stationY, "pack-ladle-prep-counter")
        .setScale(2.55).setDepth(stationY + 1);
    } else {
      scene.add.rectangle(stationX, stationY, 104, 66, 0x69432d)
        .setStrokeStyle(4, 0xd09a58).setDepth(stationY + 1);
    }
    if (scene.textures.exists("pack-grill") && (station.number === 1 || station.number === 4)) {
      const grill = scene.add.sprite(stationX, stationY - 12, "pack-grill", 0)
        .setOrigin(0.5, 0.65).setScale(0.82).setDepth(stationY + 3);
      if (scene.anims.exists("pack-grill-burn")) grill.play("pack-grill-burn");
    }
    if (scene.textures.exists("pack-pan-cooking") && (station.number === 2 || station.number === 3)) {
      const pan = scene.add.sprite(stationX, stationY - 13, "pack-pan-cooking", 0)
        .setScale(1.15).setDepth(stationY + 4);
      if (scene.anims.exists("pack-pan-sizzle")) pan.play("pack-pan-sizzle");
    }
    if (scene.textures.exists("pack-ladle-produce")) {
      scene.add.image(stationX - 34, stationY - 15, "pack-ladle-produce")
        .setScale(0.78).setDepth(stationY + 5);
    }
    if (scene.textures.exists("pack-ladle-pot") && (station.number === 3 || station.number === 4)) {
      scene.add.image(stationX + 31, stationY + 7, "pack-ladle-pot")
        .setScale(1.2).setDepth(stationY + 6);
    }
    if (scene.textures.exists("pack-smoke")) {
      const smoke = scene.add.sprite(stationX + 5, stationY - 31, "pack-smoke", 0)
        .setOrigin(0.5, 1).setScale(0.5).setAlpha(0.55).setDepth(stationY + 7);
      if (scene.anims.exists("pack-smoke-rise")) smoke.play("pack-smoke-rise");
    }
    scene.add.text(stationX, stationY + 34, `PREP ${station.number}`, {
      fontSize: "11px", fontFamily: "Georgia, serif", fontStyle: "bold", color: "#fff0c8",
      stroke: "#30241d", strokeThickness: 3,
    }).setOrigin(0.5).setDepth(stationY + 36);
    addObstacle(scene, blockers, stationX, stationY + 5, 68, 28);
  }

  // Dining furniture makes this a gathering place as well as a cook line.
  for (const [tableX, tableY] of [[x - 230, y + 15], [x + 230, y + 15]] as const) {
    if (scene.textures.exists("pack-ladle-furniture-set")) {
      scene.add.image(tableX, tableY, "pack-ladle-furniture-set")
        .setScale(0.95).setDepth(tableY + 14);
    }
    addObstacle(scene, blockers, tableX, tableY + 4, 36, 24);
  }

  // A shared scoreboard, linen, herbs and welcoming lanterns finish the stall.
  scene.add.rectangle(x, y - 105, 188, 30, 0x2e4235).setStrokeStyle(3, 0xd1ae69).setDepth(y - 107);
  scene.add.text(x, y - 105, "TODAY'S LADLE BOARD", {
    fontSize: "10px", fontFamily: "Georgia, serif", fontStyle: "bold", color: "#f0d8a4",
  }).setOrigin(0.5).setDepth(y - 106);
  for (const [lx, ly] of [[x - 260, y - 35], [x + 260, y - 35]] as const) {
    if (scene.textures.exists("pack-fern-herb")) {
      scene.add.image(lx, ly, "pack-fern-herb").setOrigin(0.5, 1).setScale(0.72).setDepth(ly);
    }
    scene.add.circle(lx, ly + 13, 5, 0xf0c675).setStrokeStyle(2, 0x71442e).setDepth(ly + 14);
  }
  // The visible raised deck has solid rear and side edges and a broad south entrance.
  addObstacle(scene, blockers, x, y - 124, 584, 8);
  addObstacle(scene, blockers, x - 292, y + 26, 8, 300);
  addObstacle(scene, blockers, x + 292, y + 26, 8, 300);
  addObstacle(scene, blockers, x - 225, y + 176, 142, 8);
  addObstacle(scene, blockers, x + 225, y + 176, 142, 8);
}

function addSunkenRuins(
  scene: Phaser.Scene,
  blockers: Phaser.Physics.Arcade.StaticGroup,
): Point {
  const rx = 2480;
  const ry = 520;

  scene.add
    .image(rx, ry - 5, "mossvale-ruin-floor")
    .setOrigin(0.5)
    .setDepth(-890);

  const pillars = [
    [rx - 125, ry - 80],
    [rx + 125, ry - 80],
    [rx - 125, ry + 78],
    [rx + 125, ry + 78],
  ] as const;

  pillars.forEach(([px, py]) => {
    scene.add
      .image(px, py, "mossvale-ruin-pillar")
      .setOrigin(0.5, 0.88)
      .setDepth(py);
    addObstacle(scene, blockers, px, py - 8, 24, 18);
  });

  // Ancient Waystone Shrine
  const waystonePos = { x: rx, y: ry - 32 };
  const waystone = scene.add
    .image(waystonePos.x, waystonePos.y, "mossvale-waymark-returning")
    .setOrigin(0.5, 0.9)
    .setScale(1.6)
    .setDepth(waystonePos.y);
  waystone.setTint(0x9be3d0);
  addObstacle(scene, blockers, waystonePos.x, waystonePos.y - 8, 24, 18);

  scene.add
    .text(rx, ry - 124, "SUNKEN RUINS", {
      color: "#d4e6d2",
      fontFamily: "Georgia, serif",
      fontSize: "9px",
      fontStyle: "bold",
      stroke: "#172720",
      strokeThickness: 3,
      letterSpacing: 1,
    })
    .setOrigin(0.5)
    .setDepth(ry + 90);

  // East trail camp bonfire
  if (scene.textures.exists("pack-bonfire")) {
    const campFire = scene.add
      .sprite(2140, 865, "pack-bonfire", 0)
      .setScale(1.5)
      .setDepth(865);
    if (scene.anims.exists("pack-bonfire-burn")) {
      campFire.play("pack-bonfire-burn");
    }
    addObstacle(scene, blockers, 2140, 865, 26, 20);
  }

  // Eastern Pass exit marker to Whispering Hollow
  scene.add
    .image(2790, 492, "mossvale-sign")
    .setOrigin(0.5, 0.9)
    .setDepth(492);
  scene.add
    .text(2790, 458, "→ WHISPERING\nHOLLOW", {
      color: "#c5ebd6",
      fontFamily: "Georgia, serif",
      fontSize: "8px",
      fontStyle: "bold",
      align: "center",
      stroke: "#172720",
      strokeThickness: 3,
    })
    .setOrigin(0.5)
    .setDepth(500);

  return { x: waystonePos.x, y: waystonePos.y + 18 };
}

function addSupplyCaches(
  scene: Phaser.Scene,
  blockers: Phaser.Physics.Arcade.StaticGroup,
): readonly SupplyCache[] {
  const caches = [
    {
      id: "south-meadow-cache",
      position: { x: 430, y: 1680 },
      items: [
        { itemId: "portable_workbench" as const, quantity: 1 },
        { itemId: "creekstone" as const, quantity: 2 },
        { itemId: "herbal_salve" as const, quantity: 1 },
      ],
    },
    {
      id: "east-woods-cache",
      position: { x: 2340, y: 1220 },
      items: [
        { itemId: "bone_shard" as const, quantity: 2 },
        { itemId: "herbal_salve" as const, quantity: 1 },
      ],
    },
    {
      id: "crystal-ridge-cache",
      position: { x: 1525, y: 1850 },
      items: [
        { itemId: "creek_crystal" as const, quantity: 2 },
        { itemId: "herbal_salve" as const, quantity: 1 },
      ],
    },
  ];

  return caches.map((cache) => {
    const visual = scene.add
      .image(cache.position.x, cache.position.y, "mossvale-supply-chest")
      .setOrigin(0.5, 0.85)
      .setDepth(cache.position.y);
    addObstacle(scene, blockers, cache.position.x, cache.position.y - 4, 20, 12);
    return { ...cache, visual };
  });
}

const ENEMY_SPAWNS: readonly EnemySpawnPoint[] = [
  { id: "east-scout-1", kind: "scout", x: 2180, y: 1020 },
  { id: "east-scout-2", kind: "scout", x: 2310, y: 1120 },
  { id: "ruins-stalker-1", kind: "stalker", x: 2360, y: 640 },
  { id: "ruins-stalker-2", kind: "stalker", x: 2590, y: 630 },
  { id: "ruins-warden", kind: "warden", x: 2480, y: 545 },
  { id: "south-ridge-scout-1", kind: "scout", x: 930, y: 1790 },
  { id: "south-ridge-scout-2", kind: "scout", x: 1230, y: 1780 },
  { id: "south-ridge-stalker-1", kind: "stalker", x: 1480, y: 1810 },
];

export function createMossvaleWorld(scene: Phaser.Scene): WorldProps {
  createMossvaleTextures(scene);
  createPackBuildingTextures(scene);
  createGroundTexture(scene);
  createPixelTexture(scene, "mossvale-water-ribbon", 26, 4, (context) => {
    context.fillStyle = "#6cbbe8";
    context.fillRect(1, 1, 11, 1);
    context.fillRect(8, 2, 16, 1);
    context.fillStyle = "#a8ddf7";
    context.fillRect(4, 1, 5, 1);
    context.fillRect(18, 2, 5, 1);
  });

  const ground = scene.add.image(0, 0, "mossvale-ground");
  ground.setOrigin(0);
  ground.setDepth(-1000);

  const blockers = scene.physics.add.staticGroup();
  const motion = new EnvironmentMotion();
  addRiverCollision(scene, blockers);
  const curiosityStone = addGroundProps(scene, blockers, motion);
  const returningRoad = addReturningRoad(scene);
  const cottageProps = addCottageAndGarden(scene, blockers);
  // The Mossvale entrance is intentionally closed; Merebridge remains loaded
  // and its internal return route is preserved for players already there.
  addTree(scene, blockers, motion, 130, 430, "oak");
  addBush(scene, blockers, motion, 182, 448);
  const townDistricts = addTownDistricts(scene, blockers, motion);
  addCopperLadleVenue(scene, blockers);
  const workshopStations = addWorkshopPavilion(scene, blockers);
  const ancientWaystone = addSunkenRuins(scene, blockers);
  const supplyCaches = addSupplyCaches(scene, blockers);
  const gatherableResources = addGatherableResources(scene);

  // Plant vegetation last so it can exclude real object/interaction locations.
  const vegetationExclusions: Point[] = [
    { x: 428, y: 420 }, // cottage door
    townDistricts.townBoard,
    townDistricts.barbecueGrill,
    townDistricts.crookedLanternDoor,
    workshopStations.workbench,
    workshopStations.weaponRack,
    { x: ancientWaystone.x, y: ancientWaystone.y },
    ...gatherableResources.map((resource) => resource.position),
    ...supplyCaches.map((cache) => cache.position),
  ];
  const vegetation = addGroundVegetation(scene, vegetationExclusions);
  // Lush green fringe hugging the outside of the plaza paving.
  const plazaFringe = addPlazaPerimeterVegetation(scene, vegetationExclusions);

  addWaterRibbons(scene, motion);
  const fireflyGlows = addFireflies(scene, motion, vegetationExclusions);
  const bridgeVisual = addBridge(scene);

  // Warm pools of light that brighten at dusk/night. Rendered with additive blend
  // ABOVE the night tint (depth 9401 > 9400) so lamps and the campfire genuinely
  // illuminate the darkened ground, paving and foliage around them. Centres sit at
  // each source's ground position; scale sets the pool radius. Inhabited areas get
  // more/warmer light, wilderness stays dark.
  const lightSources = [
    // Plaza lamps (ground-centred pools).
    [1120, 716, 1.5],
    [1408, 716, 1.5],
    [908, 770, 1.5],
    [908, 922, 1.5],
    [1120, 980, 1.5],
    [1408, 980, 1.5],
    [1620, 770, 1.5],
    [1620, 922, 1.5],
    // Outer lamps (homestead, east camp, residential quarter).
    [418, 416, 1.5],
    [1980, 860, 1.6],
    [1305, 1335, 1.5],
    [965, 1365, 1.5],
    [560, 1265, 1.5],
    // Warm inhabited fronts: Copper Ladle patio, stalls, residential plots.
    [1020, 740, 2.2],
    [1500, 740, 2.2],
    [698, 1288, 1.9],
    [1360, 1280, 1.8],
    [1020, 1310, 1.8],
    // Campfire: the strongest, warmest source in the wilderness.
    [2140, 865, 2.4],
  ] as const;
  const lightPools = lightSources.map(([gx, gy, scale]) =>
    scene.add
      .image(gx, gy, "mossvale-light-pool")
      .setScale(scale)
      .setAlpha(0)
      .setDepth(9401)
      .setBlendMode(Phaser.BlendModes.ADD),
  );

  motion.update(0);

  return {
    blockers,
    motion,
    curiosityStone,
    vegetation: [...vegetation, ...plazaFringe],
    gardenVisual: cottageProps.gardenVisual,
    signVisual: cottageProps.signVisual,
    bridgeVisual,
    ...returningRoad,
    gatherableResources,
    supplyCaches,
    houseDoor: { x: 428, y: 420 },
    crookedLanternDoor: townDistricts.crookedLanternDoor,
    sign: { x: 260, y: 560 },
    townBoard: townDistricts.townBoard,
    barbecueGrill: townDistricts.barbecueGrill,
    bridgeKeeperPos: { x: riverCenterAt(BRIDGE_Y) - 145, y: BRIDGE_Y - 32 },
    workshopStation: workshopStations.workbench,
    weaponRackStation: workshopStations.weaponRack,
    ancientWaystone,
    campFirePos: { x: 2140, y: 865 },
    eastPassExit: { x: 2810, y: 520 },
    westPassExit: { x: 150, y: 420 },
    enemySpawns: ENEMY_SPAWNS,
    lightPools,
    fireflyGlows,
    width: WORLD_WIDTH,
    height: WORLD_HEIGHT,
  };
}
