import Phaser from "phaser";

import type { FootstepSurface } from "../audio/GameAudioController";
import { EnvironmentMotion } from "../systems/EnvironmentMotion";
import type { GatherableResource } from "../systems/GatheringSystem";
import { createPackBuildingTextures } from "./BuildingComposer";
import { createMossvaleTextures, createPixelTexture } from "./pixelArt";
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
  readonly nightGlows: readonly Phaser.GameObjects.Image[];
  readonly width: number;
  readonly height: number;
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

export function getMossvaleSurfaceAt(x: number, y: number): FootstepSurface {
  if (isBridgeTile(x, y)) {
    return "wood";
  }
  const inTownPlaza = x >= 896 && x <= 1424 && y >= 720 && y <= 1040;
  const inTavernHearthPath = x >= 816 && x < 896 && y >= 688 && y < 752;
  const inMarketTerrace = x >= 1424 && x <= 1616 && y >= 784 && y <= 1008;
  const inSunkenRuins = x >= 2336 && x <= 2624 && y >= 416 && y <= 624;
  if (inTownPlaza || inTavernHearthPath || inMarketTerrace || inSunkenRuins) {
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
    const pathColors = ["#a77b4c", "#b18452", "#b98c57", "#a47a4e", "#9b754b", "#c09560"];
    context.fillStyle =
      pathColors[seed % pathColors.length] ?? pathColors[0] ?? "#ad8251";
    context.fillRect(x, y, GROUND_CELL_SIZE, GROUND_CELL_SIZE);
    if (seed % 7 === 0) {
      context.fillStyle = "rgba(76, 57, 39, 0.24)";
      context.fillRect(x, y + 3, 4, 1);
    }
    if (seed % 13 === 0) {
      context.fillStyle = "#d0a76e";
      context.fillRect(x, y + 1, 3, 1);
    } else if (seed % 19 === 0) {
      context.fillStyle = "#8d6a45";
      context.fillRect(x + 1, y + 3, 2, 1);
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
  // few path-toned pixels (deterministic dither) so the edge is not a hard line.
  if (pathDistance < 27 + GROUND_CELL_SIZE * 2 && seed % 2 === 0) {
    const pathTone = ["#a77b4c", "#b18452", "#b98c57"][seed % 3] ?? "#a77b4c";
    context.fillStyle = pathTone;
    context.fillRect(x + (seed % 3), y + (seed % 3), 1, 1);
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

      // Opaque Pixel Crawler stone-brick & cobblestone plaza covering the civilized town center
      if (scene.textures.exists("pack-floors-tiles")) {
        const floorImg = scene.textures.get("pack-floors-tiles").getSourceImage();
        if (
          floorImg instanceof HTMLImageElement ||
          floorImg instanceof HTMLCanvasElement
        ) {
          context.imageSmoothingEnabled = false;
          const isPlazaTile = (tx: number, ty: number): boolean => {
            // Main central square (896..1424, 752..1040)
            if (tx >= 896 && tx < 1424 && ty >= 752 && ty < 1040) {
              return true;
            }
            // Tavern & Hotel forecourts (connecting seamlessly to the north edge)
            if (tx >= 960 && tx < 1088 && ty >= 720 && ty < 752) {
              return true;
            }
            // Short stone path connects the wooded tavern hearth to the plaza.
            if (tx >= 816 && tx < 896 && ty >= 688 && ty < 752) {
              return true;
            }
            if (tx >= 1232 && tx < 1376 && ty >= 720 && ty < 752) {
              return true;
            }
            // Connected Market Terrace on the east side
            if (tx >= 1424 && tx < 1616 && ty >= 784 && ty < 1008) {
              return true;
            }
            return false;
          };

          for (let ty = 672; ty < 1056; ty += TILE_SIZE) {
            for (let tx = 736; tx < 1632; tx += TILE_SIZE) {
              if (!isPlazaTile(tx, ty)) {
                continue;
              }
              const hasN = isPlazaTile(tx, ty - TILE_SIZE);
              const hasS = isPlazaTile(tx, ty + TILE_SIZE);
              const hasW = isPlazaTile(tx - TILE_SIZE, ty);
              const hasE = isPlazaTile(tx + TILE_SIZE, ty);
              const hasNW = isPlazaTile(tx - TILE_SIZE, ty - TILE_SIZE);
              const hasNE = isPlazaTile(tx + TILE_SIZE, ty - TILE_SIZE);
              const hasSW = isPlazaTile(tx - TILE_SIZE, ty + TILE_SIZE);
              const hasSE = isPlazaTile(tx + TILE_SIZE, ty + TILE_SIZE);
              const isPerimeter =
                !hasN || !hasS || !hasW || !hasE || !hasNW || !hasNE || !hasSW || !hasSE;

              // Keep road thresholds open with flush stone paving instead of raised curb
              const onWestRoad = !hasW && ty >= 864 && ty < 928;
              const onEastRoad = !hasE && ty >= 864 && ty < 928;
              const onSouthWestRoad = !hasS && tx >= 960 && tx < 1008;
              const onSouthEastRoad = !hasS && tx >= 1152 && tx < 1200;
              const onThreshold = onWestRoad || onEastRoad || onSouthWestRoad || onSouthEastRoad;

              const tileSeed = hash(tx, ty);
              if (isPerimeter && !onThreshold) {
                // Cobblestone transition tiles from Floors_Tiles cols 5..9:
                // straight/stone side faces INWARD toward the plaza, rounded cloud edge faces OUTWARD toward grass
                let bx = 112;
                let by = 64;
                if (!hasN && !hasW) {
                  bx = 128;
                  by = 48;
                } else if (!hasN && !hasE) {
                  bx = 96;
                  by = 48;
                } else if (!hasS && !hasW) {
                  bx = 128;
                  by = 16;
                } else if (!hasS && !hasE) {
                  bx = 96;
                  by = 16;
                } else if (!hasN) {
                  bx = tileSeed % 2 === 0 ? 112 : 128;
                  by = 64;
                } else if (!hasS) {
                  bx = tileSeed % 2 === 0 ? 112 : 96;
                  by = 0;
                } else if (!hasW) {
                  bx = 144;
                  by = tileSeed % 2 === 0 ? 16 : 32;
                } else if (!hasE) {
                  bx = 80;
                  by = tileSeed % 2 === 0 ? 16 : 32;
                } else if (!hasNW) {
                  bx = 144;
                  by = 48;
                } else if (!hasNE) {
                  bx = 80;
                  by = 48;
                } else if (!hasSW) {
                  bx = 144;
                  by = 16;
                } else if (!hasSE) {
                  bx = 80;
                  by = 16;
                }
                context.drawImage(floorImg, bx, by, 16, 16, tx, ty, 16, 16);
              } else {
                // Solid medieval stone-brick tiles from Floors_Tiles cols 16..18
                const sx = tileSeed % 5 === 0 ? 288 : tileSeed % 2 === 0 ? 256 : 272;
                const sy = tileSeed % 3 === 0 ? 32 : 16;
                context.drawImage(floorImg, sx, sy, 16, 16, tx, ty, 16, 16);
              }
            }
          }
        }
      }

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
  lantern.setOrigin(0.5, 0.925);
  lantern.setDepth(y);
  const light = scene.add
    .image(x, y - 26, "mossvale-lantern-light")
    .setDepth(y + 1)
    .setAlpha(0.68);
  motion.addSway(light, {
    phase: motionPhase(x, y),
    frequency: 2.2,
    amplitudeY: 0.4,
    alphaMin: 0.48,
    alphaMax: 0.78,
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

  [
    [418, 416],
    [930, 780],
    [1110, 780],
    [1220, 780],
    [1380, 780],
    [1465, 815],
    [1685, 860],
    [1980, 860],
    [1305, 1335],
    [965, 1365],
    [560, 1265],
  ].forEach(([x, y]) => {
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

function addFireflies(scene: Phaser.Scene, motion: EnvironmentMotion): void {
  const positions = [
    [190, 310],
    [820, 420],
    [1180, 620],
    [1360, 1180],
    [660, 1180],
  ] as const;

  positions.forEach(([x, y], index) => {
    const firefly = scene.add
      .image(x, y, "mossvale-firefly")
      .setOrigin(0.5)
      .setDepth(y - 2)
      .setAlpha(0.2);
    motion.addSway(firefly, {
      phase: motionPhase(x, y) + index,
      frequency: 0.75 + index * 0.06,
      amplitudeX: 8,
      amplitudeY: 4,
      alphaMin: 0.14,
      alphaMax: 0.58,
    });
  });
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
    .image(1300, 775, hotelTex)
    .setOrigin(0.5, 1)
    .setDepth(756);
  addObstacle(scene, blockers, hotel.x, 728, 192, 76);
  scene.add
    .text(1300, 780, "BRIARWOOD INN", {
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

  // 3. Town Plaza Fountain (center of Town Square) & Town Noticeboard
  const fountainTex = scene.textures.exists("pack-town-fountain")
    ? "pack-town-fountain"
    : "mossvale-town-well";
  const well = scene.add
    .image(1160, 900, fountainTex)
    .setOrigin(0.5, 0.82)
    .setDepth(900);
  addObstacle(scene, blockers, well.x, well.y - 8, 46, 26);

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

  // 8. Pixel Crawler Benches & Flowerboxes
  const benchTex = scene.textures.exists("pack-wooden-bench")
    ? "pack-wooden-bench"
    : "mossvale-bench";
  const benches = [
    [945, 798],
    [1095, 798],
    [1240, 798],
    [1360, 798],
    [1360, 1352],
    [1085, 1365],
    [410, 1312],
  ] as const;
  benches.forEach(([bx, by]) => {
    scene.add
      .image(bx, by, benchTex)
      .setOrigin(0.5, 0.85)
      .setScale(benchTex === "pack-wooden-bench" ? 0.72 : 1)
      .setDepth(by);
    addObstacle(scene, blockers, bx, by - 5, 42, 14);
  });

  if (scene.textures.exists("pack-flowerbox")) {
    const boxes = [
      [1322, 1310],
      [1398, 1310],
      [982, 1340],
      [372, 1270],
      [1240, 775],
      [1360, 775],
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
  addWaterRibbons(scene, motion);
  addFireflies(scene, motion);
  const bridgeVisual = addBridge(scene);

  // Warm ambient lantern & campfire halos that brighten at dusk/night
  const glowCoords = [
    [1020, 740, 4.2],
    [1300, 740, 4.4],
    [930, 760, 2.2],
    [1110, 760, 2.2],
    [1220, 760, 2.2],
    [1380, 760, 2.2],
    [698, 1288, 3.0],
    [1360, 1280, 2.4],
    [1020, 1310, 2.4],
    [2140, 865, 3.2],
    [1685, 840, 2.2],
    [1980, 840, 2.2],
  ] as const;
  const nightGlows = glowCoords.map(([gx, gy, scale]) =>
    scene.add
      .image(gx, gy, "mossvale-lantern-light")
      .setScale(scale)
      .setAlpha(0)
      .setDepth(9390),
  );

  motion.update(0);

  return {
    blockers,
    motion,
    curiosityStone,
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
    nightGlows,
    width: WORLD_WIDTH,
    height: WORLD_HEIGHT,
  };
}
