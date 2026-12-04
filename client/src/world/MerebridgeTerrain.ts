export const MEREBRIDGE_TILE_SIZE = 16;
export const MEREBRIDGE_WORLD_WIDTH = 1920;
export const MEREBRIDGE_WORLD_HEIGHT = 832;
export const MEREBRIDGE_RIVER_WIDTH = 56;
export const MEREBRIDGE_BRIDGE_X = 1024;

export function merebridgeRiverCenterAt(x: number): number {
  return 574 + Math.sin(x / 230) * 42 + Math.sin(x / 86) * 14;
}

export function isMerebridgeWaterTile(column: number, row: number): boolean {
  const x = column * MEREBRIDGE_TILE_SIZE + MEREBRIDGE_TILE_SIZE / 2;
  const y = row * MEREBRIDGE_TILE_SIZE + MEREBRIDGE_TILE_SIZE / 2;
  return Math.abs(y - merebridgeRiverCenterAt(x)) < MEREBRIDGE_RIVER_WIDTH;
}

export function isMerebridgeRiverBlocked(column: number, row: number): boolean {
  if (!isMerebridgeWaterTile(column, row)) return false;
  const x = column * MEREBRIDGE_TILE_SIZE + MEREBRIDGE_TILE_SIZE / 2;
  const y = row * MEREBRIDGE_TILE_SIZE + MEREBRIDGE_TILE_SIZE / 2;
  const bridgeCenterY = merebridgeRiverCenterAt(MEREBRIDGE_BRIDGE_X);
  const onBridge = Math.abs(x - MEREBRIDGE_BRIDGE_X) < 48 &&
    Math.abs(y - bridgeCenterY) < 128;
  return !onBridge;
}
