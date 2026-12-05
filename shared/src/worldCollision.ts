// Presentation-independent world collision geometry shared by the Phaser client
// and the authoritative Colyseus server. Obstacles are axis-aligned rectangles
// described by their CENTER (x, y) plus width/height, matching the client's
// `addObstacle(scene, group, x, y, width, height)` / `addBlocker(...)` helpers.
//
// This module must not import Phaser, DOM, or any server-only runtime. It is the
// single source of truth for the server's movement resolution; the client
// consumes the procedural generators below so the two never drift apart.

export interface AABB {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

export type Region = "mossvale" | "lowharbor" | "whispering_hollow" | "echoing_depths";

export const WORLD_BOUNDS: Readonly<Record<Region, { readonly width: number; readonly height: number }>> = {
  mossvale: { width: 2880, height: 2080 },
  lowharbor: { width: 1600, height: 1200 },
  whispering_hollow: { width: 1280, height: 832 },
  echoing_depths: { width: 1280, height: 832 },
};

// Player Arcade body (TemporaryExplorer): setSize(12, 8), setOffset(26, 39),
// scale 1.75, origin (0.5, 47/64) on a 64x64 frame. The body center therefore
// sits at (player.x, player.y - 7) with half-extents (10.5, 7) in world pixels.
export const PLAYER_BODY = {
  halfWidth: 10.5,
  halfHeight: 7,
  centerOffsetY: -7,
} as const;

const TILE = 16;
const MAP_COLUMNS = 180;
const MAP_ROWS = 130;
const BRIDGE_Y = 900;
const BRIDGE_WIDTH = 240;

function riverCenterAt(y: number): number {
  return 1820 + Math.sin(y / 210) * 92 + Math.sin(y / 95) * 24;
}

function isBridgeTile(x: number, y: number): boolean {
  const bridgeCenter = riverCenterAt(BRIDGE_Y);
  return Math.abs(y - BRIDGE_Y) <= 38 && Math.abs(x - bridgeCenter) <= BRIDGE_WIDTH / 2;
}

// Procedural river collision for Mossvale — a faithful port of addRiverCollision.
export function mossvaleRiverObstacles(): AABB[] {
  const obstacles: AABB[] = [];
  for (let row = 0; row < MAP_ROWS; row += 1) {
    const y = row * TILE + TILE / 2;
    let runStart: number | null = null;
    for (let column = 0; column <= MAP_COLUMNS; column += 1) {
      const x = column * TILE + TILE / 2;
      const blocked =
        column < MAP_COLUMNS &&
        Math.abs(x - riverCenterAt(y)) < 46 &&
        !isBridgeTile(x, y);
      if (blocked && runStart === null) {
        runStart = column;
      } else if (!blocked && runStart !== null) {
        const runEnd = column - 1;
        obstacles.push({
          x: ((runStart + runEnd + 1) * TILE) / 2,
          y,
          width: (runEnd - runStart + 1) * TILE,
          height: TILE,
        });
        runStart = null;
      }
    }
  }
  return obstacles;
}

const LH_TILE = 16;
const LH_WIDTH = 1600;
const LH_HEIGHT = 1200;

function isWaterAt(x: number, y: number): boolean {
  const northShore = 154 + Math.sin(x / 180) * 22 + Math.sin(x / 73) * 9;
  const eastShore = 1298 + Math.sin(y / 167) * 54 + Math.sin(y / 83) * 20;
  return y < northShore || x > eastShore;
}

// Procedural sea collision for Lowharbor — a faithful port of addWaterCollisions.
export function lowharborWaterObstacles(): AABB[] {
  const obstacles: AABB[] = [];
  for (let y = 0; y < LH_HEIGHT; y += LH_TILE) {
    let runStart = -1;
    for (let x = 0; x <= LH_WIDTH; x += LH_TILE) {
      const inWater = x < LH_WIDTH && isWaterAt(x + LH_TILE / 2, y + LH_TILE / 2);
      const onDock = x < LH_WIDTH && x < 406 && x + LH_TILE > 366 && y + LH_TILE > 104 && y < 232;
      if (inWater && !onDock && runStart < 0) runStart = x;
      if ((!inWater || onDock) && runStart >= 0) {
        obstacles.push({ x: (runStart + x) / 2, y: y + LH_TILE / 2, width: x - runStart, height: LH_TILE });
        runStart = -1;
      }
    }
  }
  return obstacles;
}

type Rect = readonly [x: number, y: number, width: number, height: number];

function toObstacles(rects: readonly Rect[]): AABB[] {
  return rects.map(([x, y, width, height]) => ({ x, y, width, height }));
}

// Trees: addTree(x, y) -> obstacle (x, y - 7, 15, 16).
const MOSSVALE_TREES: readonly (readonly [number, number])[] = [
  [110, 140], [210, 110], [140, 270], [480, 150], [570, 210], [690, 120],
  [700, 245], [740, 330], [720, 480], [1300, 140], [70, 310], [85, 480],
  [650, 310], [740, 410], [140, 720], [130, 960], [180, 1180], [240, 1420],
  [260, 1660], [190, 1880], [540, 1930], [640, 1780], [820, 1640], [980, 1920],
  [1320, 1940], [1640, 1920], [940, 1640], [1190, 1620], [1480, 1580],
  [1580, 1240], [2060, 240], [2140, 540], [2080, 1080], [2180, 1380],
  [2480, 1480], [2680, 1340], [2700, 960], [2720, 680], [2320, 220],
  [2640, 210], [1940, 500], [2020, 360], [2110, 300], [2230, 350],
  [2290, 430],
  // Extra trees placed directly in createMossvaleWorld / addTownDistricts.
  [130, 430], [744, 606], [948, 606],
];

// Bushes: addBush(x, y) -> obstacle (x, y - 5, 22, 11).
const MOSSVALE_BUSHES: readonly (readonly [number, number])[] = [
  [155, 220], [260, 160], [590, 170], [620, 440], [230, 560], [110, 610],
  [195, 840], [350, 1040], [1560, 1320], [2040, 980], [2280, 1140],
  [2580, 880], [300, 610], [385, 635], [1780, 1060], [1860, 1120],
  [2480, 500], [182, 448],
];

// Rocks: addObstacle(x, y - 5, 24, 14) for even indices or index >= 5.
const MOSSVALE_ROCKS: readonly (readonly [number, number])[] = [
  [80, 375], [545, 495], [110, 780], [560, 1140], [1040, 1710], [1250, 1860],
  [1510, 1740], [1590, 1880], [2240, 620], [2590, 720],
];

// Lanterns: addObstacle(x, y - 3, 8, 7).
const MOSSVALE_LANTERNS: readonly (readonly [number, number])[] = [
  [418, 416], [930, 780], [1110, 780], [1220, 780], [1380, 780], [1465, 815],
  [1685, 860], [1980, 860], [1305, 1335], [965, 1365], [560, 1265],
];

// Static Mossvale rectangles (center x, y, width, height) transcribed from
// MossvaleWorld.ts and FoundationScene.ts.
const MOSSVALE_STATIC: readonly Rect[] = [
  // Player cottage (mossvale-player-cottage branch).
  [352, 350, 188, 14], [258, 386, 12, 58], [446, 386, 12, 58],
  [331, 425, 146, 10], [447, 425, 14, 10],
  // Garden.
  [502, 380, 136, 48],
  // Merebridge Ward archway sides.
  [132, 416, 8, 36], [168, 416, 8, 36],
  // Crooked Lantern Inn.
  [832, 325, 14, 134], [1118, 325, 14, 134], [975, 260, 280, 14],
  [902, 390, 148, 12], [1078, 390, 112, 12],
  // Crooked Lantern Tavern.
  [1020, 730, 176, 72],
  // Tavern hearth grill, bonfire, benches.
  [836, 620, 48, 25], [878, 654, 34, 14], [790, 679, 38, 10], [916, 679, 38, 10],
  // Briarwood Inn (hotel).
  [1300, 728, 192, 76],
  // Town plaza fountain and noticeboard.
  [1160, 892, 46, 26], [980, 856, 16, 10],
  // Market stalls.
  [1535, 835, 68, 26], [1535, 945, 68, 26],
  // Bram's house, Pella's studio, Jessie's cottage.
  [410, 1234, 120, 58], [1020, 1304, 116, 58], [1360, 1274, 116, 58],
  // Pixel Crawler benches.
  [945, 793, 42, 14], [1095, 793, 42, 14], [1240, 793, 42, 14],
  [1360, 793, 42, 14], [1360, 1347, 42, 14], [1085, 1360, 42, 14],
  [410, 1307, 42, 14],
  // Workshop pavilion: workbench, anvil, weapon rack.
  [608, 1258, 54, 24], [670, 1262, 56, 26], [732, 1256, 48, 22],
  // Workshop crate (28x26 * 0.72/0.45) and barrel (22x28 * 0.72/0.45).
  [540, 1300, 28 * 0.72, 26 * 0.45], [756, 1300, 22 * 0.72, 28 * 0.45],
  // Workshop bonfire.
  [698, 1288, 26, 20],
  // Copper Ladle prep bays.
  [1360, 325, 68, 28], [1600, 325, 68, 28], [1360, 450, 68, 28], [1600, 450, 68, 28],
  // Copper Ladle dining tables.
  [1250, 379, 36, 24], [1710, 379, 36, 24],
  // Copper Ladle raised deck edges.
  [1480, 236, 584, 8], [1188, 386, 8, 300], [1772, 386, 8, 300],
  [1255, 536, 142, 8], [1705, 536, 142, 8],
  // Sunken Ruins pillars and waystone.
  [2355, 432, 24, 18], [2605, 432, 24, 18], [2355, 590, 24, 18],
  [2605, 590, 24, 18], [2480, 480, 24, 18],
  // Supply caches.
  [430, 1676, 20, 12], [2340, 1216, 20, 12], [1525, 1846, 20, 12],
  // Mossvale-side coast bus blocker (FoundationScene).
  [790, 1408, 76, 28],
];

// Static Lowharbor rectangles transcribed from LowharborScene.ts.
const LOWHARBOR_STATIC: readonly Rect[] = [
  // Sea rails / world edges.
  [800, 22, 1600, 44], [1576, 600, 48, 1200], [24, 600, 48, 1200],
  [800, 1180, 1600, 40],
  // Public bus.
  [135, 578, 76, 28],
  // Coastal houses (x - 27 / x + 82 footprints).
  [237, 483, 124, 22], [346, 483, 16, 22],
  [499, 468, 124, 22], [608, 468, 16, 22],
  [901, 378, 124, 22], [1010, 378, 16, 22],
  [1097, 760, 124, 22], [1206, 760, 16, 22],
  // Lighthouse.
  [750, 343, 48, 18],
  // Bell tower.
  [390, 436, 36, 8],
  // Palms.
  [585, 367, 12, 16], [720, 508, 12, 16], [1250, 438, 12, 16],
  [1195, 852, 12, 16], [785, 692, 12, 16],
  // Dry shore rocks.
  [557, 407, 22, 14], [1118, 546, 22, 14], [1211, 740, 22, 14],
  // Dock barrel, crate, bench.
  [435, 255, 17, 11], [456, 255, 17, 11], [620, 542, 34, 9],
];

const MOSSVALE_OBSTACLES: readonly AABB[] = [
  ...mossvaleRiverObstacles(),
  ...MOSSVALE_TREES.map(([x, y]) => ({ x, y: y - 7, width: 15, height: 16 })),
  ...MOSSVALE_BUSHES.map(([x, y]) => ({ x, y: y - 5, width: 22, height: 11 })),
  ...MOSSVALE_ROCKS.map(([x, y]) => ({ x, y: y - 5, width: 24, height: 14 })),
  ...MOSSVALE_LANTERNS.map(([x, y]) => ({ x, y: y - 3, width: 8, height: 7 })),
  ...toObstacles(MOSSVALE_STATIC),
];

const LOWHARBOR_OBSTACLES: readonly AABB[] = [
  ...lowharborWaterObstacles(),
  ...toObstacles(LOWHARBOR_STATIC),
];

// Whispering Hollow's collision props are authored in WhisperingHollowScene and
// are client-authoritative (the Hollow is a bounded sub-region). The server only
// needs the region bounds to validate reported positions, so no obstacle list is
// required here; an empty list keeps server movement validation from rejecting
// valid Hollow movement against Mossvale geometry.
const WHISPERING_HOLLOW_OBSTACLES: readonly AABB[] = [];

// Echoing Depths' collision props are authored in EchoingDepthsScene and are
// client-authoritative for the same reason as Whispering Hollow.
const ECHOING_DEPTHS_OBSTACLES: readonly AABB[] = [];

const REGION_OBSTACLES: Readonly<Record<Region, readonly AABB[]>> = {
  mossvale: MOSSVALE_OBSTACLES,
  lowharbor: LOWHARBOR_OBSTACLES,
  whispering_hollow: WHISPERING_HOLLOW_OBSTACLES,
  echoing_depths: ECHOING_DEPTHS_OBSTACLES,
};

export function getRegionObstacles(region: Region): readonly AABB[] {
  return REGION_OBSTACLES[region];
}

// True if the straight segment between two feet positions (interpreted as the
// player's collision body) passes through any obstacle. Used by remote-player
// rendering to avoid interpolating (and visibly clipping) across rocks/walls.
export function isSegmentBlocked(
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  obstacles: readonly AABB[],
  halfWidth: number,
  halfHeight: number,
  centerOffsetY: number,
  samples = 10,
): boolean {
  for (let step = 1; step <= samples; step += 1) {
    const t = step / samples;
    const cx = x0 + (x1 - x0) * t;
    const cy = y0 + (y1 - y0) * t + centerOffsetY;
    for (const obstacle of obstacles) {
      const minX = obstacle.x - obstacle.width / 2;
      const maxX = obstacle.x + obstacle.width / 2;
      const minY = obstacle.y - obstacle.height / 2;
      const maxY = obstacle.y + obstacle.height / 2;
      if (
        cx + halfWidth > minX &&
        cx - halfWidth < maxX &&
        cy + halfHeight > minY &&
        cy - halfHeight < maxY
      ) {
        return true;
      }
    }
  }
  return false;
}