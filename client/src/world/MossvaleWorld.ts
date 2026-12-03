import Phaser from "phaser";

import type { FootstepSurface } from "../audio/GameAudioController";
import { EnvironmentMotion } from "../systems/EnvironmentMotion";
import type { GatherableResource } from "../systems/GatheringSystem";
import { createPackBuildingTextures } from "./BuildingComposer";
import { createMossvaleTextures, createPixelTexture } from "./pixelArt";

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
    | "hollow_overlord";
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
  readonly sign: Point;
  readonly townBoard: Point;
  readonly bridgeKeeperPos: Point;
  readonly workshopStation: Point;
  readonly barbecueGrill: Point;
  readonly ancientWaystone: Point;
  readonly campFirePos: Point;
  readonly eastPassExit: Point;
  readonly enemySpawns: readonly EnemySpawnPoint[];
  readonly nightGlows: readonly Phaser.GameObjects.Image[];
  readonly width: number;
  readonly height: number;
}

const paths: readonly (readonly Point[])[] = [
  // West woodland path -> Homestead -> Noura -> Town Square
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
  const inMarketTerrace = x >= 1424 && x <= 1616 && y >= 784 && y <= 1008;
  const inSunkenRuins = x >= 2336 && x <= 2624 && y >= 416 && y <= 624;
  if (inTownPlaza || inMarketTerrace || inSunkenRuins) {
    return "stone";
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
    const pathColors = ["#a77b4c", "#b18452", "#b98c57", "#a47a4e"];
    context.fillStyle =
      pathColors[seed % pathColors.length] ?? pathColors[0] ?? "#ad8251";
    context.fillRect(x, y, GROUND_CELL_SIZE, GROUND_CELL_SIZE);
    if (seed % 13 === 0) {
      context.fillStyle = "#d0a76e";
      context.fillRect(x, y + 1, 3, 1);
    } else if (seed % 19 === 0) {
      context.fillStyle = "#8d6a45";
      context.fillRect(x + 1, y + 3, 2, 1);
    }
    return;
  }

  context.fillStyle =
    seed % 11 === 0 ? "#4f7848" : seed % 17 === 0 ? "#5a844e" : "#557f4b";
  context.fillRect(x, y, GROUND_CELL_SIZE, GROUND_CELL_SIZE);

  const tileSeed = hash(Math.floor(column / 4), Math.floor(row / 4));
  if (column % 4 === 1 && row % 4 === 1 && tileSeed % 19 === 0) {
    context.fillStyle = "#477448";
    context.fillRect(x, y + 2, 4, 2);
    context.fillRect(x + 2, y, 2, 3);
    context.fillStyle = "#83a65a";
    context.fillRect(x + 2, y + 1, 2, 2);
  } else if (
    column % 4 === 2 &&
    row % 4 === 2 &&
    tileSeed % 61 === 0
  ) {
    context.fillStyle = "#d8bf72";
    context.fillRect(x, y, 2, 2);
    context.fillStyle = "#f0d995";
    context.fillRect(x + 1, y, 1, 1);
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
            // Tavern Barbecue Patio on the west side of The Crooked Lantern
            if (tx >= 816 && tx < 896 && ty >= 736 && ty < 816) {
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

          for (let ty = 704; ty < 1056; ty += TILE_SIZE) {
            for (let tx = 880; tx < 1632; tx += TILE_SIZE) {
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
  for (let row = 0; row < MAP_ROWS; row += 1) {
    const y = row * TILE_SIZE + TILE_SIZE / 2;
    let runStart: number | null = null;

    for (let column = 0; column <= MAP_COLUMNS; column += 1) {
      const x = column * TILE_SIZE + TILE_SIZE / 2;
      const blocked =
        column < MAP_COLUMNS &&
        Math.abs(x - riverCenterAt(y)) < 46 &&
        !isBridgeTile(x, y);

      if (blocked && runStart === null) {
        runStart = column;
      } else if (!blocked && runStart !== null) {
        const runEnd = column - 1;
        const width = (runEnd - runStart + 1) * TILE_SIZE;
        const centerX = ((runStart + runEnd + 1) * TILE_SIZE) / 2;
        addObstacle(scene, blockers, centerX, y, width, TILE_SIZE);
        runStart = null;
      }
    }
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
  scene.add
    .image(x, y, `mossvale-tree-${kind}-base`)
    .setOrigin(0.5, 0.92)
    .setDepth(y);
  const canopy = scene.add
    .image(x, y - 1.6, `mossvale-tree-${kind}-canopy`)
    .setOrigin(0.5, 1)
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
    [820, 180, "pine"],
    [940, 220, "blossom"],
    [1120, 180, "oak"],
    [1300, 140, "pine"],
    [1480, 240, "oak"],
    [110, 340, "oak"],
    [160, 465, "pine"],
    [650, 310, "blossom"],
    [740, 410, "oak"],
    // North of Town Square & Hotel
    [940, 460, "oak"],
    [1180, 440, "pine"],
    [1460, 460, "blossom"],
    [1560, 580, "oak"],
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
  ] as const;

  trees.forEach(([x, y, kind]) => {
    addTree(scene, blockers, motion, x, y, kind);
  });

  const bushes = [
    [155, 220],
    [260, 160],
    [590, 170],
    [790, 370],
    [230, 560],
    [110, 610],
    [195, 840],
    [350, 1040],
    [1560, 1320],
    [2040, 980],
    [2280, 1140],
    [2580, 880],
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
    [180, 365],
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
  const cottageY = 380;
  const cottageBody = scene.add.image(
    cottageX,
    cottageY,
    "mossvale-cottage-body",
  );
  cottageBody.setOrigin(0.5, 1);
  cottageBody.setDepth(cottageY);

  const cottageRoof = scene.add.image(
    cottageX,
    cottageY,
    "mossvale-cottage-roof",
  );
  cottageRoof.setOrigin(0.5, 1);
  cottageRoof.setDepth(cottageY + 1);

  addObstacle(scene, blockers, cottageX, 334, 132, 72);
  addObstacle(scene, blockers, cottageX, 370, 42, 6);

  const garden = scene.add.image(502, 410, "mossvale-garden");
  garden.setOrigin(0.5, 1);
  garden.setDepth(410);
  addObstacle(scene, blockers, 502, 380, 136, 48);

  const signVisual = scene.add.image(260, 560, "mossvale-sign");
  signVisual.setOrigin(0.5, 0.9);
  signVisual.setDepth(560);

  return { signVisual, gardenVisual: garden };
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
): { readonly townBoard: Point; readonly barbecueGrill: Point } {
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

  // Dedicated Barbecue Gathering Area on the Tavern's stone-paved west patio
  const barbecueGrill = { x: 878, y: 766 };
  if (scene.textures.exists("pack-grill")) {
    const grill = scene.add
      .sprite(barbecueGrill.x, barbecueGrill.y, "pack-grill", 0)
      .setOrigin(0.5, 0.85)
      .setDepth(barbecueGrill.y);
    if (scene.anims.exists("pack-grill-burn")) {
      grill.play("pack-grill-burn");
    }
    addObstacle(scene, blockers, barbecueGrill.x, barbecueGrill.y - 8, 42, 22);
  }
  if (scene.textures.exists("pack-workbench-station")) {
    scene.add
      .image(834, 766, "pack-workbench-station")
      .setOrigin(0.5, 0.85)
      .setScale(0.75)
      .setDepth(766);
    addObstacle(scene, blockers, 834, 758, 36, 18);
  }
  if (scene.textures.exists("pack-meat-cuts")) {
    scene.add
      .image(834, 750, "pack-meat-cuts")
      .setOrigin(0.5, 0.85)
      .setScale(0.65)
      .setDepth(768);
  }
  scene.add
    .text(856, 728, "TAVERN BARBECUE", {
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

  return { townBoard: townBoardPos, barbecueGrill };
}

function addWorkshopPavilion(
  scene: Phaser.Scene,
  blockers: Phaser.Physics.Arcade.StaticGroup,
): Point {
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

  return { x: cx - 12, y: cy + 8 };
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
  const townDistricts = addTownDistricts(scene, blockers);
  const workshopStation = addWorkshopPavilion(scene, blockers);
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
    houseDoor: { x: 360, y: 416 },
    sign: { x: 260, y: 560 },
    townBoard: townDistricts.townBoard,
    barbecueGrill: townDistricts.barbecueGrill,
    bridgeKeeperPos: { x: riverCenterAt(BRIDGE_Y) - 145, y: BRIDGE_Y - 32 },
    workshopStation,
    ancientWaystone,
    campFirePos: { x: 2140, y: 865 },
    eastPassExit: { x: 2810, y: 520 },
    enemySpawns: ENEMY_SPAWNS,
    nightGlows,
    width: WORLD_WIDTH,
    height: WORLD_HEIGHT,
  };
}
