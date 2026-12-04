import type { FurnitureId, PlacedFurnitureItem } from "./SaveSystem";

export interface FurnitureDefinition {
  readonly id: FurnitureId;
  readonly name: string;
  readonly width: number;
  readonly height: number;
  readonly solid: boolean;
}

export const FURNITURE_CATALOG: Record<FurnitureId, FurnitureDefinition> = {
  oak_table: {
    id: "oak_table",
    name: "Oak Side Table",
    width: 44,
    height: 28,
    solid: true,
  },
  potted_fern: {
    id: "potted_fern",
    name: "Potted Fern",
    width: 24,
    height: 24,
    solid: true,
  },
  bookshelf: {
    id: "bookshelf",
    name: "Oak Bookshelf",
    width: 48,
    height: 28,
    solid: true,
  },
  woven_rug: {
    id: "woven_rug",
    name: "Woven Rug",
    width: 64,
    height: 40,
    solid: false,
  },
  crystal_lantern: {
    id: "crystal_lantern",
    name: "Crystal Lantern",
    width: 24,
    height: 24,
    solid: true,
  },
  storage_chest: {
    id: "storage_chest",
    name: "Trail Chest",
    width: 28,
    height: 12,
    solid: true,
  },
};

export interface RectBounds {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

const FIXED_HOUSE_ZONES: readonly RectBounds[] = [
  { x: 150, y: 164, width: 112, height: 64 }, // Fireplace
  { x: 810, y: 158, width: 124, height: 54 }, // Wall shelf
  { x: 480, y: 293, width: 120, height: 56 }, // Center table
  { x: 812, y: 366, width: 38, height: 58 }, // Source-art bed
  { x: 480, y: 470, width: 120, height: 110 }, // Doorway
];

export function snapToFurnitureGrid(value: number, gridSize = 16): number {
  return Math.round(value / gridSize) * gridSize;
}

function rectsOverlap(a: RectBounds, b: RectBounds): boolean {
  return (
    Math.abs(a.x - b.x) * 2 < a.width + b.width &&
    Math.abs(a.y - b.y) * 2 < a.height + b.height
  );
}

export function canPlaceFurniture(
  x: number,
  y: number,
  furnitureId: FurnitureId,
  existing: readonly PlacedFurnitureItem[],
): boolean {
  const def = FURNITURE_CATALOG[furnitureId];
  const halfW = def.width / 2;
  const halfH = def.height / 2;
  const centerY = furnitureId === "storage_chest" ? y - halfH : y;

  if (x - halfW < 36 || x + halfW > 924 || centerY - halfH < 136 || centerY + halfH > 498) {
    return false;
  }

  const candidate: RectBounds = {
    x,
    y: centerY,
    width: def.width,
    height: def.height,
  };

  for (const fixed of FIXED_HOUSE_ZONES) {
    if (rectsOverlap(candidate, fixed)) {
      return false;
    }
  }

  for (const placed of existing) {
    const placedDef = FURNITURE_CATALOG[placed.furnitureId];
    const placedCenterY = placed.furnitureId === "storage_chest"
      ? placed.y - placedDef.height / 2
      : placed.y;
    if (def.solid === placedDef.solid) {
      if (
        rectsOverlap(candidate, {
          x: placed.x,
          y: placedCenterY,
          width: placedDef.width,
          height: placedDef.height,
        })
      ) {
        return false;
      }
    }
  }

  return true;
}
